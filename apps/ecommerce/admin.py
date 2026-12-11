from django.contrib import admin
from .models import SalesChannel, ChannelProductMapping, EcommerceOrder, EcommerceOrderLine, SyncLog


class EcommerceOrderLineInline(admin.TabularInline):
    model = EcommerceOrderLine
    extra = 0


@admin.register(SalesChannel)
class SalesChannelAdmin(admin.ModelAdmin):
    list_display = ('name', 'platform', 'opco', 'connection_status', 'is_active', 'last_sync_at')
    list_filter = ('platform', 'connection_status', 'is_active')


@admin.register(ChannelProductMapping)
class ChannelProductMappingAdmin(admin.ModelAdmin):
    list_display = ('channel', 'material', 'external_sku', 'channel_price', 'last_synced_qty', 'sync_stock')
    list_filter = ('channel', 'sync_stock')


@admin.register(EcommerceOrder)
class EcommerceOrderAdmin(admin.ModelAdmin):
    list_display = ('external_order_number', 'channel', 'customer_name', 'grand_total', 'fulfillment_status', 'linked_sales_order')
    list_filter = ('channel', 'fulfillment_status', 'payment_method')
    inlines = [EcommerceOrderLineInline]


@admin.register(SyncLog)
class SyncLogAdmin(admin.ModelAdmin):
    list_display = ('channel', 'direction', 'status', 'items_processed', 'created_at')
    list_filter = ('direction', 'status')
