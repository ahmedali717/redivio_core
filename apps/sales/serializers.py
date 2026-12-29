from rest_framework import serializers
import decimal
from .models import Customer, SalesOrder, SalesOrderLine, SalesInvoice, CustomerPayment, StockDelivery, StockDeliveryLine

class CustomerSerializer(serializers.ModelSerializer):
    class Meta:
        model = Customer
        fields = '__all__'

    def validate(self, attrs):
        # ERP-135: Reject duplicate customer codes within the same company
        code = (attrs.get('code') or '').strip()
        opco = attrs.get('opco') or getattr(self.instance, 'opco', None)
        if code and opco:
            qs = Customer.objects.filter(opco=opco, code__iexact=code)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError({'code': f"Customer code '{code}' already exists in this company."})
        return attrs

class SalesOrderLineSerializer(serializers.ModelSerializer):
    material_name = serializers.ReadOnlyField(source='material.name')
    material_sku = serializers.ReadOnlyField(source='material.sku')
    quantity = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=decimal.Decimal('0.001'))
    unit_price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=decimal.Decimal('0.00'))
    discount_rate = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=decimal.Decimal('0.00'), max_value=decimal.Decimal('100.00'), required=False, default=0)
    tax_rate = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=decimal.Decimal('0.00'), max_value=decimal.Decimal('100.00'), required=False, default=14)
    price = serializers.DecimalField(source='unit_price', max_digits=10, decimal_places=2, read_only=True)
    
    class Meta:
        model = SalesOrderLine
        fields = [
            'id', 'so', 'material', 'material_name', 'material_sku', 'uom', 'quantity', 'unit_price', 'price',
            'discount_rate', 'discount_amount', 'gross_total', 'total', 'tax_rate', 'tax_amount',
            'shipped_quantity', 'billed_quantity', 'remaining_quantity', 'unbilled_quantity',
            'storage_bin', 'notes', 'extra_data'
        ]
        read_only_fields = [
            'id', 'so', 'material_name', 'material_sku', 'price',
            'gross_total', 'total', 'tax_amount', 'discount_amount',
            'shipped_quantity', 'billed_quantity', 'remaining_quantity', 'unbilled_quantity'
        ]

class StockDeliveryLineSerializer(serializers.ModelSerializer):
    material_id = serializers.IntegerField(required=False)
    material_name = serializers.ReadOnlyField(source='material.name')
    material_sku = serializers.ReadOnlyField(source='material.sku')
    storage_bin_code = serializers.ReadOnlyField(source='storage_bin.bin_code')
    
    class Meta:
        model = StockDeliveryLine
        fields = ['id', 'material', 'material_id', 'material_name', 'material_sku', 'quantity', 'storage_bin', 'storage_bin_code']
        extra_kwargs = {
            'material': {'required': False, 'allow_null': True},
            'storage_bin': {'required': False, 'allow_null': True},
        }

class StockDeliverySerializer(serializers.ModelSerializer):
    items = StockDeliveryLineSerializer(many=True)
    manual_contact_name = serializers.CharField(required=False, allow_blank=True)
    customer_name = serializers.ReadOnlyField(source='so.customer.name')
    so_number = serializers.ReadOnlyField(source='so.so_number')
    
    class Meta:
        model = StockDelivery
        fields = [
            'id', 'opco', 'delivery_number', 'so', 'so_number', 'customer_name', 'date', 'created_by', 
            'tracking_number', 'driver_name', 'vehicle_plate', 'delivery_address', 
            'notes', 'extra_data', 'items', 'manual_contact_name'
        ]
        read_only_fields = ['id', 'delivery_number', 'date', 'created_by']
        extra_kwargs = {
            'so': {'required': False, 'allow_null': True},
        }

    def validate(self, data):
        from django.db.models import Sum
        from apps.wms.models import StockQuant
        items = data.get('items') or []
        if not items:
            raise serializers.ValidationError({'items': 'At least one delivery item is required.'})
        so = data.get('so')
        if so and so.status != 'CONFIRMED':
            raise serializers.ValidationError({'so': f"Cannot deliver Sales Order {so.so_number} with status '{so.status}'. Order must be CONFIRMED."})
        opco = data.get('opco') or (so.opco if so else None)
        for item in items:
            qty = decimal.Decimal(str(item.get('quantity') or 0))
            if qty <= 0:
                raise serializers.ValidationError({'items': 'Delivery quantity must be greater than zero.'})
            mat = item.get('material')
            mat_id = mat.id if mat else item.get('material_id')
            if not mat_id:
                raise serializers.ValidationError({'items': 'Material is required for every delivery line.'})
            if so:
                so_line = SalesOrderLine.objects.filter(so=so, material_id=mat_id).first()
                if not so_line:
                    raise serializers.ValidationError({'items': 'Item is not on this Sales Order.'})
                remaining = decimal.Decimal(str(so_line.quantity)) - decimal.Decimal(str(so_line.shipped_quantity))
                if qty > remaining:
                    raise serializers.ValidationError({'items': f'Delivery quantity ({qty}) exceeds remaining ordered quantity ({remaining}).'})
            sb = item.get('storage_bin')
            if sb:
                sq = StockQuant.objects.filter(material_id=mat_id, storage_bin=sb).first()
                avail = decimal.Decimal(str(sq.quantity)) if sq else decimal.Decimal('0')
                if qty > avail:
                    raise serializers.ValidationError({'items': f'Insufficient stock in bin {sb.code}: available {avail}, requested {qty}.'})
            elif opco:
                avail = StockQuant.objects.filter(opco=opco, material_id=mat_id).aggregate(t=Sum('quantity'))['t'] or decimal.Decimal('0')
                if qty > decimal.Decimal(str(avail)):
                    raise serializers.ValidationError({'items': f'Insufficient stock available ({avail}) for requested delivery ({qty}).'})
        return data

    def create(self, validated_data):
        items_data = validated_data.pop('items')
        manual_contact = validated_data.pop('manual_contact_name', None)
        delivery = StockDelivery.objects.create(**validated_data)
        
        from django.apps import apps
        StockMove = apps.get_model('wms', 'StockMove')
        total_cogs = decimal.Decimal('0.00')
        
        for item in items_data:
            material_id = item.pop('material_id', None)
            material = item.get('material')
            if not material and material_id:
                from apps.item_master.models import Material
                material = Material.objects.get(id=material_id)
                item['material'] = material

            # 1. إنشاء سطر الصرف
            StockDeliveryLine.objects.create(delivery=delivery, **item)
            
            # 2. تحديث التراكمي في الـ SO Line فقط لو فيه SO
            if delivery.so:
                try:
                    so_line = SalesOrderLine.objects.get(so=delivery.so, material=item['material'])
                    so_line.shipped_quantity += item['quantity']
                    so_line.save()
                except SalesOrderLine.DoesNotExist:
                    pass
            
            # 3. تسجيل حركة مخزنية (OUT)
            bin_obj = item.get('storage_bin')
            if not bin_obj:
                from apps.wms.models import StorageBin
                # البحث عن أول رف متاح به كمية من هذا الصنف أو أي رف
                bin_obj = StorageBin.objects.filter(plant__opco=delivery.opco).first()

            StockMove.objects.create(
                opco=delivery.opco,
                material=item['material'],
                quantity=item['quantity'],
                move_type='OUT',
                source_bin=bin_obj,
                reference=f"DN: {delivery.delivery_number}",
                vendor_name=manual_contact or (delivery.so.customer.name if delivery.so else "")
            )
            unit_cost = decimal.Decimal(str(getattr(item['material'], 'standard_price', 0) or 0))
            total_cogs += (unit_cost * decimal.Decimal(str(item['quantity']))).quantize(decimal.Decimal('0.01'))
            
        if delivery.so:
            so = delivery.so
            lines = list(so.lines.all())
            if lines and all(l.shipped_quantity >= l.quantity for l in lines):
                so.status = 'SHIPPED'
            so.save()

        # ERP-127: Post COGS & Stock in Hand reduction to General Ledger on delivery
        if total_cogs > 0:
            try:
                import datetime
                from apps.accounting.models import Account, GLEntry
                if not GLEntry.objects.filter(opco=delivery.opco, voucher_type='StockDelivery', voucher_no=delivery.delivery_number, is_cancelled=False).exists():
                    cogs_acc = Account.objects.filter(opco=delivery.opco, account_number='5110', is_group=False).first() or Account.objects.filter(opco=delivery.opco, account_type='COST_OF_GOODS_SOLD', is_group=False).first()
                    inv_acc = Account.objects.filter(opco=delivery.opco, account_number='1151', is_group=False).first() or Account.objects.filter(opco=delivery.opco, account_type='STOCK', is_group=False).first()
                    if cogs_acc and inv_acc:
                        posting_date = datetime.date.today()
                        GLEntry.objects.create(opco=delivery.opco, posting_date=posting_date, account=cogs_acc, debit=total_cogs, credit=decimal.Decimal('0'), voucher_type='StockDelivery', voucher_no=delivery.delivery_number, remarks=f"COGS for Delivery {delivery.delivery_number}")
                        GLEntry.objects.create(opco=delivery.opco, posting_date=posting_date, account=inv_acc, debit=decimal.Decimal('0'), credit=total_cogs, voucher_type='StockDelivery', voucher_no=delivery.delivery_number, remarks=f"Inventory Deduction for Delivery {delivery.delivery_number}")
                        cogs_acc.recalculate_balance()
                        inv_acc.recalculate_balance()
            except Exception:
                pass
        # ERP-165: Deduct FEFO batch lots on sales delivery when batches exist for delivered materials
        try:
            from apps.wms.batch_views import deduct_material_batches_fefo
            for it in items_data:
                deduct_material_batches_fefo(delivery.opco, it['material'], it.get('quantity'), reference=f"DELIVERY:{delivery.delivery_number}")
        except Exception:
            pass
        return delivery

class SalesInvoiceSerializer(serializers.ModelSerializer):
    customer_name = serializers.ReadOnlyField(source='customer.name')
    so_number = serializers.ReadOnlyField(source='sales_order.so_number')
    is_posted = serializers.SerializerMethodField()

    class Meta:
        model = SalesInvoice
        fields = '__all__'

    def get_is_posted(self, obj):
        if obj.extra_data and obj.extra_data.get('is_posted'):
            return True
        try:
            from apps.accounting.models import GLEntry
            return GLEntry.objects.filter(opco=obj.opco, voucher_no=obj.invoice_number, is_cancelled=False).exists()
        except Exception:
            return False

class SalesOrderSerializer(serializers.ModelSerializer):
    lines = SalesOrderLineSerializer(many=True, required=False)
    customer_name = serializers.ReadOnlyField(source='customer.name')
    deliveries = StockDeliverySerializer(many=True, read_only=True)
    invoices = SalesInvoiceSerializer(many=True, read_only=True)
    deliveries_count = serializers.SerializerMethodField()
    invoices_count = serializers.SerializerMethodField()
    
    class Meta:
        model = SalesOrder
        fields = [
            'id', 'opco', 'so_number', 'customer', 'customer_name', 'date', 
            'delivery_date', 'customer_po_reference', 'customer_po_date',
            'currency', 'exchange_rate', 'payment_terms', 'shipping_terms',
            'shipping_address', 'billing_address', 'status',
            'subtotal', 'discount_rate', 'discount_amount', 'total_amount', 'tax_amount', 'grand_total',
            'terms_and_conditions', 'notes', 'extra_data',
            'lines', 'deliveries', 'invoices', 'deliveries_count', 'invoices_count'
        ]
        extra_kwargs = {
            'so_number': {'required': False, 'allow_blank': True},
        }

    def get_deliveries_count(self, obj):
        return obj.deliveries.count()

    def get_invoices_count(self, obj):
        return obj.invoices.count()

    def validate(self, attrs):
        # ERP-128 & ERP-168: Cannot create or directly set an SO to SHIPPED/DELIVERED without an actual delivery
        req_status = attrs.get('status')
        if req_status in ['SHIPPED', 'DELIVERED']:
            if self.instance is None:
                raise serializers.ValidationError({'status': 'A new Sales Order cannot be created as SHIPPED without a stock delivery.'})
            if self.instance.status not in ['SHIPPED', 'DELIVERED'] and not self.instance.deliveries.exists() and not self.instance.lines.filter(shipped_quantity__gt=0).exists():
                raise serializers.ValidationError({'status': 'Cannot mark Sales Order as SHIPPED without recording a Stock Delivery.'})
        # ERP-145 & ERP-168: Cannot cancel or revert a Sales Order that has already been delivered/shipped
        if self.instance is not None and req_status in ['CANCELLED', 'cancelled', 'DRAFT', 'draft', 'CONFIRMED', 'confirmed']:
            if (
                self.instance.status in ['SHIPPED', 'DELIVERED']
                or self.instance.deliveries.exists()
                or self.instance.lines.filter(shipped_quantity__gt=0).exists()
            ):
                if req_status in ['CANCELLED', 'cancelled']:
                    raise serializers.ValidationError({
                        'status': f"Cannot cancel Sales Order {self.instance.so_number} because it has already been delivered. Create a Sales Return instead."
                    })
                if self.instance.status in ['SHIPPED', 'DELIVERED'] and req_status in ['DRAFT', 'draft']:
                    raise serializers.ValidationError({
                        'status': f"Cannot revert delivered Sales Order {self.instance.so_number} back to DRAFT."
                    })
        return attrs

    def create(self, validated_data):
        lines_data = validated_data.pop('lines', [])
        so = SalesOrder.objects.create(**validated_data)
        for line in lines_data:
            material = line.get('material')
            if isinstance(material, dict):
                line['material_id'] = material.get('id')
                line.pop('material', None)
            SalesOrderLine.objects.create(so=so, **line)
        so.calculate_totals()
        return so

    def update(self, instance, validated_data):
        lines_data = validated_data.pop('lines', None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if lines_data is not None and instance.status in ['DRAFT', 'draft']:
            instance.lines.all().delete()
            for line in lines_data:
                material = line.get('material')
                if isinstance(material, dict):
                    line['material_id'] = material.get('id')
                    line.pop('material', None)
                SalesOrderLine.objects.create(so=instance, **line)
        instance.calculate_totals()
        return instance

class CustomerPaymentSerializer(serializers.ModelSerializer):
    customer_name = serializers.ReadOnlyField(source='customer.name')
    class Meta:
        model = CustomerPayment
        fields = '__all__'


# --- Sales Return Serializers ---
from .models import SalesReturn, SalesReturnLine

class SalesReturnLineSerializer(serializers.ModelSerializer):
    material_name = serializers.ReadOnlyField(source='material.name')

    class Meta:
        model = SalesReturnLine
        fields = ['id', 'material', 'material_name', 'quantity', 'unit_price']


class SalesReturnSerializer(serializers.ModelSerializer):
    lines = SalesReturnLineSerializer(many=True)
    customer_name = serializers.ReadOnlyField(source='customer.name')

    class Meta:
        model = SalesReturn
        fields = ['id', 'opco', 'return_number', 'customer', 'customer_name', 'sales_order', 'invoice', 'date', 'status', 'reason', 'total_amount', 'lines']
        read_only_fields = ['id', 'return_number', 'date']

    def validate(self, attrs):
        """ERP-144: Reject negative/zero return quantities or quantities exceeding the original Sales Order."""
        lines = attrs.get('lines')
        if self.instance is None and (not lines or len(lines) == 0):
            raise serializers.ValidationError({'lines': 'Sales return must contain at least one line.'})
        so = attrs.get('sales_order') or getattr(self.instance, 'sales_order', None)
        if lines is not None:
            for idx, ln in enumerate(lines):
                qty = decimal.Decimal(str(ln.get('quantity') or 0))
                price = decimal.Decimal(str(ln.get('unit_price') or 0))
                if qty <= 0:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1}: Return quantity must be greater than zero.'})
                if price < 0:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1}: Unit price cannot be negative.'})
                if so:
                    mat = ln.get('material')
                    so_line = SalesOrderLine.objects.filter(so=so, material=mat).first()
                    if not so_line:
                        raise serializers.ValidationError({'lines': f'Line #{idx+1}: Item is not part of Sales Order {so.so_number}.'})
                    max_allowed = so_line.shipped_quantity if so_line.shipped_quantity > 0 else so_line.quantity
                    already_returned = sum(
                        (
                            decimal.Decimal(str(rl.quantity))
                            for rl in SalesReturnLine.objects.filter(
                                return_doc__sales_order=so,
                                material=mat
                            ).exclude(return_doc__status='CANCELLED').exclude(return_doc=self.instance)
                        ),
                        decimal.Decimal('0.00')
                    )
                    if qty > (max_allowed - already_returned):
                        raise serializers.ValidationError({
                            'lines': f'Line #{idx+1}: Return quantity ({qty}) exceeds returnable quantity ({max_allowed - already_returned}) for SO {so.so_number}.'
                        })
        return attrs

    def create(self, validated_data):
        lines_data = validated_data.pop('lines', [])
        rfc = SalesReturn.objects.create(**validated_data)
        for line in lines_data:
            SalesReturnLine.objects.create(return_doc=rfc, **line)
        return rfc
