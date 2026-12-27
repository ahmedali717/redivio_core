from rest_framework import serializers
from .models import Plant, StorageLocation, StorageBin, StockQuant, StockMove, WarehouseTransfer, WarehouseTransferLine, StockScrap


# --- السيريالايزرز الأساسية ---

class PlantSerializer(serializers.ModelSerializer):
    class Meta:
        model = Plant
        fields = '__all__'
        # Disable implicit DRF validators so our custom validate method runs
        validators = []

    def validate(self, attrs):
        code = attrs.get('code', getattr(self.instance, 'code', None))
        name = attrs.get('name', getattr(self.instance, 'name', None))
        opco = attrs.get('opco', getattr(self.instance, 'opco', None))

        request = self.context.get('request')
        is_arabic = request and request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
        
        # Check unique constraint for code per opco
        if code and opco:
            qs = Plant.objects.filter(opco=opco, code=code)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            existing = qs.first()
            if existing:
                msg = f"الكود مكرر ومستخدم بالفعل مع المنشأة: ({existing.name})" if is_arabic else f"Code is already used by plant: {existing.name}"
                raise serializers.ValidationError({"code": msg})

        # Check unique constraint for name per opco
        if name and opco:
            qs = Plant.objects.filter(opco=opco, name=name)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            existing = qs.first()
            if existing:
                msg = f"الاسم مكرر، توجد منشأة بنفس الاسم تم إنشاؤها مسبقاً بكود: ({existing.code})" if is_arabic else f"Name is already used by plant with code: {existing.code}"
                raise serializers.ValidationError({"name": msg})

        return attrs

class StorageLocationSerializer(serializers.ModelSerializer):
    class Meta:
        model = StorageLocation
        fields = '__all__'
        validators = []

    def validate(self, attrs):
        code = attrs.get('code', getattr(self.instance, 'code', None))
        name = attrs.get('name', getattr(self.instance, 'name', None))
        plant = attrs.get('plant', getattr(self.instance, 'plant', None))

        request = self.context.get('request')
        is_arabic = request and request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
        
        if code and plant:
            qs = StorageLocation.objects.filter(plant=plant, code=code)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            existing = qs.first()
            if existing:
                msg = f"الكود مكرر ومستخدم بالفعل مع موقع: ({existing.name})" if is_arabic else f"Code is already used by location: {existing.name}"
                raise serializers.ValidationError({"code": msg})

        if name and plant:
            qs = StorageLocation.objects.filter(plant=plant, name=name)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            existing = qs.first()
            if existing:
                msg = f"الاسم مكرر، يوجد موقع بنفس الاسم مسبقاً بكود: ({existing.code})" if is_arabic else f"Name is already used by location with code: {existing.code}"
                raise serializers.ValidationError({"name": msg})

        return attrs

class StorageBinSerializer(serializers.ModelSerializer):
    plant = serializers.PrimaryKeyRelatedField(queryset=Plant.objects.all(), required=False, allow_null=True)
    code = serializers.CharField(required=False)
    plant_name = serializers.SerializerMethodField()
    location_name = serializers.SerializerMethodField()
    plant_id = serializers.SerializerMethodField()

    class Meta:
        model = StorageBin
        fields = '__all__'
        validators = []

    def validate(self, attrs):
        code = attrs.get('code', getattr(self.instance, 'code', None))
        plant = attrs.get('plant', getattr(self.instance, 'plant', None))

        request = self.context.get('request')
        is_arabic = request and request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
        
        if code and plant:
            qs = StorageBin.objects.filter(plant=plant, code=code)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                msg = f"الكود مكرر داخل هذه المنشأة." if is_arabic else "Code is already used in this plant."
                raise serializers.ValidationError({"code": msg})

        return attrs

    def get_plant_name(self, obj):
        try:
            return obj.plant.name
        except AttributeError:
            return "-"

    def get_location_name(self, obj):
        return "-"

    def get_plant_id(self, obj):
        try:
            return obj.plant.id
        except AttributeError:
            return None

# --- سيريالايزر المخزون الحالي ---

class StockQuantSerializer(serializers.ModelSerializer):
    material_name = serializers.CharField(source='material.name', read_only=True)
    material_sku = serializers.CharField(source='material.sku', read_only=True)
    bin_code = serializers.CharField(source='storage_bin.code', read_only=True)
    plant_name = serializers.CharField(source='plant.name', read_only=True)
    plant_id = serializers.IntegerField(source='plant.id', read_only=True)
    location_name = serializers.SerializerMethodField()

    class Meta:
        model = StockQuant
        fields = '__all__'

    def get_location_name(self, obj):
        return "-"

# --- معالجة حركات المخزون المتعددة ---

class StockMoveItemSerializer(serializers.ModelSerializer):
    """سيريالايزر للعناصر الفردية"""
    material_id = serializers.IntegerField() 

    class Meta:
        model = StockMove
        fields = ['material_id', 'quantity', 'unit_cost', 'sales_price']

class StockMoveSerializer(serializers.ModelSerializer):
    items = StockMoveItemSerializer(many=True, write_only=True, required=False)
    
    material_name = serializers.CharField(source='material.name', read_only=True)
    source_loc = serializers.SerializerMethodField()
    dest_loc = serializers.SerializerMethodField()
    
    # إذا كان receipt_type غير موجود في الموديل، نعرفه هنا كـ Field إضافي
    # لمنع خطأ ImproperlyConfigured
    receipt_type = serializers.CharField(required=False, allow_blank=True, write_only=True)
    receipt_id = serializers.SerializerMethodField()
    customer_name = serializers.CharField(source='customer.name', read_only=True)
    pos_terminal_id = serializers.SerializerMethodField()
    pos_terminal_name = serializers.SerializerMethodField()

    class Meta:
        model = StockMove
        fields = [
            'id', 'created_at', 'items', 'move_type', 'receipt_type', 'opco', 'reference', 
            'vendor_name', 'customer_name', 'payment_term', 'payment_method', 'dest_bin', 'source_bin',
            'material_name', 'source_loc', 'dest_loc', 'material', 'quantity', 'receipt_id',
            'unit_cost', 'sales_price', 'vendor', 'customer', 'pos_terminal_id', 'pos_terminal_name'
        ]
        extra_kwargs = {
            'material': {'required': False, 'allow_null': True},
            'quantity': {'required': False},
            'dest_bin': {'required': False, 'allow_null': True},
            'source_bin': {'required': False, 'allow_null': True},
            'opco': {'required': False, 'allow_null': True},
        }

    def _get_terminal(self, obj):
        if not hasattr(obj, '_resolved_terminal'):
            obj._resolved_terminal = None
            if obj.reference and obj.reference.startswith("POS Order "):
                ref = obj.reference.replace("POS Order ", "")
                if " (BOM)" in ref:
                    ref = ref.replace(" (BOM)", "")
                ref = ref.strip()
                from apps.restaurant_pos.models import POSOrder
                order = POSOrder.objects.filter(order_ref=ref).select_related('session__terminal').first()
                if order and order.session and order.session.terminal:
                    obj._resolved_terminal = order.session.terminal
        return obj._resolved_terminal

    def get_pos_terminal_id(self, obj):
        t = self._get_terminal(obj)
        return t.id if t else None

    def get_pos_terminal_name(self, obj):
        t = self._get_terminal(obj)
        return t.name if t else None

    def get_source_loc(self, obj):
        return obj.source_bin.code if obj.source_bin else "External"

    def get_dest_loc(self, obj):
        return obj.dest_bin.code if obj.dest_bin else "External"

    def get_receipt_id(self, obj):
        if obj.reference and obj.reference.startswith("GRN: "):
            receipt_no = obj.reference.split("GRN: ")[1].strip()
            from django.apps import apps
            try:
                StockReceipt = apps.get_model('procurement', 'StockReceipt')
                receipt = StockReceipt.objects.filter(receipt_number=receipt_no).first()
                if receipt:
                    return receipt.id
            except LookupError:
                pass
        return None

    def validate(self, attrs):
        from decimal import Decimal
        items = attrs.get('items')
        move_type = attrs.get('move_type') or 'IN'
        source_bin = attrs.get('source_bin')
        if items is not None:
            if not items:
                raise serializers.ValidationError({'items': 'At least one item is required.'})
            for item in items:
                qty = Decimal(str(item.get('quantity') or 0))
                if qty <= 0:
                    raise serializers.ValidationError({'items': 'Quantity must be greater than zero.'})
                if move_type in ('OUT', 'INTERNAL') and source_bin:
                    sq = StockQuant.objects.filter(material_id=item['material_id'], storage_bin=source_bin).first()
                    avail = Decimal(str(sq.quantity)) if sq else Decimal('0')
                    if qty > avail:
                        raise serializers.ValidationError({'items': f'Insufficient stock in bin {source_bin.code}: available {avail}, requested {qty}.'})
        else:
            qty = Decimal(str(attrs.get('quantity') or 0))
            if qty <= 0:
                raise serializers.ValidationError({'quantity': 'Quantity must be greater than zero.'})
        return attrs

    def create(self, validated_data):
        """تصحيح: يجب أن تكون الدالة داخل الكلاس وبإزاحة صحيحة (ERP-115)"""
        items_data = validated_data.pop('items', None)
        receipt_type = validated_data.pop('receipt_type', None)

        opco = validated_data.pop('opco', None)
        opco_id = validated_data.pop('opco_id', None)
        if not opco:
            if not opco_id:
                req = self.context.get('request')
                if req:
                    opco_id = req.data.get('opco') or req.query_params.get('opco') or req.session.get('active_opco_id')
            if opco_id:
                from apps.core.models import OpCo
                opco = OpCo.objects.filter(id=int(opco_id)).first()

        common_info = {
            'move_type': validated_data.get('move_type') or 'IN',
            'reference': validated_data.get('reference') or 'MANUAL',
            'vendor_name': validated_data.get('vendor_name') or '',
            'payment_term': validated_data.get('payment_term') or 'CASH',
            'payment_method': validated_data.get('payment_method') or 'CASH',
            'receipt_type': receipt_type,
            'opco': opco,
            'dest_bin': validated_data.get('dest_bin'),
            'source_bin': validated_data.get('source_bin'),
        }

        if not items_data:
            return StockMove.objects.create(
                material=validated_data.get('material'),
                quantity=validated_data.get('quantity'),
                unit_cost=validated_data.get('unit_cost') or 0,
                sales_price=validated_data.get('sales_price') or 0,
                **common_info
            )

        last_move = None
        for item in items_data:
            last_move = StockMove.objects.create(
                material_id=item['material_id'],
                quantity=item['quantity'],
                unit_cost=item.get('unit_cost') or 0,
                sales_price=item.get('sales_price') or 0,
                **common_info
            )

        return last_move


# --- السيريالايزرز الجديدة: التحويلات المخزنية والهالك ---

class WarehouseTransferLineSerializer(serializers.ModelSerializer):
    material_name = serializers.CharField(source='material.name', read_only=True)
    material_sku = serializers.CharField(source='material.sku', read_only=True)

    class Meta:
        model = WarehouseTransferLine
        fields = ['id', 'material', 'material_name', 'material_sku', 'quantity']


class WarehouseTransferSerializer(serializers.ModelSerializer):
    lines = WarehouseTransferLineSerializer(many=True)
    source_bin_code = serializers.CharField(source='source_bin.code', read_only=True)
    dest_bin_code = serializers.CharField(source='dest_bin.code', read_only=True)

    class Meta:
        model = WarehouseTransfer
        fields = ['id', 'opco', 'transfer_number', 'source_bin', 'source_bin_code', 'dest_bin', 'dest_bin_code', 'date', 'status', 'notes', 'lines']
        read_only_fields = ['id', 'transfer_number', 'date']

    def validate(self, attrs):
        """ERP-144: Reject negative/zero transfer quantities, same source/dest bin, or insufficient stock."""
        from decimal import Decimal
        source_bin = attrs.get('source_bin') or getattr(self.instance, 'source_bin', None)
        dest_bin = attrs.get('dest_bin') or getattr(self.instance, 'dest_bin', None)
        if source_bin and dest_bin and source_bin.id == dest_bin.id:
            raise serializers.ValidationError({'dest_bin': 'Destination bin cannot be the same as source bin.'})
        lines = attrs.get('lines')
        if self.instance is None and (not lines or len(lines) == 0):
            raise serializers.ValidationError({'lines': 'Transfer order must contain at least one line.'})
        if lines is not None:
            for idx, ln in enumerate(lines):
                qty = Decimal(str(ln.get('quantity') or 0))
                if qty <= 0:
                    raise serializers.ValidationError({'lines': f'Line #{idx+1}: Transfer quantity must be greater than zero.'})
                mat = ln.get('material')
                if source_bin and mat:
                    sq = StockQuant.objects.filter(material=mat, storage_bin=source_bin).first()
                    avail = Decimal(str(sq.quantity)) if sq else Decimal('0')
                    if qty > avail:
                        raise serializers.ValidationError({
                            'lines': f"Line #{idx+1}: Insufficient stock for '{mat.name}' in bin {source_bin.code} (available {avail}, requested {qty})."
                        })
        return attrs

    def create(self, validated_data):
        lines_data = validated_data.pop('lines', [])
        transfer = WarehouseTransfer.objects.create(**validated_data)
        for line in lines_data:
            WarehouseTransferLine.objects.create(transfer=transfer, **line)
        return transfer


class StockScrapSerializer(serializers.ModelSerializer):
    material_name = serializers.CharField(source='material.name', read_only=True)
    storage_bin_code = serializers.CharField(source='storage_bin.code', read_only=True)

    class Meta:
        model = StockScrap
        fields = ['id', 'opco', 'scrap_number', 'storage_bin', 'storage_bin_code', 'material', 'material_name', 'quantity', 'unit_cost', 'total_cost', 'reason', 'notes', 'date']
        read_only_fields = ['id', 'scrap_number', 'total_cost', 'date']

    def validate(self, attrs):
        from decimal import Decimal
        qty = Decimal(str(attrs.get('quantity') or 0))
        if qty <= 0:
            raise serializers.ValidationError({'quantity': 'Scrap quantity must be greater than zero.'})
        mat = attrs.get('material')
        sb = attrs.get('storage_bin')
        if mat and sb:
            sq = StockQuant.objects.filter(material=mat, storage_bin=sb).first()
            avail = Decimal(str(sq.quantity)) if sq else Decimal('0')
            if qty > avail:
                raise serializers.ValidationError({'quantity': f'Cannot scrap {qty}: only {avail} available in bin {sb.code}.'})
        return attrs
