import decimal
import json
from django.db import transaction
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.http import JsonResponse
from rest_framework import viewsets, status
from rest_framework.decorators import action, api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.models import OpCo
from apps.core.mixins import get_request_opco_id as _get_opco_id
from apps.item_master.models import Material
from apps.sales.models import Customer, SalesOrder, SalesOrderLine
from .models import SalesChannel, ChannelProductMapping, EcommerceOrder, EcommerceOrderLine, SyncLog
from .serializers import (
    SalesChannelSerializer,
    ChannelProductMappingSerializer,
    EcommerceOrderSerializer,
    SyncLogSerializer,
)
from .connectors import get_connector


def _ingest_orders(channel, raw_orders, user=None):
    created_count = 0
    for item in raw_orders:
        ext_id = str(item.get('external_order_id') or '').strip()
        if not ext_id:
            continue
        comm_rate = channel.commission_rate or decimal.Decimal('0.00')
        grand_total = decimal.Decimal(str(item.get('grand_total') or 0))
        commission = (grand_total * (comm_rate / decimal.Decimal('100'))).quantize(decimal.Decimal('0.01')) if comm_rate > 0 else decimal.Decimal('0.00')

        order, created = EcommerceOrder.objects.update_or_create(
            channel=channel,
            external_order_id=ext_id,
            defaults={
                'opco': channel.opco,
                'external_order_number': item.get('external_order_number') or ext_id,
                'customer_name': item.get('customer_name') or 'Online Customer',
                'customer_email': item.get('customer_email') or '',
                'customer_phone': item.get('customer_phone') or '',
                'shipping_address': item.get('shipping_address') or '',
                'shipping_city': item.get('shipping_city') or '',
                'payment_method': item.get('payment_method') or 'PREPAID',
                'is_paid': bool(item.get('is_paid', False)),
                'currency': item.get('currency') or channel.currency or 'EGP',
                'subtotal': decimal.Decimal(str(item.get('subtotal') or grand_total)),
                'discount_amount': decimal.Decimal(str(item.get('discount_amount') or 0)),
                'shipping_fee': decimal.Decimal(str(item.get('shipping_fee') or 0)),
                'platform_commission': commission,
                'tax_amount': decimal.Decimal(str(item.get('tax_amount') or 0)),
                'grand_total': grand_total,
                'fulfillment_status': item.get('fulfillment_status') or 'PENDING',
                'raw_payload': item.get('raw_payload') or {},
            },
        )
        if created:
            created_count += 1
            for li in item.get('lines', []):
                ext_sku = (li.get('external_sku') or '').strip()
                mat = None
                if ext_sku:
                    mapping = ChannelProductMapping.objects.filter(channel=channel, external_sku=ext_sku).select_related('material').first()
                    mat = mapping.material if mapping else Material.objects.filter(opco=channel.opco, sku=ext_sku).first()
                EcommerceOrderLine.objects.create(
                    order=order,
                    material=mat,
                    external_sku=ext_sku,
                    product_name=li.get('product_name') or (mat.name if mat else 'Item'),
                    quantity=decimal.Decimal(str(li.get('quantity') or 1)),
                    unit_price=decimal.Decimal(str(li.get('unit_price') or 0)),
                )
    return created_count


class SalesChannelViewSet(viewsets.ModelViewSet):
    queryset = SalesChannel.objects.none()
    serializer_class = SalesChannelSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        from apps.core.mixins import get_request_opco_id
        qs = SalesChannel.objects.all().select_related('opco', 'default_plant', 'default_bin')
        opco_id = get_request_opco_id(self.request)
        if not opco_id or opco_id == -1:
            return qs.none()
        return qs.filter(opco_id=opco_id)

    def perform_create(self, serializer):
        opco_id = _get_opco_id(self.request)
        opco = OpCo.objects.filter(id=opco_id).first() if opco_id else OpCo.objects.first()
        platform = serializer.validated_data.get('platform')
        status_val = 'CONNECTED' if platform == 'REDIVIO_STORE' else 'DISCONNECTED'
        serializer.save(opco=opco, connection_status=status_val)

    @action(detail=True, methods=['post'], url_path='test-connection')
    def test_connection(self, request, pk=None):
        channel = self.get_object()
        connector = get_connector(channel)
        try:
            res = connector.test_connection()
            channel.connection_status = 'CONNECTED'
            channel.last_error = ''
            channel.last_sync_at = timezone.now()
            channel.save(update_fields=['connection_status', 'last_error', 'last_sync_at'])
            SyncLog.objects.create(
                opco=channel.opco, channel=channel, direction='TEST', status='SUCCESS',
                items_processed=1, message=res.get('message', 'Connected'), triggered_by=request.user,
            )
            return Response({'ok': True, 'status': 'CONNECTED', 'message': res.get('message', 'Connected')})
        except Exception as e:
            channel.connection_status = 'ERROR'
            channel.last_error = str(e)
            channel.save(update_fields=['connection_status', 'last_error'])
            SyncLog.objects.create(
                opco=channel.opco, channel=channel, direction='TEST', status='FAILED',
                items_processed=0, message=str(e), triggered_by=request.user,
            )
            return Response({'ok': False, 'status': 'ERROR', 'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='sync-orders')
    def sync_orders(self, request, pk=None):
        channel = self.get_object()
        connector = get_connector(channel)
        try:
            raw_orders = connector.pull_orders()
            created = _ingest_orders(channel, raw_orders, user=request.user)
            channel.connection_status = 'CONNECTED'
            channel.last_sync_at = timezone.now()
            channel.last_error = ''
            channel.save(update_fields=['connection_status', 'last_sync_at', 'last_error'])
            SyncLog.objects.create(
                opco=channel.opco, channel=channel, direction='PULL_ORDERS', status='SUCCESS',
                items_processed=len(raw_orders),
                message=f"Pulled {len(raw_orders)} order(s), {created} new.",
                triggered_by=request.user,
            )
            return Response({'ok': True, 'pulled': len(raw_orders), 'created': created})
        except Exception as e:
            channel.last_error = str(e)
            channel.save(update_fields=['last_error'])
            SyncLog.objects.create(
                opco=channel.opco, channel=channel, direction='PULL_ORDERS', status='FAILED',
                items_processed=0, message=str(e), triggered_by=request.user,
            )
            return Response({'ok': False, 'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='push-inventory')
    def push_inventory(self, request, pk=None):
        channel = self.get_object()
        connector = get_connector(channel)
        mappings = list(channel.product_mappings.select_related('material').filter(sync_stock=True))
        try:
            pushed = connector.push_stock(mappings)
            channel.last_sync_at = timezone.now()
            channel.save(update_fields=['last_sync_at'])
            SyncLog.objects.create(
                opco=channel.opco, channel=channel, direction='PUSH_STOCK', status='SUCCESS',
                items_processed=pushed,
                message=f"Synced stock for {pushed} mapped SKU(s).",
                triggered_by=request.user,
            )
            return Response({'ok': True, 'pushed': pushed})
        except Exception as e:
            SyncLog.objects.create(
                opco=channel.opco, channel=channel, direction='PUSH_STOCK', status='FAILED',
                items_processed=0, message=str(e), triggered_by=request.user,
            )
            return Response({'ok': False, 'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)


class ChannelProductMappingViewSet(viewsets.ModelViewSet):
    queryset = ChannelProductMapping.objects.none()
    serializer_class = ChannelProductMappingSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        from apps.core.mixins import get_request_opco_id
        qs = ChannelProductMapping.objects.all().select_related('channel', 'material')
        opco_id = get_request_opco_id(self.request)
        if not opco_id or opco_id == -1:
            return qs.none()
        qs = qs.filter(channel__opco_id=opco_id)
        channel_id = self.request.query_params.get('channel')
        if channel_id:
            qs = qs.filter(channel_id=channel_id)
        return qs


class EcommerceOrderViewSet(viewsets.ModelViewSet):
    queryset = EcommerceOrder.objects.none()
    serializer_class = EcommerceOrderSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        from apps.core.mixins import get_request_opco_id
        qs = EcommerceOrder.objects.all().select_related('channel', 'linked_sales_order', 'linked_invoice').prefetch_related('lines__material')
        opco_id = get_request_opco_id(self.request)
        if not opco_id or opco_id == -1:
            return qs.none()
        qs = qs.filter(opco_id=opco_id)
        channel_id = self.request.query_params.get('channel')
        if channel_id:
            qs = qs.filter(channel_id=channel_id)
        st = self.request.query_params.get('status')
        if st and st != 'ALL':
            qs = qs.filter(fulfillment_status=st)
        return qs

    def perform_create(self, serializer):
        opco_id = _get_opco_id(self.request)
        opco = OpCo.objects.filter(id=opco_id).first() if opco_id else OpCo.objects.first()
        serializer.save(opco=opco)

    @action(detail=True, methods=['post'], url_path='convert-to-so')
    def convert_to_so(self, request, pk=None):
        """Convert an E-Commerce order into an ERP Sales Order (and link Customer + lines)."""
        order = self.get_object()
        if order.linked_sales_order:
            return Response({
                'ok': True,
                'sales_order_id': order.linked_sales_order.id,
                'so_number': order.linked_sales_order.so_number,
                'message': f"Already linked to {order.linked_sales_order.so_number}.",
            })

        valid_lines = list(order.lines.select_related('material').all())
        if not valid_lines or not any(l.material_id for l in valid_lines):
            return Response({
                'ok': False,
                'error': "Cannot convert an e-commerce order with no mapped line items. / لا يمكن تحويل طلب إلكتروني بدون أصناف مربوطة."
            }, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            customer = order.channel.default_customer
            if not customer:
                customer = Customer.objects.filter(opco=order.opco, name=order.customer_name).first()
            if not customer:
                existing_count = Customer.objects.filter(opco=order.opco).count()
                next_num = existing_count + 1
                next_code = f"CUST-{next_num:04d}"
                while Customer.objects.filter(opco=order.opco, code=next_code).exists():
                    next_num += 1
                    next_code = f"CUST-{next_num:04d}"
                customer = Customer.objects.create(
                    opco=order.opco,
                    code=next_code,
                    name=order.customer_name or f"{order.channel.name} Customer",
                    customer_type='INDIVIDUAL',
                    email=order.customer_email or '',
                    phone=order.customer_phone or '',
                    address=order.shipping_address or '',
                    currency=order.currency or 'EGP',
                )

            so = SalesOrder.objects.create(
                opco=order.opco,
                customer=customer,
                currency=order.currency or 'EGP',
                status='CONFIRMED',
                shipping_address=order.shipping_address or '',
                customer_po_reference=order.external_order_number or order.external_order_id,
                notes=f"Imported from {order.channel.name} ({order.channel.get_platform_display()})",
            )

            for line in order.lines.select_related('material').all():
                if not line.material:
                    continue
                SalesOrderLine.objects.create(
                    so=so,
                    material=line.material,
                    uom=line.material.base_uom or 'PCS',
                    quantity=line.quantity,
                    unit_price=line.unit_price,
                    tax_rate=line.tax_rate,
                )
            so.calculate_totals()

            order.linked_sales_order = so
            if order.fulfillment_status == 'PENDING':
                order.fulfillment_status = 'CONFIRMED'
            order.save(update_fields=['linked_sales_order', 'fulfillment_status'])

        return Response({
            'ok': True,
            'sales_order_id': so.id,
            'so_number': so.so_number,
            'message': f"Converted to Sales Order {so.so_number}.",
        })


class SyncLogViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = SyncLog.objects.none()
    serializer_class = SyncLogSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        from apps.core.mixins import get_request_opco_id
        qs = SyncLog.objects.all().select_related('channel')
        opco_id = get_request_opco_id(self.request)
        if not opco_id or opco_id == -1:
            return qs.none()
        return qs.filter(opco_id=opco_id)[:100]


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def ecommerce_stats(request):
    from apps.core.mixins import get_request_opco_id
    opco_id = get_request_opco_id(request)
    channels = SalesChannel.objects.filter(opco_id=opco_id) if (opco_id and opco_id != -1) else SalesChannel.objects.none()
    orders = EcommerceOrder.objects.filter(opco_id=opco_id) if (opco_id and opco_id != -1) else EcommerceOrder.objects.none()
    mappings = ChannelProductMapping.objects.filter(channel__opco_id=opco_id) if (opco_id and opco_id != -1) else ChannelProductMapping.objects.none()

    total_gmv = max(0.0, sum((float(o.grand_total or 0) for o in orders if o.fulfillment_status not in ('CANCELLED', 'RETURNED') and float(o.grand_total or 0) > 0), 0.0))
    total_commission = max(0.0, sum((float(o.platform_commission or 0) for o in orders if o.fulfillment_status not in ('CANCELLED', 'RETURNED') and float(o.platform_commission or 0) > 0), 0.0))
    pending_orders = orders.filter(fulfillment_status='PENDING', linked_sales_order__isnull=True).count()
    cod_pending = max(0.0, sum((float(o.grand_total or 0) for o in orders if o.payment_method == 'COD' and not o.is_paid and o.fulfillment_status not in ('CANCELLED', 'RETURNED') and float(o.grand_total or 0) > 0), 0.0))

    by_channel = []
    for ch in channels:
        ch_orders = [o for o in orders if o.channel_id == ch.id and o.fulfillment_status not in ('CANCELLED', 'RETURNED')]
        by_channel.append({
            'id': ch.id,
            'name': ch.name,
            'platform': ch.get_platform_display(),
            'platform_code': ch.platform,
            'status': ch.connection_status,
            'orders_count': len(ch_orders),
            'gmv': max(0.0, sum(float(o.grand_total or 0) for o in ch_orders if float(o.grand_total or 0) > 0)),
        })

    return Response({
        'connected_channels': channels.filter(connection_status='CONNECTED').count(),
        'total_channels': channels.count(),
        'mapped_products': mappings.count(),
        'total_orders': orders.count(),
        'pending_orders': pending_orders,
        'total_gmv': round(total_gmv, 2),
        'total_commission': round(total_commission, 2),
        'net_revenue': round(max(0.0, total_gmv - total_commission), 2),
        'cod_pending': round(cod_pending, 2),
        'by_channel': by_channel,
    })


@csrf_exempt
def webhook_receiver(request, platform, token):
    """Real-time webhook endpoint for Shopify / WooCommerce / Salla / Zid order events."""
    if request.method != 'POST':
        return JsonResponse({'error': 'POST required'}, status=405)

    channel = SalesChannel.objects.filter(webhook_token=token, is_active=True).first()
    if not channel:
        return JsonResponse({'error': 'Invalid webhook token'}, status=404)

    try:
        payload = json.loads(request.body.decode('utf-8') or '{}')
    except Exception:
        return JsonResponse({'error': 'Invalid JSON payload'}, status=400)

    ext_id = str(payload.get('id') or payload.get('order_id') or payload.get('order_nr') or f"WH-{int(timezone.now().timestamp())}")
    customer = payload.get('customer') or payload.get('billing') or {}
    cust_name = (
        f"{customer.get('first_name', '')} {customer.get('last_name', '')}".strip()
        or payload.get('customer_name')
        or f"{channel.get_platform_display()} Customer"
    )
    normalized = [{
        'external_order_id': ext_id,
        'external_order_number': str(payload.get('name') or payload.get('number') or ext_id),
        'customer_name': cust_name,
        'customer_email': payload.get('email') or customer.get('email') or '',
        'customer_phone': payload.get('phone') or customer.get('phone') or '',
        'grand_total': payload.get('total_price') or payload.get('total') or payload.get('grand_total') or 0,
        'subtotal': payload.get('subtotal_price') or payload.get('subtotal') or payload.get('total') or 0,
        'tax_amount': payload.get('total_tax') or payload.get('tax_amount') or 0,
        'currency': payload.get('currency') or channel.currency or 'EGP',
        'payment_method': 'COD' if 'cod' in str(payload.get('payment_method', payload.get('gateway', ''))).lower() else 'PREPAID',
        'is_paid': str(payload.get('financial_status', '')).lower() == 'paid',
        'lines': [
            {
                'external_sku': li.get('sku') or '',
                'product_name': li.get('title') or li.get('name') or 'Item',
                'quantity': li.get('quantity') or 1,
                'unit_price': li.get('price') or 0,
            }
            for li in (payload.get('line_items') or payload.get('items') or [])
        ],
        'raw_payload': payload,
    }]

    created = _ingest_orders(channel, normalized)
    channel.connection_status = 'CONNECTED'
    channel.last_sync_at = timezone.now()
    channel.save(update_fields=['connection_status', 'last_sync_at'])
    SyncLog.objects.create(
        opco=channel.opco, channel=channel, direction='WEBHOOK', status='SUCCESS',
        items_processed=1, message=f"Webhook received for order {ext_id} (created={created}).",
    )
    return JsonResponse({'ok': True, 'external_order_id': ext_id, 'created': created})
