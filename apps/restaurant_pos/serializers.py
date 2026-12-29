from rest_framework import serializers
from .models import POSTerminal, POSOrder, POSOrderLine, POSSession, Recipe, RecipeItem, POSCashTransaction, RestaurantFloor, RestaurantTable, PromoCode


class POSTerminalSerializer(serializers.ModelSerializer):
    class Meta:
        model = POSTerminal
        fields = '__all__'


class POSOrderLineSerializer(serializers.ModelSerializer):
    material_name = serializers.CharField(source='material.name', read_only=True)

    class Meta:
        model = POSOrderLine
        fields = ['id', 'material', 'material_name', 'qty', 'unit_price', 'subtotal', 'kitchen_notes']


class POSOrderSerializer(serializers.ModelSerializer):
    lines = POSOrderLineSerializer(many=True)
    net_total = serializers.SerializerMethodField()
    discount_type = serializers.SerializerMethodField()
    discount_value = serializers.SerializerMethodField()
    discount_amount = serializers.SerializerMethodField()
    promo_code_text = serializers.SerializerMethodField()
    discount_approved_by = serializers.SerializerMethodField()
    customer_name = serializers.SerializerMethodField()
    customer_phone = serializers.SerializerMethodField()
    customer_address = serializers.SerializerMethodField()
    delivery_notes = serializers.SerializerMethodField()
    sales_customer = serializers.SerializerMethodField()

    def _safe_get(self, obj, attr, default=None):
        """يرجع قيمة الحقل بأمان حتى لو العمود مش موجود في الـ DB بعد"""
        try:
            return getattr(obj, attr, default)
        except Exception:
            return default

    def get_net_total(self, obj):
        try:
            disc = float(self._safe_get(obj, 'discount_amount', 0) or 0)
            return round(float(obj.total_amount) - disc, 2)
        except Exception:
            return float(obj.total_amount)

    def get_discount_type(self, obj):     return self._safe_get(obj, 'discount_type', 'none')
    def get_discount_value(self, obj):    return self._safe_get(obj, 'discount_value', 0)
    def get_discount_amount(self, obj):   return self._safe_get(obj, 'discount_amount', 0)
    def get_promo_code_text(self, obj):   return self._safe_get(obj, 'promo_code_text', '')
    def get_discount_approved_by(self, obj): return self._safe_get(obj, 'discount_approved_by', '')
    def get_customer_name(self, obj):     return self._safe_get(obj, 'customer_name', '')
    def get_customer_phone(self, obj):    return self._safe_get(obj, 'customer_phone', '')
    def get_customer_address(self, obj):  return self._safe_get(obj, 'customer_address', '')
    def get_delivery_notes(self, obj):    return self._safe_get(obj, 'delivery_notes', '')
    def get_sales_customer(self, obj):
        try:
            sc = getattr(obj, 'sales_customer_id', None)
            return sc
        except Exception:
            return None

    class Meta:
        model = POSOrder
        fields = [
            'id', 'opco', 'session', 'order_ref', 'order_type',
            'table_number', 'guest_count', 'total_amount', 'net_total',
            'payment_method', 'status', 'created_at', 'lines',
            'discount_type', 'discount_value', 'discount_amount', 'promo_code_text', 'discount_approved_by',
            'customer_name', 'customer_phone', 'customer_address', 'delivery_notes', 'sales_customer'
        ]
        read_only_fields = ['order_ref', 'net_total']

    def validate(self, attrs):
        from decimal import Decimal
        from django.db.models import Sum
        from apps.wms.models import StockQuant

        # ERP-123: Reject closed session
        session = attrs.get('session')
        if session and session.is_closed:
            raise serializers.ValidationError({'session': 'Cannot create an order on a closed POS shift.'})

        lines = attrs.get('lines') or []
        if not lines:
            raise serializers.ValidationError({'lines': 'POS order must contain at least one item.'})

        opco = attrs.get('opco') or (session.opco if session else None)
        computed_sub = Decimal('0.00')
        computed_vat = Decimal('0.00')
        for idx, ln in enumerate(lines):
            qty = int(ln.get('qty') or 0)
            if qty <= 0:
                raise serializers.ValidationError({'lines': f'Line #{idx+1}: Quantity must be greater than zero.'})
            mat = ln.get('material')
            if not mat:
                raise serializers.ValidationError({'lines': f'Line #{idx+1}: Material is required.'})
            # Enforce server-side catalog price when item has a configured sales_price
            catalog_price = Decimal(str(getattr(mat, 'sales_price', 0) or 0))
            if catalog_price > 0:
                ln['unit_price'] = catalog_price
            else:
                up = Decimal(str(ln.get('unit_price') or 0))
                if up < 0:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1}: Unit price cannot be negative.'})
                ln['unit_price'] = up
            ln['subtotal'] = (ln['unit_price'] * Decimal(qty)).quantize(Decimal('0.01'))
            computed_sub += ln['subtotal']
            rate = Decimal(str(getattr(mat, 'tax_rate', 14) or 0))
            computed_vat += (ln['subtotal'] * rate / Decimal('100')).quantize(Decimal('0.01'))

            # Enforce available stock if stock quants exist for this storable item
            if opco and not getattr(mat, 'is_service', False):
                qs = StockQuant.objects.filter(opco=opco, material=mat)
                if qs.exists():
                    avail = Decimal(str(qs.aggregate(t=Sum('quantity'))['t'] or 0))
                    if Decimal(qty) > avail:
                        raise serializers.ValidationError({'lines': f"Insufficient stock for '{mat.name}': available {avail}, requested {qty}."})

        # Validate discount bounds (0..100% and <= gross total)
        disc_type = str(self.initial_data.get('discount_type') or 'none').lower()
        disc_val = Decimal(str(self.initial_data.get('discount_value') or 0))
        disc_amt = Decimal(str(self.initial_data.get('discount_amount') or 0))
        if disc_val < 0 or disc_amt < 0:
            raise serializers.ValidationError({'discount_value': 'Discount cannot be negative.'})
        if disc_type == 'percentage' and disc_val > Decimal('100'):
            raise serializers.ValidationError({'discount_value': 'Percentage discount cannot exceed 100%.'})
        service_charge = (computed_sub * Decimal('0.12')).quantize(Decimal('0.01')) if attrs.get('order_type') == 'DINE_IN' else Decimal('0.00')
        gross = computed_sub + computed_vat + service_charge
        if disc_amt > gross:
            raise serializers.ValidationError({'discount_amount': 'Discount cannot exceed order total.'})
        # ERP-123: Require a real authorized Manager/Admin approver in the same OpCo for manual discounts > 15%
        promo_code_text = str(self.initial_data.get('promo_code_text') or '').strip()
        approved_by = str(self.initial_data.get('discount_approved_by') or '').strip()
        effective_disc_pct = (disc_val if disc_type == 'percentage' else ((disc_amt / gross * Decimal('100')) if gross > 0 else Decimal('0')))
        if effective_disc_pct > Decimal('15') and not promo_code_text:
            if not approved_by:
                raise serializers.ValidationError({
                    'discount_approved_by': 'Manual discounts above 15% require manager approval.'
                })
            from django.contrib.auth.models import User
            from django.db.models import Q
            from apps.core.models import CompanyUser
            opco_obj = attrs.get('opco') or (self.instance.opco if self.instance else None)
            approver = User.objects.filter(
                Q(username__iexact=approved_by) | Q(email__iexact=approved_by)
            ).filter(is_active=True).first()
            is_valid_mgr = False
            if approver:
                if approver.is_superuser:
                    is_valid_mgr = True
                elif opco_obj and CompanyUser.objects.filter(
                    user=approver, company=opco_obj, role__in=['admin', 'manager']
                ).exists():
                    is_valid_mgr = True
            if not is_valid_mgr:
                raise serializers.ValidationError({
                    'discount_approved_by': f'Approver "{approved_by}" is not an authorized manager or admin in this company.'
                })
        # ERP-170: Validate delivery phone BEFORE creating an open draft order
        cust_phone = str(self.initial_data.get('customer_phone') or attrs.get('customer_phone') or '').strip()
        if cust_phone:
            import re
            digits_only = re.sub(r'[^0-9]', '', cust_phone)
            if len(digits_only) < 7 or re.search(r'[A-Za-z\u0621-\u064A]', cust_phone):
                raise serializers.ValidationError({
                    'customer_phone': 'Invalid delivery phone number. Please enter digits only (at least 7 digits).'
                })
        if computed_sub > 0:
            attrs['total_amount'] = max(Decimal('0.00'), (gross - disc_amt).quantize(Decimal('0.01')))
        return attrs

    def create(self, validated_data):
        lines_data = validated_data.pop('lines')
        
        # Pull read-only customer fields from initial_data to save them in DB if present on the model
        for f in ['customer_name', 'customer_phone', 'customer_address', 'delivery_notes']:
            val = self.initial_data.get(f)
            if val is not None:
                if hasattr(POSOrder, f):
                    validated_data[f] = val
                    
        order = POSOrder.objects.create(**validated_data)
        for line_data in lines_data:
            POSOrderLine.objects.create(order=order, **line_data)
        return order


class POSSessionSerializer(serializers.ModelSerializer):
    terminal_type = serializers.SerializerMethodField()
    terminal_name = serializers.SerializerMethodField()

    class Meta:
        model = POSSession
        fields = '__all__'

    def get_terminal_type(self, obj):
        if obj.terminal:
            return obj.terminal.terminal_type
        return 'DIRECT'

    def get_terminal_name(self, obj):
        if obj.terminal:
            return obj.terminal.name
        return ''


class POSCashTransactionSerializer(serializers.ModelSerializer):
    class Meta:
        model = POSCashTransaction
        fields = '__all__'


class POSOrderFallbackSerializer(serializers.ModelSerializer):
    """
    Serializer احتياطي يستخدم فقط الحقول الأصلية القديمة.
    يُستخدم عند فشل POSOrderSerializer بسبب migration لم تُطبَّق بعد.
    """
    lines = POSOrderLineSerializer(many=True)

    class Meta:
        model = POSOrder
        fields = [
            'id', 'opco', 'session', 'order_ref', 'order_type',
            'table_number', 'guest_count', 'total_amount',
            'payment_method', 'status', 'created_at', 'lines',
        ]
        read_only_fields = ['order_ref']


class RestaurantFloorSerializer(serializers.ModelSerializer):
    class Meta:
        model = RestaurantFloor
        fields = ['id', 'opco', 'name', 'number', 'is_active']


class RestaurantTableSerializer(serializers.ModelSerializer):
    floor_name = serializers.CharField(source='floor.name', read_only=True)
    active_order_ref = serializers.CharField(source='active_order.order_ref', read_only=True)

    def validate_seats_limit(self, value):
        # ERP-137: Reject negative or zero table seat capacity
        if value is None or int(value) <= 0:
            raise serializers.ValidationError('Table seat capacity must be greater than zero.')
        return value

    def validate(self, attrs):
        seats = attrs.get('seats_limit', getattr(self.instance, 'seats_limit', 4))
        guests = attrs.get('current_guests', getattr(self.instance, 'current_guests', 0))
        if guests is not None and int(guests) < 0:
            raise serializers.ValidationError({'current_guests': 'Guest count cannot be negative.'})
        if seats and guests and int(guests) > int(seats):
            raise serializers.ValidationError({'current_guests': f'Guest count ({guests}) exceeds table capacity ({seats}).'})
        return attrs

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # ERP-137: Empty/available table must always report 0 current_guests
        if instance.status == 'available' and not instance.active_order_id:
            data['current_guests'] = 0
        return data
    active_order_total = serializers.DecimalField(source='active_order.total_amount', max_digits=12, decimal_places=2, read_only=True)
    active_order_detail = serializers.SerializerMethodField()

    def get_active_order_detail(self, obj):
        """يجيب تفاصيل الأوردر النشط بأمان حتى لو في columns جديدة مش في الـ DB"""
        if not obj.active_order:
            return None
        try:
            return POSOrderSerializer(obj.active_order, context=self.context).data
        except Exception:
            try:
                return POSOrderFallbackSerializer(obj.active_order, context=self.context).data
            except Exception:
                return {'id': obj.active_order.id, 'order_ref': obj.active_order.order_ref,
                        'total_amount': float(obj.active_order.total_amount), 'status': obj.active_order.status}

    class Meta:
        model = RestaurantTable
        fields = [
            'id', 'opco', 'floor', 'floor_name', 'number', 'seats_limit',
            'current_guests', 'status', 'shape', 'position_x', 'position_y',
            'active_order', 'active_order_ref', 'active_order_total', 'active_order_detail'
        ]


class PromoCodeSerializer(serializers.ModelSerializer):
    class Meta:
        model = PromoCode
        fields = '__all__'
