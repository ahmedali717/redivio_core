# Generated for apps.ecommerce
from django.conf import settings
from django.db import migrations, models
import django.db.models.deletion
import apps.ecommerce.models


class Migration(migrations.Migration):

    initial = True

    dependencies = [
        ('core', '0001_initial'),
        ('item_master', '0001_initial'),
        ('wms', '0001_initial'),
        ('sales', '0001_initial'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='SalesChannel',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('platform', models.CharField(choices=[('SHOPIFY', 'Shopify'), ('AMAZON', 'Amazon (SP-API)'), ('NOON', 'Noon Partners'), ('WOOCOMMERCE', 'WooCommerce'), ('SALLA', 'Salla'), ('ZID', 'Zid'), ('JUMIA', 'Jumia'), ('REDIVIO_STORE', 'Redivio Built-in Store')], max_length=30)),
                ('name', models.CharField(max_length=150)),
                ('store_url', models.URLField(blank=True, null=True)),
                ('marketplace_id', models.CharField(blank=True, max_length=100, null=True)),
                ('credentials', models.JSONField(blank=True, default=dict)),
                ('webhook_token', models.CharField(default=apps.ecommerce.models.generate_webhook_token, max_length=64, unique=True)),
                ('currency', models.CharField(default='EGP', max_length=10)),
                ('commission_rate', models.DecimalField(decimal_places=2, default=0, max_digits=5)),
                ('auto_sync_inventory', models.BooleanField(default=True)),
                ('auto_create_so', models.BooleanField(default=True)),
                ('auto_create_invoice', models.BooleanField(default=False)),
                ('is_active', models.BooleanField(default=True)),
                ('connection_status', models.CharField(choices=[('CONNECTED', 'Connected'), ('DISCONNECTED', 'Disconnected'), ('ERROR', 'Error')], default='DISCONNECTED', max_length=20)),
                ('last_sync_at', models.DateTimeField(blank=True, null=True)),
                ('last_error', models.TextField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('default_bin', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to='wms.storagebin')),
                ('default_customer', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to='sales.customer')),
                ('default_plant', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to='wms.plant')),
                ('opco', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='ecommerce_channels', to='core.opco')),
            ],
            options={'ordering': ['-created_at']},
        ),
        migrations.CreateModel(
            name='EcommerceOrder',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('external_order_id', models.CharField(max_length=120)),
                ('external_order_number', models.CharField(blank=True, max_length=120, null=True)),
                ('order_date', models.DateTimeField(auto_now_add=True)),
                ('customer_name', models.CharField(max_length=200)),
                ('customer_email', models.EmailField(blank=True, max_length=254, null=True)),
                ('customer_phone', models.CharField(blank=True, max_length=50, null=True)),
                ('shipping_address', models.TextField(blank=True, null=True)),
                ('shipping_city', models.CharField(blank=True, max_length=100, null=True)),
                ('tracking_number', models.CharField(blank=True, max_length=120, null=True)),
                ('courier_name', models.CharField(blank=True, max_length=100, null=True)),
                ('payment_method', models.CharField(choices=[('COD', 'Cash on Delivery'), ('PREPAID', 'Prepaid / Online'), ('WALLET', 'Platform Wallet')], default='PREPAID', max_length=20)),
                ('is_paid', models.BooleanField(default=False)),
                ('currency', models.CharField(default='EGP', max_length=10)),
                ('subtotal', models.DecimalField(decimal_places=2, default=0, max_digits=14)),
                ('discount_amount', models.DecimalField(decimal_places=2, default=0, max_digits=14)),
                ('shipping_fee', models.DecimalField(decimal_places=2, default=0, max_digits=14)),
                ('platform_commission', models.DecimalField(decimal_places=2, default=0, max_digits=14)),
                ('tax_amount', models.DecimalField(decimal_places=2, default=0, max_digits=14)),
                ('grand_total', models.DecimalField(decimal_places=2, default=0, max_digits=14)),
                ('fulfillment_status', models.CharField(choices=[('PENDING', 'Pending'), ('CONFIRMED', 'Confirmed'), ('PROCESSING', 'Processing'), ('SHIPPED', 'Shipped'), ('DELIVERED', 'Delivered'), ('CANCELLED', 'Cancelled'), ('RETURNED', 'Returned')], default='PENDING', max_length=20)),
                ('raw_payload', models.JSONField(blank=True, default=dict)),
                ('notes', models.TextField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('updated_at', models.DateTimeField(auto_now=True)),
                ('channel', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='orders', to='ecommerce.saleschannel')),
                ('linked_invoice', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='ecommerce_orders', to='sales.salesinvoice')),
                ('linked_sales_order', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='ecommerce_orders', to='sales.salesorder')),
                ('opco', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='ecommerce_orders', to='core.opco')),
            ],
            options={'ordering': ['-created_at'], 'unique_together': {('channel', 'external_order_id')}},
        ),
        migrations.CreateModel(
            name='EcommerceOrderLine',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('external_sku', models.CharField(blank=True, max_length=120, null=True)),
                ('product_name', models.CharField(max_length=255)),
                ('quantity', models.DecimalField(decimal_places=2, default=1, max_digits=10)),
                ('unit_price', models.DecimalField(decimal_places=2, default=0, max_digits=12)),
                ('tax_rate', models.DecimalField(decimal_places=2, default=14.0, max_digits=5)),
                ('line_total', models.DecimalField(decimal_places=2, default=0, max_digits=14)),
                ('material', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to='item_master.material')),
                ('order', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='lines', to='ecommerce.ecommerceorder')),
            ],
        ),
        migrations.CreateModel(
            name='ChannelProductMapping',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('external_product_id', models.CharField(blank=True, max_length=120, null=True)),
                ('external_variant_id', models.CharField(blank=True, max_length=120, null=True)),
                ('external_sku', models.CharField(blank=True, max_length=120, null=True)),
                ('channel_price', models.DecimalField(decimal_places=2, default=0, max_digits=12)),
                ('sync_stock', models.BooleanField(default=True)),
                ('stock_buffer', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('last_synced_qty', models.DecimalField(decimal_places=2, default=0, max_digits=10)),
                ('last_synced_at', models.DateTimeField(blank=True, null=True)),
                ('is_listed', models.BooleanField(default=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('channel', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='product_mappings', to='ecommerce.saleschannel')),
                ('material', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='channel_mappings', to='item_master.material')),
            ],
            options={'ordering': ['-created_at'], 'unique_together': {('channel', 'material')}},
        ),
        migrations.CreateModel(
            name='SyncLog',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('direction', models.CharField(choices=[('PULL_ORDERS', 'Pull Orders'), ('PUSH_STOCK', 'Push Inventory'), ('PUSH_PRODUCTS', 'Push Products'), ('WEBHOOK', 'Webhook Event'), ('TEST', 'Connection Test')], max_length=25)),
                ('status', models.CharField(choices=[('SUCCESS', 'Success'), ('PARTIAL', 'Partial'), ('FAILED', 'Failed')], default='SUCCESS', max_length=15)),
                ('items_processed', models.PositiveIntegerField(default=0)),
                ('message', models.TextField(blank=True, null=True)),
                ('created_at', models.DateTimeField(auto_now_add=True)),
                ('channel', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='sync_logs', to='ecommerce.saleschannel')),
                ('opco', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='ecommerce_sync_logs', to='core.opco')),
                ('triggered_by', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to=settings.AUTH_USER_MODEL)),
            ],
            options={'ordering': ['-created_at']},
        ),
    ]
