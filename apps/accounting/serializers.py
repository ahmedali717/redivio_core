import decimal
from rest_framework import serializers
from .models import Account, CostCenter, JournalEntry, JournalEntryLine, GLEntry, PurchaseInvoice, PaymentEntry


class AccountSerializer(serializers.ModelSerializer):
    parent_name = serializers.CharField(source='parent.account_name', read_only=True)
    children_count = serializers.IntegerField(source='children.count', read_only=True)

    class Meta:
        model = Account
        fields = [
            'id', 'opco', 'account_number', 'account_name', 'root_type', 'account_type',
            'parent', 'parent_name', 'is_group', 'currency', 'balance', 'is_active',
            'children_count', 'extra_data', 'created_at', 'updated_at'
        ]


class CostCenterSerializer(serializers.ModelSerializer):
    class Meta:
        model = CostCenter
        fields = '__all__'


class JournalEntryLineSerializer(serializers.ModelSerializer):
    account_number = serializers.CharField(source='account.account_number', read_only=True)
    account_name = serializers.CharField(source='account.account_name', read_only=True)
    cost_center_name = serializers.CharField(source='cost_center.cost_center_name', read_only=True)

    class Meta:
        model = JournalEntryLine
        fields = [
            'id', 'journal_entry', 'account', 'account_number', 'account_name',
            'party_type', 'party_id', 'party_name', 'debit', 'credit',
            'cost_center', 'cost_center_name', 'remark', 'extra_data'
        ]
        read_only_fields = ['id', 'journal_entry']
        extra_kwargs = {
            'party_type': {'required': False, 'allow_blank': True},
            'party_id': {'required': False, 'allow_null': True},
            'party_name': {'required': False, 'allow_blank': True},
            'cost_center': {'required': False, 'allow_null': True},
            'remark': {'required': False, 'allow_blank': True},
            'extra_data': {'required': False}
        }


class JournalEntrySerializer(serializers.ModelSerializer):
    lines = JournalEntryLineSerializer(many=True, required=False, allow_null=True)
    created_by_username = serializers.CharField(source='created_by.username', read_only=True)

    class Meta:
        model = JournalEntry
        fields = [
            'id', 'opco', 'entry_number', 'posting_date', 'entry_type',
            'total_debit', 'total_credit', 'difference', 'status', 'docstatus',
            'reference_number', 'user_remark', 'created_by', 'created_by_username',
            'extra_data', 'created_at', 'updated_at', 'lines'
        ]
        # ERP-168: status MUST be changed via submit/cancel actions (never directly via PATCH on unbalanced journals)
        read_only_fields = ['entry_number', 'total_debit', 'total_credit', 'difference', 'status', 'docstatus']

    def to_internal_value(self, data):
        # تنظيف أسطر القيد لضمان عدم حدوث أخطاء تحويل أو قيم نصية فارغة
        if 'lines' in data and isinstance(data['lines'], list):
            cleaned_lines = []
            for line in data['lines']:
                if not isinstance(line, dict):
                    continue
                c_line = dict(line)
                if not c_line.get('party_type'):
                    c_line['party_type'] = 'NONE'
                if c_line.get('party_id') in ['', 'null', None, 0]:
                    c_line['party_id'] = None
                if c_line.get('cost_center') in ['', 'null', None, 0]:
                    c_line['cost_center'] = None
                if c_line.get('debit') in ['', None]:
                    c_line['debit'] = 0
                if c_line.get('credit') in ['', None]:
                    c_line['credit'] = 0
                cleaned_lines.append(c_line)
            data = dict(data)
            data['lines'] = cleaned_lines
        return super().to_internal_value(data)

    def validate(self, data):
        # ERP-126: Block editing submitted journal entries & validate all lines
        if self.instance is not None and (self.instance.status == 'SUBMITTED' or self.instance.docstatus == 1):
            raise serializers.ValidationError({'status': 'Submitted journal entries cannot be edited. Cancel or reverse instead.'})

        req = self.context.get('request')
        lines_data = req.data.get('lines') if req else data.get('lines')
        if self.instance is None and (not lines_data or not isinstance(lines_data, list) or len(lines_data) < 2):
            raise serializers.ValidationError({'lines': 'Journal entry must contain at least 2 lines.'})
        if lines_data is not None:
            if not isinstance(lines_data, list) or len(lines_data) < 2:
                raise serializers.ValidationError({'lines': 'Journal entry must contain at least 2 lines.'})
            for idx, line in enumerate(lines_data):
                debit = decimal.Decimal(str(line.get('debit') or 0))
                credit = decimal.Decimal(str(line.get('credit') or 0))
                if debit < 0 or credit < 0:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1}: Debit and credit amounts cannot be negative.'})
                if debit > 0 and credit > 0:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1}: A line cannot have both debit and credit values.'})
                if debit == 0 and credit == 0:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1}: Either debit or credit must be greater than zero.'})
                acc_id = line.get('account')
                if not acc_id:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1}: Account is required.'})
                acc = Account.objects.filter(id=acc_id).first()
                if not acc:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1}: Invalid account.'})
                if acc.is_group:
                    raise serializers.ValidationError({'lines': f"Line #{idx+1}: Cannot post to group account '{acc.account_number} - {acc.account_name}'."})
        return data

    def create(self, validated_data):
        lines_data = self.context.get('request').data.get('lines', []) if self.context.get('request') else []
        if 'lines' in validated_data:
            validated_data.pop('lines')

        journal_entry = JournalEntry.objects.create(**validated_data)
        for line in lines_data:
            party_id = line.get('party_id')
            if party_id == '' or party_id == 'null' or party_id is None:
                party_id = None
            else:
                try:
                    party_id = int(party_id)
                except (ValueError, TypeError):
                    party_id = None

            cost_center_id = line.get('cost_center')
            if cost_center_id == '' or cost_center_id == 'null' or cost_center_id is None:
                cost_center_id = None
            else:
                try:
                    cost_center_id = int(cost_center_id)
                except (ValueError, TypeError):
                    cost_center_id = None

            JournalEntryLine.objects.create(
                journal_entry=journal_entry,
                account_id=line.get('account'),
                party_type=line.get('party_type') or 'NONE',
                party_id=party_id,
                party_name=line.get('party_name') or '',
                debit=line.get('debit') or 0,
                credit=line.get('credit') or 0,
                cost_center_id=cost_center_id,
                remark=line.get('remark') or ''
            )
        journal_entry.validate_and_compute_totals()
        return journal_entry

    def update(self, instance, validated_data):
        lines_data = self.context.get('request').data.get('lines', None) if self.context.get('request') else None
        if 'lines' in validated_data:
            validated_data.pop('lines')

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        if lines_data is not None:
            instance.lines.all().delete()
            for line in lines_data:
                party_id = line.get('party_id')
                if party_id == '' or party_id == 'null' or party_id is None:
                    party_id = None
                else:
                    try:
                        party_id = int(party_id)
                    except (ValueError, TypeError):
                        party_id = None

                cost_center_id = line.get('cost_center')
                if cost_center_id == '' or cost_center_id == 'null' or cost_center_id is None:
                    cost_center_id = None
                else:
                    try:
                        cost_center_id = int(cost_center_id)
                    except (ValueError, TypeError):
                        cost_center_id = None

                JournalEntryLine.objects.create(
                    journal_entry=instance,
                    account_id=line.get('account'),
                    party_type=line.get('party_type') or 'NONE',
                    party_id=party_id,
                    party_name=line.get('party_name') or '',
                    debit=line.get('debit') or 0,
                    credit=line.get('credit') or 0,
                    cost_center_id=cost_center_id,
                    remark=line.get('remark') or ''
                )
        instance.validate_and_compute_totals()
        return instance



class GLEntrySerializer(serializers.ModelSerializer):
    account_number = serializers.CharField(source='account.account_number', read_only=True)
    account_name = serializers.CharField(source='account.account_name', read_only=True)

    class Meta:
        model = GLEntry
        fields = [
            'id', 'opco', 'posting_date', 'account', 'account_number', 'account_name',
            'party_type', 'party_id', 'party_name', 'debit', 'credit',
            'voucher_type', 'voucher_no', 'cost_center', 'remarks', 'is_cancelled', 'created_at'
        ]


class PurchaseInvoiceSerializer(serializers.ModelSerializer):
    vendor_name = serializers.CharField(source='vendor.name', read_only=True)
    po_number = serializers.CharField(source='purchase_order.po_number', read_only=True)
    items = serializers.SerializerMethodField()
    gl_entries = serializers.SerializerMethodField()
    payment_entries = serializers.SerializerMethodField()

    class Meta:
        model = PurchaseInvoice
        fields = [
            'id', 'opco', 'invoice_number', 'vendor', 'vendor_name',
            'purchase_order', 'po_number', 'receipt', 'posting_date', 'due_date',
            'currency', 'exchange_rate', 'subtotal', 'discount_amount', 'tax_amount',
            'grand_total', 'paid_amount', 'status', 'docstatus',
            'credit_to_account', 'expense_account', 'notes', 'extra_data', 'created_at',
            'items', 'gl_entries', 'payment_entries'
        ]
        read_only_fields = ['invoice_number', 'paid_amount']

    def validate(self, data):
        # ERP-125: Strict purchase bill validation
        subtotal = decimal.Decimal(str(data.get('subtotal') if data.get('subtotal') is not None else getattr(self.instance, 'subtotal', 0) or 0))
        discount = decimal.Decimal(str(data.get('discount_amount') if data.get('discount_amount') is not None else getattr(self.instance, 'discount_amount', 0) or 0))
        tax = decimal.Decimal(str(data.get('tax_amount') if data.get('tax_amount') is not None else getattr(self.instance, 'tax_amount', 0) or 0))
        grand = decimal.Decimal(str(data.get('grand_total') if data.get('grand_total') is not None else getattr(self.instance, 'grand_total', 0) or 0))

        if subtotal <= 0:
            raise serializers.ValidationError({'subtotal': 'Subtotal must be greater than zero.'})
        if discount < 0 or tax < 0 or grand <= 0:
            raise serializers.ValidationError({'grand_total': 'Bill amounts cannot be negative or zero.'})
        expected = (subtotal - discount + tax).quantize(decimal.Decimal('0.01'))
        if abs(grand - expected) > decimal.Decimal('0.05'):
            raise serializers.ValidationError({'grand_total': f'Grand total ({grand}) does not match subtotal - discount + tax ({expected}).'})

        posting_date = data.get('posting_date') or getattr(self.instance, 'posting_date', None)
        due_date = data.get('due_date') or getattr(self.instance, 'due_date', None)
        if posting_date and due_date and due_date < posting_date:
            raise serializers.ValidationError({'due_date': 'Due date cannot be earlier than the bill date.'})

        po = data.get('purchase_order')
        if self.instance is None and po:
            # ERP-153: Block creating a bill on a DRAFT or CANCELLED Purchase Order
            if po.status in ('DRAFT', 'draft', 'CANCELLED', 'cancelled'):
                raise serializers.ValidationError({
                    'purchase_order': f'Cannot create a bill against a {po.status} Purchase Order ({po.po_number}). Approve or receive it first.'
                })
            # ERP-152 & ERP-153: Allow partial billing up to remaining PO amount, block over-billing or double-billing full PO
            from django.db.models import Sum
            already_billed = PurchaseInvoice.objects.filter(purchase_order=po).exclude(status='CANCELLED').aggregate(
                total=Sum('grand_total')
            )['total'] or decimal.Decimal('0.00')
            po_limit = decimal.Decimal(str(po.grand_total or po.total_amount or 0))
            if po_limit > 0 and (already_billed + grand) > (po_limit + decimal.Decimal('0.05')):
                remaining = max(decimal.Decimal('0.00'), po_limit - already_billed)
                if remaining <= decimal.Decimal('0.05'):
                    raise serializers.ValidationError({'purchase_order': f'Purchase Order {po.po_number} has already been fully billed.'})
                raise serializers.ValidationError({
                    'grand_total': f'Bill amount ({grand}) exceeds remaining unbilled balance ({remaining:.2f}) for Purchase Order {po.po_number}.'
                })
        return data

    def get_items(self, obj):
        if obj.extra_data and isinstance(obj.extra_data, dict) and 'items' in obj.extra_data:
            return obj.extra_data['items']
        if obj.purchase_order:
            lines = []
            for l in obj.purchase_order.lines.all():
                lines.append({
                    'material': l.material_id,
                    'material_name': l.material.name if l.material else '',
                    'material_sku': l.material.sku if l.material else '',
                    'quantity': float(l.quantity),
                    'received_qty': float(getattr(l, 'received_qty', l.quantity)),
                    'unit_price': float(l.unit_price),
                    'line_total': float(l.quantity * l.unit_price)
                })
            return lines
        return []

    def get_gl_entries(self, obj):
        from .models import GLEntry
        gls = GLEntry.objects.filter(voucher_no__in=[obj.invoice_number, f"REV-{obj.invoice_number}"]).select_related('account')
        return [{
            'id': g.id,
            'posting_date': str(g.posting_date),
            'account_number': g.account.account_number if g.account else '',
            'account_name': g.account.account_name if g.account else '',
            'party_name': g.party_name or '',
            'debit': float(g.debit),
            'credit': float(g.credit),
            'remarks': g.remarks,
            'voucher_type': g.voucher_type,
            'voucher_no': g.voucher_no,
            'is_cancelled': getattr(g, 'is_cancelled', False)
        } for g in gls]

    def get_payment_entries(self, obj):
        from .models import PaymentEntry
        pays = PaymentEntry.objects.filter(purchase_invoice=obj).select_related('paid_from_account', 'paid_to_account')
        return [{
            'id': p.id,
            'entry_number': p.entry_number,
            'posting_date': str(p.posting_date),
            'paid_amount': float(p.paid_amount),
            'payment_method': p.payment_method,
            'reference_no': p.reference_no,
            'status': p.status,
            'paid_from_name': p.paid_from_account.account_name if p.paid_from_account else '',
            'paid_to_name': p.paid_to_account.account_name if p.paid_to_account else ''
        } for p in pays]


class PaymentEntrySerializer(serializers.ModelSerializer):
    paid_from_name = serializers.CharField(source='paid_from_account.account_name', read_only=True)
    paid_to_name = serializers.CharField(source='paid_to_account.account_name', read_only=True)
    paid_amount = serializers.DecimalField(max_digits=18, decimal_places=2, min_value=decimal.Decimal('0.01'))

    class Meta:
        model = PaymentEntry
        fields = [
            'id', 'opco', 'entry_number', 'payment_type', 'party_type', 'party_id', 'party_name',
            'sales_invoice', 'purchase_invoice', 'paid_from_account', 'paid_from_name',
            'paid_to_account', 'paid_to_name', 'paid_amount', 'posting_date',
            'payment_method', 'reference_no', 'status', 'docstatus', 'notes',
            'extra_data', 'created_at'
        ]
        read_only_fields = ['entry_number', 'docstatus']

    def validate(self, data):
        import datetime
        paid_from = data.get('paid_from_account')
        paid_to = data.get('paid_to_account')
        amount = data.get('paid_amount')
        posting_date = data.get('posting_date')

        if amount is not None and amount <= 0:
            raise serializers.ValidationError({"paid_amount": "Payment amount must be greater than zero. / مبلغ السند يجب أن يكون أكبر من الصفر."})
        if paid_from and paid_to and paid_from == paid_to:
            raise serializers.ValidationError({"paid_to_account": "The receiving account cannot be the same as the paying account. / لا يمكن أن يكون الحساب المستلم هو نفس الحساب المدفوع منه."})
        # ERP-122: Reject future payment dates
        if posting_date and posting_date > datetime.date.today():
            raise serializers.ValidationError({"posting_date": "Payment date cannot be in the future."})

        # ERP-122 & ERP-161: Validate against linked Sales Invoice (must be posted first)
        si = data.get('sales_invoice')
        if si:
            if si.status in ('PAID', 'CANCELLED'):
                raise serializers.ValidationError({"sales_invoice": f"Sales Invoice {si.invoice_number} is already {si.status}."})
            from apps.accounting.models import GLEntry
            is_posted = bool((si.extra_data or {}).get('is_posted')) or GLEntry.objects.filter(
                opco=si.opco, voucher_no=si.invoice_number, is_cancelled=False
            ).exists()
            if not is_posted:
                raise serializers.ValidationError({"sales_invoice": f"Sales Invoice {si.invoice_number} is unposted (Draft). Post it to the General Ledger before recording payment."})
            remaining = decimal.Decimal(str(si.total_amount or 0)) - decimal.Decimal(str(si.paid_amount or 0))
            if amount is not None and decimal.Decimal(str(amount)) > remaining + decimal.Decimal('0.01'):
                raise serializers.ValidationError({"paid_amount": f"Payment ({amount}) exceeds remaining balance ({remaining:.2f}) on invoice {si.invoice_number}."})
            party_id = data.get('party_id')
            if party_id and int(party_id) != si.customer_id:
                raise serializers.ValidationError({"party_id": "Selected customer does not match the invoice customer."})

        # ERP-122: Validate against linked Purchase Invoice
        pi = data.get('purchase_invoice')
        if pi:
            if pi.status in ('PAID', 'CANCELLED'):
                raise serializers.ValidationError({"purchase_invoice": f"Purchase Bill {pi.invoice_number} is already {pi.status}."})
            remaining = decimal.Decimal(str(pi.grand_total or 0)) - decimal.Decimal(str(pi.paid_amount or 0))
            if amount is not None and decimal.Decimal(str(amount)) > remaining + decimal.Decimal('0.01'):
                raise serializers.ValidationError({"paid_amount": f"Payment ({amount}) exceeds remaining balance ({remaining:.2f}) on bill {pi.invoice_number}."})
            party_id = data.get('party_id')
            if party_id and int(party_id) != pi.vendor_id:
                raise serializers.ValidationError({"party_id": "Selected vendor does not match the bill vendor."})

        return data
