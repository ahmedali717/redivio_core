import decimal
from rest_framework import serializers
from .models import (
    Vendor, PurchaseOrder, PurchaseOrderLine, StockReceipt, StockReceiptLine,
    PurchaseRequisition, PurchaseRequisitionLine, RequestForQuotation, RFQLine,
    SupplierQuotation, SupplierQuotationLine, QuotationComparison, PurchaseReturn, PurchaseReturnLine
)

class VendorSerializer(serializers.ModelSerializer):
    extra_data = serializers.JSONField(required=False)
    supplied_items_count = serializers.SerializerMethodField()

    class Meta:
        model = Vendor
        fields = '__all__'
        extra_kwargs = {
            'name': {'required': True, 'error_messages': {'required': 'حقل اسم المورد إلزامي (Vendor Name is required)'}},
            'tax_id': {'required': True, 'error_messages': {'required': 'حقل الرقم الضريبي إلزامي (Tax ID is required)'}},
            'country': {'required': True, 'error_messages': {'required': 'حقل الدولة إلزامي (Country is required)'}},
            'currency': {'required': True, 'error_messages': {'required': 'حقل العملة إلزامي (Currency is required)'}},
        }

    def validate_name(self, value):
        if not value or not str(value).strip():
            raise serializers.ValidationError("حقل اسم المورد إلزامي ولا يمكن تركه فارغاً.")
        return value.strip()

    def validate_tax_id(self, value):
        if not value or not str(value).strip():
            raise serializers.ValidationError("حقل الرقم الضريبي (TAX ID) إلزامي لمنع ازدواجية الموردين في النظام.")
        tax_id = str(value).strip()
        
        # فحص عدم تكرار الرقم الضريبي في نفس الشركة المشغلة (OpCo)
        opco_id = None
        if self.context.get('request'):
            req = self.context['request']
            opco_id = (
                req.query_params.get('opco') or 
                req.query_params.get('opco_id') or
                (req.data.get('opco') if hasattr(req, 'data') and isinstance(req.data, dict) else None) or
                (req.data.get('opco_id') if hasattr(req, 'data') and isinstance(req.data, dict) else None) or
                (getattr(req, 'tenant', None) and getattr(req.tenant, 'id', None)) or
                req.session.get('active_opco_id')
            )
            
        qs = Vendor.objects.filter(tax_id=tax_id)
        if opco_id:
            try:
                qs = qs.filter(opco_id=int(opco_id))
            except (ValueError, TypeError):
                pass
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)

        if qs.exists():
            existing = qs.first()
            raise serializers.ValidationError(
                f"الرقم الضريبي '{tax_id}' مسجل بالفعل للمورد: '{existing.name}' (كود: {existing.code}). يرجى منع تكرار الموردين في قاعدة البيانات."
            )
        return tax_id

    def get_supplied_items_count(self, obj):
        try:
            return obj.supplied_materials.count()
        except Exception:
            return 0


# --- 1. Purchase Requisition Serializers (PR) ---
class PurchaseRequisitionLineSerializer(serializers.ModelSerializer):
    material_name = serializers.CharField(source='material.name', read_only=True)
    material_sku = serializers.CharField(source='material.sku', read_only=True)
    uom = serializers.CharField(source='material.base_uom', read_only=True)

    class Meta:
        model = PurchaseRequisitionLine
        fields = ['id', 'material', 'material_name', 'material_sku', 'uom', 'quantity', 'notes']


class PurchaseRequisitionSerializer(serializers.ModelSerializer):
    lines = PurchaseRequisitionLineSerializer(many=True, required=False)
    pr_number = serializers.CharField(source='requisition_number', read_only=True)
    requested_by_name = serializers.CharField(source='requested_by.username', read_only=True)
    plant_name = serializers.CharField(source='plant.name', read_only=True)
    created_at = serializers.DateTimeField(read_only=True)

    class Meta:
        model = PurchaseRequisition
        fields = [
            'id', 'opco', 'requisition_number', 'pr_number', 'plant', 'plant_name',
            'requested_by', 'requested_by_name', 'date', 'required_date', 'status',
            'notes', 'created_at', 'lines'
        ]
        read_only_fields = ['id', 'requisition_number', 'pr_number', 'date', 'created_at']

    def validate(self, data):
        lines = self.initial_data.get('lines')
        if self.instance is None and (not lines or len(lines) == 0):
            raise serializers.ValidationError({'lines': 'Purchase Requisition must have at least one line.'})
        if lines:
            for idx, ln in enumerate(lines):
                try:
                    qty = float(ln.get('quantity') or 0)
                except (ValueError, TypeError):
                    qty = 0
                if qty <= 0:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1} quantity must be greater than zero.'})
        return data

    def create(self, validated_data):
        lines_data = validated_data.pop('lines', [])
        pr = PurchaseRequisition.objects.create(**validated_data)
        for line in lines_data:
            PurchaseRequisitionLine.objects.create(requisition=pr, **line)
        return pr

    def update(self, instance, validated_data):
        lines_data = validated_data.pop('lines', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if lines_data is not None:
            instance.lines.all().delete()
            for line in lines_data:
                PurchaseRequisitionLine.objects.create(requisition=instance, **line)
        return instance


# --- 2. RFQ & Supplier Quotation Serializers ---
class RFQLineSerializer(serializers.ModelSerializer):
    material_name = serializers.CharField(source='material.name', read_only=True)

    class Meta:
        model = RFQLine
        fields = ['id', 'material', 'material_name', 'quantity', 'target_price']


class RequestForQuotationSerializer(serializers.ModelSerializer):
    lines = RFQLineSerializer(many=True)
    vendor_names = serializers.SerializerMethodField()

    class Meta:
        model = RequestForQuotation
        fields = ['id', 'opco', 'rfq_number', 'pr', 'date', 'deadline', 'status', 'notes', 'vendors', 'vendor_names', 'portal_token', 'lines']
        read_only_fields = ['id', 'rfq_number', 'date', 'portal_token']

    def get_vendor_names(self, obj):
        return [v.name for v in obj.vendors.all()]

    def create(self, validated_data):
        lines_data = validated_data.pop('lines', [])
        vendors = validated_data.pop('vendors', [])
        rfq = RequestForQuotation.objects.create(**validated_data)
        rfq.vendors.set(vendors)
        for line in lines_data:
            RFQLine.objects.create(rfq=rfq, **line)
        return rfq

    def update(self, instance, validated_data):
        lines_data = validated_data.pop('lines', None)
        vendors = validated_data.pop('vendors', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if vendors is not None:
            instance.vendors.set(vendors)
        if lines_data is not None:
            instance.lines.all().delete()
            for line in lines_data:
                RFQLine.objects.create(rfq=instance, **line)
        return instance


class SupplierQuotationLineSerializer(serializers.ModelSerializer):
    material_name = serializers.CharField(source='material.name', read_only=True)

    class Meta:
        model = SupplierQuotationLine
        fields = ['id', 'material', 'material_name', 'quantity', 'unit_price', 'discount_rate', 'tax_rate', 'line_total']
        read_only_fields = ['line_total']


class SupplierQuotationSerializer(serializers.ModelSerializer):
    lines = SupplierQuotationLineSerializer(many=True, required=False)
    vendor_name = serializers.CharField(source='vendor.name', read_only=True)

    class Meta:
        model = SupplierQuotation
        fields = ['id', 'opco', 'quotation_number', 'rfq', 'vendor', 'vendor_name', 'date', 'valid_until', 'delivery_lead_time_days', 'payment_terms', 'total_amount', 'notes', 'attachment', 'lines']
        read_only_fields = ['id', 'quotation_number', 'date']

    def validate(self, data):
        total = data.get('total_amount')
        if total is not None and float(total) < 0:
            raise serializers.ValidationError({'total_amount': 'Quotation total cannot be negative.'})
        lines = data.get('lines') or self.initial_data.get('lines') or []
        if isinstance(lines, list):
            for idx, ln in enumerate(lines):
                if not isinstance(ln, dict):
                    continue
                if float(ln.get('quantity') or 0) <= 0:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1} quantity must be greater than zero.'})
                if float(ln.get('unit_price') or 0) < 0:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1} unit price cannot be negative.'})
        return data

    def to_internal_value(self, data):
        if hasattr(data, '_mutable'):
            data = data.copy()
        else:
            data = dict(data)
        if isinstance(data.get('lines'), str):
            import json
            try:
                data['lines'] = json.loads(data['lines'])
            except Exception:
                pass
        return super().to_internal_value(data)

    def create(self, validated_data):
        lines_data = validated_data.pop('lines', [])
        sq = SupplierQuotation.objects.create(**validated_data)
        total = 0
        for line in lines_data:
            l_obj = SupplierQuotationLine.objects.create(quotation=sq, **line)
            total += l_obj.line_total
        sq.total_amount = total
        sq.save()
        return sq

    def update(self, instance, validated_data):
        lines_data = validated_data.pop('lines', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if lines_data is not None:
            instance.lines.all().delete()
            total = 0
            for line in lines_data:
                l_obj = SupplierQuotationLine.objects.create(quotation=instance, **line)
                total += l_obj.line_total
            instance.total_amount = total
            instance.save()
        return instance


# --- 3. Quotation Comparison Serializer ---
class QuotationComparisonSerializer(serializers.ModelSerializer):
    rfq_number = serializers.CharField(source='rfq.rfq_number', read_only=True)
    winning_vendor_name = serializers.CharField(source='winning_vendor.name', read_only=True)
    quotations = SupplierQuotationSerializer(source='rfq.supplier_quotations', many=True, read_only=True)

    class Meta:
        model = QuotationComparison
        fields = ['id', 'opco', 'comparison_number', 'rfq', 'rfq_number', 'date', 'winning_vendor', 'winning_vendor_name', 'winning_quotation', 'status', 'notes', 'quotations']
        read_only_fields = ['id', 'comparison_number', 'date']


# --- 4. Purchase Order & Lines Serializers ---
class PurchaseOrderLineSerializer(serializers.ModelSerializer):
    material_name = serializers.CharField(source='material.name', read_only=True)
    material_sku = serializers.CharField(source='material.sku', read_only=True)
    quantity = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=decimal.Decimal('0.001'))
    unit_price = serializers.DecimalField(max_digits=15, decimal_places=2, min_value=decimal.Decimal('0.00'))
    discount_rate = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=decimal.Decimal('0.00'), max_value=decimal.Decimal('100.00'), required=False, default=0)
    received_qty = serializers.DecimalField(source='received_quantity', max_digits=12, decimal_places=2, read_only=True)
    remaining_quantity = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    
    class Meta:
        model = PurchaseOrderLine
        fields = [
            'id', 'po', 'material', 'material_name', 'material_sku', 'uom', 
            'quantity', 'unit_price', 'discount_rate', 'discount_amount', 
            'tax_rate', 'tax_amount', 'line_total', 'received_qty', 'remaining_quantity', 
            'notes', 'extra_data'
        ]
        read_only_fields = ['id', 'material_name', 'material_sku', 'po', 'received_qty', 'remaining_quantity', 'line_total']


class StockReceiptLineSerializer(serializers.ModelSerializer):
    material_id = serializers.IntegerField(required=False)
    material_name = serializers.CharField(source='material.name', read_only=True)
    material_sku = serializers.CharField(source='material.sku', read_only=True)
    storage_bin_code = serializers.CharField(source='storage_bin.code', read_only=True)
    
    class Meta:
        model = StockReceiptLine
        fields = ['material', 'material_id', 'material_name', 'material_sku', 'quantity', 'storage_bin', 'storage_bin_code']
        extra_kwargs = {
            'material': {'required': False, 'allow_null': True},
            'storage_bin': {'required': False, 'allow_null': True},
        }


class StockReceiptSerializer(serializers.ModelSerializer):
    items = StockReceiptLineSerializer(many=True)
    manual_contact_name = serializers.CharField(required=False, allow_blank=True)
    
    class Meta:
        model = StockReceipt
        fields = ['id', 'receipt_number', 'po', 'opco', 'date', 'items', 'manual_contact_name']
        read_only_fields = ['id', 'receipt_number', 'date']
        extra_kwargs = {
            'po': {'required': False, 'allow_null': True},
        }

    def validate(self, data):
        items = data.get('items') or []
        if not items:
            raise serializers.ValidationError({'items': 'At least one receipt item is required.'})
        for item in items:
            qty_check = decimal.Decimal(str(item.get('quantity') or 0))
            if qty_check <= 0:
                raise serializers.ValidationError({'items': 'Receipt quantity must be greater than zero.'})
        po = data.get('po')
        if not po:
            return data
        if po.status in ['DRAFT', 'CANCELLED', 'RECEIVED']:
            raise serializers.ValidationError({
                "po": f"Cannot receive stock for PO {po.po_number} with status '{po.status}'. Please approve/confirm the PO first."
            })
            
        items = data['items']
        for item in items:
            material = item.get('material')
            if not material: continue
            
            qty_to_receive = item['quantity']
            try:
                po_line = PurchaseOrderLine.objects.get(po=po, material=material)
                remaining_balance = po_line.quantity - po_line.received_quantity
                if qty_to_receive > remaining_balance:
                    raise serializers.ValidationError({
                        "items": f"الصنف {material.name} الكمية المطلوبة ({qty_to_receive}) تتخطى المتبقي ({remaining_balance})"
                    })
            except PurchaseOrderLine.DoesNotExist:
                raise serializers.ValidationError({"items": f"الصنف {material.name} غير موجود في أمر التوريد!"})
        return data

    def create(self, validated_data):
        items_data = validated_data.pop('items')
        manual_contact = validated_data.pop('manual_contact_name', None)
        receipt = StockReceipt.objects.create(**validated_data)
        
        from django.apps import apps
        StockMove = apps.get_model('wms', 'StockMove')
        
        for item in items_data:
            material_id = item.pop('material_id', None)
            material = item.get('material')
            if not material and material_id:
                from apps.item_master.models import Material
                material = Material.objects.get(id=material_id)
                item['material'] = material

            StockReceiptLine.objects.create(receipt=receipt, **item)
            
            unit_cost = decimal.Decimal('0.00')
            if receipt.po:
                po_line = PurchaseOrderLine.objects.filter(po=receipt.po, material=item['material']).first()
                if po_line:
                    po_line.received_quantity += item['quantity']
                    po_line.save()
                    unit_cost = po_line.unit_price
            elif 'unit_cost' in item:
                unit_cost = decimal.Decimal(str(item['unit_cost']))
            
            bin_obj = item.get('storage_bin')
            if not bin_obj:
                from apps.wms.models import StorageBin
                bin_obj = StorageBin.objects.filter(plant__opco=receipt.opco).first()

            StockMove.objects.create(
                opco=receipt.opco,
                material=item['material'],
                quantity=item['quantity'],
                move_type='IN',
                dest_bin=bin_obj,
                vendor=receipt.po.vendor if receipt.po else None,
                unit_cost=unit_cost,
                reference=f"GRN: {receipt.receipt_number}",
                vendor_name=manual_contact or (receipt.po.vendor.name if receipt.po else "")
            )

        # ERP-127: Post Stock Receipt to General Ledger (Dr Stock in Hand / Cr Stock Received Not Billed)
        try:
            import datetime
            from apps.accounting.models import Account, GLEntry
            total_val = sum(
                (decimal.Decimal(str(it.get('quantity') or 0)) * decimal.Decimal(str(
                    (PurchaseOrderLine.objects.filter(po=receipt.po, material=it['material']).values_list('unit_price', flat=True).first() if receipt.po else it.get('unit_cost'))
                    or getattr(it['material'], 'standard_price', 0) or 0
                )) for it in items_data),
                decimal.Decimal('0.00')
            ).quantize(decimal.Decimal('0.01'))
            if total_val > 0 and not GLEntry.objects.filter(opco=receipt.opco, voucher_type='StockReceipt', voucher_no=receipt.receipt_number, is_cancelled=False).exists():
                inv_acc = Account.objects.filter(opco=receipt.opco, account_number='1151', is_group=False).first() or Account.objects.filter(opco=receipt.opco, account_type='STOCK', is_group=False).first()
                srnb_acc = Account.objects.filter(opco=receipt.opco, account_number='2131', is_group=False).first()
                if not srnb_acc:
                    srnb_acc, _ = Account.objects.get_or_create(
                        opco=receipt.opco,
                        account_number='2131',
                        defaults={'account_name': 'Stock Received Not Billed (GRNI)', 'root_type': 'LIABILITY', 'account_type': 'PAYABLE', 'is_group': False}
                    )
                if inv_acc and srnb_acc:
                    posting_date = datetime.date.today()
                    GLEntry.objects.create(opco=receipt.opco, posting_date=posting_date, account=inv_acc, debit=total_val, credit=decimal.Decimal('0'), voucher_type='StockReceipt', voucher_no=receipt.receipt_number, remarks=f"Stock Receipt {receipt.receipt_number}")
                    GLEntry.objects.create(opco=receipt.opco, posting_date=posting_date, account=srnb_acc, debit=decimal.Decimal('0'), credit=total_val, voucher_type='StockReceipt', voucher_no=receipt.receipt_number, remarks=f"Stock Received Not Billed {receipt.receipt_number}")
                    inv_acc.recalculate_balance()
                    srnb_acc.recalculate_balance()
        except Exception:
            pass
            
        return receipt


class PurchaseOrderSerializer(serializers.ModelSerializer):
    vendor_name = serializers.CharField(source='vendor.name', read_only=True)
    lines = PurchaseOrderLineSerializer(many=True, required=False) 
    extra_data = serializers.JSONField(required=False)
    receipts = StockReceiptSerializer(many=True, read_only=True)
    receipts_count = serializers.SerializerMethodField()
    total_amount = serializers.DecimalField(max_digits=15, decimal_places=2, read_only=True)

    class Meta:
        model = PurchaseOrder
        fields = [
            'id', 'opco', 'vendor', 'vendor_name', 'pr', 'rfq', 'comparison', 'po_number', 'date', 
            'expected_delivery_date', 'currency', 'exchange_rate', 'payment_terms', 'shipping_terms', 
            'shipping_address', 'billing_address', 'status',
            'subtotal', 'discount_rate', 'discount_amount', 'tax_rate', 'tax_amount', 'grand_total', 'total_amount',
            'terms_and_conditions', 'notes', 'extra_data', 'lines', 'receipts', 'receipts_count'
        ]
        read_only_fields = ['id', 'po_number', 'date', 'total_amount']

    def get_receipts_count(self, obj):
        return obj.receipts.count()

    def validate(self, data):
        # ERP-128 & ERP-168: Cannot create or directly set a PO to RECEIVED without a stock receipt
        if data.get('status') in ['RECEIVED', 'PARTIAL_RECEIVED']:
            if self.instance is None:
                raise serializers.ValidationError({'status': 'A new Purchase Order cannot be created as RECEIVED without a stock receipt.'})
            if self.instance.status not in ['RECEIVED', 'PARTIAL_RECEIVED'] and not self.instance.receipts.exists():
                raise serializers.ValidationError({'status': 'Cannot mark Purchase Order as RECEIVED without recording a Stock Receipt.'})
        # ERP-120: Cannot revert a received PO back to DRAFT or set it to CANCELLED
        if self.instance is not None:
            if self.instance.status in ['RECEIVED', 'PARTIAL_RECEIVED'] or self.instance.receipts.exists() or self.instance.lines.filter(received_quantity__gt=0).exists():
                if data.get('status') in ['DRAFT', 'draft', 'CANCELLED', 'cancelled']:
                    raise serializers.ValidationError({'status': f"Cannot change a received Purchase Order ({self.instance.po_number}) to {data.get('status')}. Use a Purchase Return instead."})
        # ERP-134: Validate header tax_rate (0..100)
        hdr_tax = data.get('tax_rate')
        if hdr_tax is not None and (float(hdr_tax) < 0 or float(hdr_tax) > 100):
            raise serializers.ValidationError({'tax_rate': 'VAT rate must be between 0% and 100%.'})
        lines = self.initial_data.get('lines', [])
        if self.instance is None and (not lines or len(lines) == 0):
            raise serializers.ValidationError({"lines": "Purchase Order must have at least one line. / يجب إضافة صنف واحد على الأقل في أمر الشراء."})
        for idx, line in enumerate(lines):
            try:
                qty = float(line.get('quantity') or 0)
            except (ValueError, TypeError):
                qty = 0
            if qty <= 0:
                raise serializers.ValidationError({"lines": f"Line #{idx+1} quantity must be greater than zero."})
            if line.get('tax_rate') is not None:
                tr = float(line.get('tax_rate'))
                if tr < 0 or tr > 100:
                    raise serializers.ValidationError({"lines": f"Line #{idx+1} VAT rate must be between 0% and 100%."})
        return data

    def create(self, validated_data):
        lines_data = validated_data.pop('lines', [])
        purchase_order = PurchaseOrder.objects.create(**validated_data)
        for line_data in lines_data:
            PurchaseOrderLine.objects.create(po=purchase_order, **line_data)
        purchase_order.calculate_totals()
        return purchase_order

    def update(self, instance, validated_data):
        lines_data = validated_data.pop('lines', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if lines_data is not None and instance.status in ['DRAFT', 'draft']:
            instance.lines.all().delete()
            for line_data in lines_data:
                PurchaseOrderLine.objects.create(po=instance, **line_data)
            instance.calculate_totals()
        return instance


# --- 5. Purchase Return (RTV) Serializers ---
class PurchaseReturnLineSerializer(serializers.ModelSerializer):
    material_name = serializers.CharField(source='material.name', read_only=True)

    class Meta:
        model = PurchaseReturnLine
        fields = ['id', 'material', 'material_name', 'quantity', 'unit_price']


class PurchaseReturnSerializer(serializers.ModelSerializer):
    lines = PurchaseReturnLineSerializer(many=True)
    vendor_name = serializers.CharField(source='vendor.name', read_only=True)

    class Meta:
        model = PurchaseReturn
        fields = ['id', 'opco', 'return_number', 'vendor', 'vendor_name', 'po', 'grn', 'date', 'status', 'reason', 'total_amount', 'lines']
        read_only_fields = ['id', 'return_number', 'date']

    def validate(self, data):
        """ERP-144: Reject non-positive return quantities or quantities exceeding the original PO."""
        lines = data.get('lines')
        if self.instance is None and (not lines or len(lines) == 0):
            raise serializers.ValidationError({'lines': 'Purchase return must contain at least one line.'})
        po = data.get('po') or getattr(self.instance, 'po', None)
        if lines is not None:
            for idx, ln in enumerate(lines):
                qty = decimal.Decimal(str(ln.get('quantity') or 0))
                price = decimal.Decimal(str(ln.get('unit_price') or 0))
                if qty <= 0:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1}: Return quantity must be greater than zero.'})
                if price < 0:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1}: Unit price cannot be negative.'})
                if po:
                    mat = ln.get('material')
                    po_line = PurchaseOrderLine.objects.filter(po=po, material=mat).first()
                    if not po_line:
                        raise serializers.ValidationError({'lines': f'Line #{idx+1}: Item is not part of Purchase Order {po.po_number}.'})
                    max_allowed = po_line.received_quantity if po_line.received_quantity > 0 else po_line.quantity
                    already_returned = sum(
                        (
                            decimal.Decimal(str(rl.quantity))
                            for rl in PurchaseReturnLine.objects.filter(
                                return_doc__po=po,
                                material=mat
                            ).exclude(return_doc__status='CANCELLED').exclude(return_doc=self.instance)
                        ),
                        decimal.Decimal('0.00')
                    )
                    if qty > (max_allowed - already_returned):
                        raise serializers.ValidationError({
                            'lines': f'Line #{idx+1}: Return quantity ({qty}) exceeds returnable quantity ({max_allowed - already_returned}) for PO {po.po_number}.'
                        })
        return data

    def create(self, validated_data):
        lines_data = validated_data.pop('lines', [])
        rtv = PurchaseReturn.objects.create(**validated_data)
        for line in lines_data:
            PurchaseReturnLine.objects.create(return_doc=rtv, **line)
        return rtv
