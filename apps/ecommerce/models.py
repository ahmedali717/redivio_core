import secrets
import decimal
from django.db import models
from django.conf import settings


def generate_webhook_token():
    return secrets.token_urlsafe(24)


class SalesChannel(models.Model):
    PLATFORM_CHOICES = [
        ('SHOPIFY', 'Shopify'),
        ('AMAZON', 'Amazon (SP-API)'),
        ('NOON', 'Noon Partners'),
        ('WOOCOMMERCE', 'WooCommerce'),
        ('SALLA', 'Salla'),
        ('ZID', 'Zid'),
        ('JUMIA', 'Jumia'),
        ('REDIVIO_STORE', 'Redivio Built-in Store'),
    ]
    STATUS_CHOICES = [
        ('CONNECTED', 'Connected'),
        ('DISCONNECTED', 'Disconnected'),
        ('ERROR', 'Error'),
    ]

    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE, related_name='ecommerce_channels')
    platform = models.CharField(max_length=30, choices=PLATFORM_CHOICES)
    name = models.CharField(max_length=150)
    store_url = models.URLField(blank=True, null=True)
    marketplace_id = models.CharField(max_length=100, blank=True, null=True)

    # API credentials stored cleanly in JSON (keys masked in serializer output)
    credentials = models.JSONField(default=dict, blank=True)
    webhook_token = models.CharField(max_length=64, default=generate_webhook_token, unique=True)

    # ERP Integration Settings
    default_plant = models.ForeignKey('wms.Plant', on_delete=models.SET_NULL, null=True, blank=True)
    default_bin = models.ForeignKey('wms.StorageBin', on_delete=models.SET_NULL, null=True, blank=True)
    default_customer = models.ForeignKey('sales.Customer', on_delete=models.SET_NULL, null=True, blank=True)
    currency = models.CharField(max_length=10, default='EGP')
    commission_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)

    auto_sync_inventory = models.BooleanField(default=True)
    auto_create_so = models.BooleanField(default=True)
    auto_create_invoice = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    connection_status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='DISCONNECTED')
    last_sync_at = models.DateTimeField(null=True, blank=True)
    last_error = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.name} ({self.get_platform_display()})"


class ChannelProductMapping(models.Model):
    channel = models.ForeignKey(SalesChannel, on_delete=models.CASCADE, related_name='product_mappings')
    material = models.ForeignKey('item_master.Material', on_delete=models.CASCADE, related_name='channel_mappings')
    external_product_id = models.CharField(max_length=120, blank=True, null=True)
    external_variant_id = models.CharField(max_length=120, blank=True, null=True)
    external_sku = models.CharField(max_length=120, blank=True, null=True)
    channel_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    sync_stock = models.BooleanField(default=True)
    stock_buffer = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    last_synced_qty = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    last_synced_at = models.DateTimeField(null=True, blank=True)
    is_listed = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('channel', 'material')
        ordering = ['-created_at']

    @property
    def pushable_stock(self):
        on_hand = decimal.Decimal(str(getattr(self.material, 'total_on_hand', 0) or 0))
        return max(decimal.Decimal('0.00'), on_hand - (self.stock_buffer or decimal.Decimal('0.00')))

    def __str__(self):
        return f"{self.channel.name} :: {self.material.sku} -> {self.external_sku or self.external_product_id or 'Unmapped'}"


class EcommerceOrder(models.Model):
    PAYMENT_METHOD_CHOICES = [
        ('COD', 'Cash on Delivery'),
        ('PREPAID', 'Prepaid / Online'),
        ('WALLET', 'Platform Wallet'),
    ]
    STATUS_CHOICES = [
        ('PENDING', 'Pending'),
        ('CONFIRMED', 'Confirmed'),
        ('PROCESSING', 'Processing'),
        ('SHIPPED', 'Shipped'),
        ('DELIVERED', 'Delivered'),
        ('CANCELLED', 'Cancelled'),
        ('RETURNED', 'Returned'),
    ]

    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE, related_name='ecommerce_orders')
    channel = models.ForeignKey(SalesChannel, on_delete=models.CASCADE, related_name='orders')
    external_order_id = models.CharField(max_length=120)
    external_order_number = models.CharField(max_length=120, blank=True, null=True)
    order_date = models.DateTimeField(auto_now_add=True)

    customer_name = models.CharField(max_length=200)
    customer_email = models.EmailField(blank=True, null=True)
    customer_phone = models.CharField(max_length=50, blank=True, null=True)
    shipping_address = models.TextField(blank=True, null=True)
    shipping_city = models.CharField(max_length=100, blank=True, null=True)
    tracking_number = models.CharField(max_length=120, blank=True, null=True)
    courier_name = models.CharField(max_length=100, blank=True, null=True)

    payment_method = models.CharField(max_length=20, choices=PAYMENT_METHOD_CHOICES, default='PREPAID')
    is_paid = models.BooleanField(default=False)
    currency = models.CharField(max_length=10, default='EGP')

    subtotal = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    discount_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    shipping_fee = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    platform_commission = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=14, decimal_places=2, default=0)
    grand_total = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    fulfillment_status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')

    # ERP Cross-Links
    linked_sales_order = models.ForeignKey('sales.SalesOrder', on_delete=models.SET_NULL, null=True, blank=True, related_name='ecommerce_orders')
    linked_invoice = models.ForeignKey('sales.SalesInvoice', on_delete=models.SET_NULL, null=True, blank=True, related_name='ecommerce_orders')

    raw_payload = models.JSONField(default=dict, blank=True)
    notes = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('channel', 'external_order_id')
        ordering = ['-created_at']

    @property
    def net_settlement(self):
        gt = decimal.Decimal(str(self.grand_total or 0))
        comm = decimal.Decimal(str(self.platform_commission or 0))
        return max(decimal.Decimal('0.00'), gt - comm)

    def __str__(self):
        return f"{self.channel.platform} #{self.external_order_number or self.external_order_id}"


class EcommerceOrderLine(models.Model):
    order = models.ForeignKey(EcommerceOrder, on_delete=models.CASCADE, related_name='lines')
    material = models.ForeignKey('item_master.Material', on_delete=models.SET_NULL, null=True, blank=True)
    external_sku = models.CharField(max_length=120, blank=True, null=True)
    product_name = models.CharField(max_length=255)
    quantity = models.DecimalField(max_digits=10, decimal_places=2, default=1)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=14.00)
    line_total = models.DecimalField(max_digits=14, decimal_places=2, default=0)

    def save(self, *args, **kwargs):
        self.line_total = (decimal.Decimal(str(self.quantity or 0)) * decimal.Decimal(str(self.unit_price or 0))).quantize(decimal.Decimal('0.01'))
        super().save(*args, **kwargs)


class SyncLog(models.Model):
    DIRECTION_CHOICES = [
        ('PULL_ORDERS', 'Pull Orders'),
        ('PUSH_STOCK', 'Push Inventory'),
        ('PUSH_PRODUCTS', 'Push Products'),
        ('WEBHOOK', 'Webhook Event'),
        ('TEST', 'Connection Test'),
    ]
    STATUS_CHOICES = [
        ('SUCCESS', 'Success'),
        ('PARTIAL', 'Partial'),
        ('FAILED', 'Failed'),
    ]

    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE, related_name='ecommerce_sync_logs')
    channel = models.ForeignKey(SalesChannel, on_delete=models.CASCADE, related_name='sync_logs')
    direction = models.CharField(max_length=25, choices=DIRECTION_CHOICES)
    status = models.CharField(max_length=15, choices=STATUS_CHOICES, default='SUCCESS')
    items_processed = models.PositiveIntegerField(default=0)
    message = models.TextField(blank=True, null=True)
    triggered_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.channel.name} - {self.direction} ({self.status})"
