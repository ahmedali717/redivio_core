from rest_framework import serializers
from .models import SalesChannel, ChannelProductMapping, EcommerceOrder, EcommerceOrderLine, SyncLog


class SalesChannelSerializer(serializers.ModelSerializer):
    platform_display = serializers.CharField(source='get_platform_display', read_only=True)
    orders_count = serializers.SerializerMethodField()
    mappings_count = serializers.SerializerMethodField()
    webhook_url = serializers.SerializerMethodField()
    has_credentials = serializers.SerializerMethodField()

    class Meta:
        model = SalesChannel
        fields = [
            'id', 'opco', 'platform', 'platform_display', 'name', 'store_url', 'marketplace_id',
            'credentials', 'has_credentials', 'webhook_token', 'webhook_url',
            'default_plant', 'default_bin', 'default_customer', 'currency', 'commission_rate',
            'auto_sync_inventory', 'auto_create_so', 'auto_create_invoice', 'is_active',
            'connection_status', 'last_sync_at', 'last_error',
            'orders_count', 'mappings_count', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'webhook_token', 'connection_status', 'last_sync_at', 'last_error', 'created_at', 'updated_at']
        extra_kwargs = {
            'opco': {'required': False},
            'credentials': {'write_only': True, 'required': False},
        }

    def validate_commission_rate(self, value):
        if value is not None and (float(value) < 0 or float(value) > 100):
            raise serializers.ValidationError("Commission rate must be between 0% and 100%.")
        return value

    def get_orders_count(self, obj):
        return obj.orders.count()

    def get_mappings_count(self, obj):
        return obj.product_mappings.count()

    def get_has_credentials(self, obj):
        return bool(obj.credentials and any(str(v).strip() for v in obj.credentials.values()))

    def get_webhook_url(self, obj):
        request = self.context.get('request')
        path = f"/api/ecommerce/webhooks/{obj.platform.lower()}/{obj.webhook_token}/"
        return request.build_absolute_uri(path) if request else path


class ChannelProductMappingSerializer(serializers.ModelSerializer):
    channel_name = serializers.CharField(source='channel.name', read_only=True)
    channel_platform = serializers.CharField(source='channel.platform', read_only=True)
    material_name = serializers.CharField(source='material.name', read_only=True)
    material_sku = serializers.CharField(source='material.sku', read_only=True)
    on_hand = serializers.SerializerMethodField()
    pushable_stock = serializers.SerializerMethodField()

    class Meta:
        model = ChannelProductMapping
        fields = [
            'id', 'channel', 'channel_name', 'channel_platform',
            'material', 'material_name', 'material_sku',
            'external_product_id', 'external_variant_id', 'external_sku',
            'channel_price', 'sync_stock', 'stock_buffer',
            'on_hand', 'pushable_stock', 'last_synced_qty', 'last_synced_at',
            'is_listed', 'created_at',
        ]
        read_only_fields = ['id', 'last_synced_qty', 'last_synced_at', 'created_at']

    def validate_stock_buffer(self, value):
        if value is not None and int(value) < 0:
            raise serializers.ValidationError("Stock buffer cannot be negative.")
        return value

    def validate_channel_price(self, value):
        if value is not None and float(value) < 0:
            raise serializers.ValidationError("Channel price cannot be negative.")
        return value

    def get_on_hand(self, obj):
        return float(getattr(obj.material, 'total_on_hand', 0) or 0)

    def get_pushable_stock(self, obj):
        return float(obj.pushable_stock)


class EcommerceOrderLineSerializer(serializers.ModelSerializer):
    material_name = serializers.CharField(source='material.name', read_only=True)
    material_sku = serializers.CharField(source='material.sku', read_only=True)

    class Meta:
        model = EcommerceOrderLine
        fields = [
            'id', 'material', 'material_name', 'material_sku',
            'external_sku', 'product_name', 'quantity', 'unit_price', 'tax_rate', 'line_total',
        ]


class EcommerceOrderSerializer(serializers.ModelSerializer):
    channel_name = serializers.CharField(source='channel.name', read_only=True)
    channel_platform = serializers.CharField(source='channel.platform', read_only=True)
    linked_so_number = serializers.CharField(source='linked_sales_order.so_number', read_only=True)
    linked_invoice_number = serializers.CharField(source='linked_invoice.invoice_number', read_only=True)
    net_settlement = serializers.SerializerMethodField()
    lines = EcommerceOrderLineSerializer(many=True, read_only=True)

    class Meta:
        model = EcommerceOrder
        fields = [
            'id', 'opco', 'channel', 'channel_name', 'channel_platform',
            'external_order_id', 'external_order_number', 'order_date',
            'customer_name', 'customer_email', 'customer_phone',
            'shipping_address', 'shipping_city', 'tracking_number', 'courier_name',
            'payment_method', 'is_paid', 'currency',
            'subtotal', 'discount_amount', 'shipping_fee', 'platform_commission',
            'tax_amount', 'grand_total', 'net_settlement',
            'fulfillment_status', 'linked_sales_order', 'linked_so_number',
            'linked_invoice', 'linked_invoice_number', 'notes', 'lines',
            'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'created_at', 'updated_at']
        extra_kwargs = {'opco': {'required': False}}

    def get_net_settlement(self, obj):
        return float(obj.net_settlement)

    def validate(self, attrs):
        for field in ('subtotal', 'discount_amount', 'shipping_fee', 'platform_commission', 'tax_amount', 'grand_total'):
            val = attrs.get(field)
            if val is not None and float(val) < 0:
                raise serializers.ValidationError({field: f"{field.replace('_', ' ').title()} cannot be negative."})
        subtotal = float(attrs.get('subtotal') or 0)
        discount = float(attrs.get('discount_amount') or 0)
        tax = float(attrs.get('tax_amount') or 0)
        shipping = float(attrs.get('shipping_fee') or 0)
        grand_total = attrs.get('grand_total')
        if grand_total is not None and subtotal > 0:
            expected = round(subtotal - discount + tax + shipping, 2)
            if abs(float(grand_total) - expected) > 0.05:
                raise serializers.ValidationError({
                    'grand_total': f"Grand total ({float(grand_total):.2f}) does not match subtotal - discount + tax + shipping ({expected:.2f})."
                })
        return attrs

    def create(self, validated_data):
        lines_data = self.initial_data.get('lines') or []
        channel = validated_data.get('channel')
        grand_total = float(validated_data.get('grand_total') or 0)
        if channel and float(validated_data.get('platform_commission') or 0) == 0 and float(channel.commission_rate or 0) > 0 and grand_total > 0:
            validated_data['platform_commission'] = round(grand_total * float(channel.commission_rate) / 100.0, 2)
        order = super().create(validated_data)
        for line in lines_data:
            if not isinstance(line, dict):
                continue
            EcommerceOrderLine.objects.create(
                order=order,
                material_id=line.get('material') or None,
                external_sku=line.get('external_sku', ''),
                product_name=line.get('product_name', 'Item'),
                quantity=line.get('quantity', 1),
                unit_price=line.get('unit_price', 0),
                tax_rate=line.get('tax_rate', 0),
                line_total=line.get('line_total', 0),
            )
        return order


class SyncLogSerializer(serializers.ModelSerializer):
    channel_name = serializers.CharField(source='channel.name', read_only=True)
    channel_platform = serializers.CharField(source='channel.platform', read_only=True)
    direction_display = serializers.CharField(source='get_direction_display', read_only=True)

    class Meta:
        model = SyncLog
        fields = ['id', 'channel', 'channel_name', 'channel_platform', 'direction', 'direction_display', 'status', 'items_processed', 'message', 'created_at']
