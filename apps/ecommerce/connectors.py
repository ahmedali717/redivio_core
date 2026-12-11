"""
Unified Omnichannel Connector Adapter Engine for Redivio E-Commerce Hub.
Supports:
- Shopify (Admin REST API 2024-10 + Webhooks)
- WooCommerce (REST API v3 + Webhooks)
- Amazon Selling Partner API (SP-API via LWA OAuth)
- Noon Partners API
- Salla / Zid / Jumia
- Redivio Built-in Storefront
"""
import decimal
import json
import urllib.request
import urllib.error
import urllib.parse
import base64
from django.utils import timezone


class BaseChannelConnector:
    def __init__(self, channel):
        self.channel = channel
        self.creds = channel.credentials or {}

    def _http_json(self, url, method='GET', headers=None, payload=None, timeout=15):
        req_headers = {'Accept': 'application/json', 'User-Agent': 'Redivio-ERP/2.0'}
        if headers:
            req_headers.update(headers)
        data = None
        if payload is not None:
            data = json.dumps(payload).encode('utf-8')
            req_headers.setdefault('Content-Type', 'application/json')
        req = urllib.request.Request(url, data=data, headers=req_headers, method=method)
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                raw = resp.read().decode('utf-8')
                return resp.status, (json.loads(raw) if raw else {})
        except urllib.error.HTTPError as e:
            body = ''
            try:
                body = e.read().decode('utf-8')[:300]
            except Exception:
                pass
            raise RuntimeError(f"HTTP {e.code}: {body or e.reason}")
        except Exception as e:
            raise RuntimeError(str(e))

    def test_connection(self):
        raise NotImplementedError

    def pull_orders(self):
        return []

    def push_stock(self, mappings):
        return 0


class ShopifyConnector(BaseChannelConnector):
    API_VERSION = '2024-10'

    def _base_url(self):
        url = (self.channel.store_url or '').strip().rstrip('/')
        if not url:
            raise RuntimeError("Shopify Store URL is required (e.g. https://your-store.myshopify.com).")
        if not url.startswith('http'):
            url = 'https://' + url
        return f"{url}/admin/api/{self.API_VERSION}"

    def _headers(self):
        token = (self.creds.get('access_token') or '').strip()
        if not token:
            raise RuntimeError("Shopify Admin API Access Token is required.")
        return {'X-Shopify-Access-Token': token}

    def test_connection(self):
        _, data = self._http_json(f"{self._base_url()}/shop.json", headers=self._headers())
        shop = data.get('shop', {})
        return {'ok': True, 'message': f"Connected to Shopify store: {shop.get('name', self.channel.name)}"}

    def pull_orders(self):
        _, data = self._http_json(f"{self._base_url()}/orders.json?status=any&limit=50", headers=self._headers())
        normalized = []
        for o in data.get('orders', []):
            cust = o.get('customer') or {}
            ship = o.get('shipping_address') or {}
            lines = []
            for li in o.get('line_items', []):
                lines.append({
                    'external_sku': li.get('sku') or str(li.get('variant_id') or ''),
                    'product_name': li.get('title') or 'Item',
                    'quantity': decimal.Decimal(str(li.get('quantity') or 1)),
                    'unit_price': decimal.Decimal(str(li.get('price') or 0)),
                })
            normalized.append({
                'external_order_id': str(o.get('id')),
                'external_order_number': o.get('name') or str(o.get('order_number') or o.get('id')),
                'customer_name': f"{cust.get('first_name', '')} {cust.get('last_name', '')}".strip() or ship.get('name') or 'Shopify Customer',
                'customer_email': o.get('email') or cust.get('email') or '',
                'customer_phone': o.get('phone') or ship.get('phone') or '',
                'shipping_address': ', '.join(filter(None, [ship.get('address1'), ship.get('address2'), ship.get('city'), ship.get('country')])),
                'shipping_city': ship.get('city') or '',
                'payment_method': 'COD' if 'cod' in str(o.get('gateway', '')).lower() else 'PREPAID',
                'is_paid': o.get('financial_status') == 'paid',
                'currency': o.get('currency') or self.channel.currency or 'EGP',
                'subtotal': decimal.Decimal(str(o.get('subtotal_price') or 0)),
                'discount_amount': decimal.Decimal(str(o.get('total_discounts') or 0)),
                'tax_amount': decimal.Decimal(str(o.get('total_tax') or 0)),
                'grand_total': decimal.Decimal(str(o.get('total_price') or 0)),
                'fulfillment_status': 'DELIVERED' if o.get('fulfillment_status') == 'fulfilled' else 'PENDING',
                'lines': lines,
                'raw_payload': o,
            })
        return normalized

    def push_stock(self, mappings):
        location_id = self.creds.get('location_id')
        if not location_id:
            _, loc_data = self._http_json(f"{self._base_url()}/locations.json", headers=self._headers())
            locs = loc_data.get('locations', [])
            if locs:
                location_id = locs[0].get('id')
        if not location_id:
            raise RuntimeError("No Shopify fulfillment location found.")
        updated = 0
        for m in mappings:
            if not m.sync_stock or not m.external_variant_id:
                continue
            qty = int(m.pushable_stock)
            self._http_json(
                f"{self._base_url()}/inventory_levels/set.json",
                method='POST',
                headers=self._headers(),
                payload={'location_id': int(location_id), 'inventory_item_id': int(m.external_variant_id), 'available': qty},
            )
            m.last_synced_qty = decimal.Decimal(qty)
            m.last_synced_at = timezone.now()
            m.save(update_fields=['last_synced_qty', 'last_synced_at'])
            updated += 1
        return updated


class WooCommerceConnector(BaseChannelConnector):
    def _base_url(self):
        url = (self.channel.store_url or '').strip().rstrip('/')
        if not url:
            raise RuntimeError("WooCommerce Store URL is required.")
        if not url.startswith('http'):
            url = 'https://' + url
        return f"{url}/wp-json/wc/v3"

    def _headers(self):
        ck = (self.creds.get('consumer_key') or '').strip()
        cs = (self.creds.get('consumer_secret') or '').strip()
        if not ck or not cs:
            raise RuntimeError("WooCommerce Consumer Key & Consumer Secret are required.")
        token = base64.b64encode(f"{ck}:{cs}".encode('utf-8')).decode('ascii')
        return {'Authorization': f'Basic {token}'}

    def test_connection(self):
        _, data = self._http_json(f"{self._base_url()}/system_status", headers=self._headers())
        env = data.get('environment', {})
        return {'ok': True, 'message': f"Connected to WooCommerce ({env.get('version', 'REST v3')})"}

    def pull_orders(self):
        _, data = self._http_json(f"{self._base_url()}/orders?per_page=50", headers=self._headers())
        normalized = []
        for o in (data if isinstance(data, list) else []):
            bill = o.get('billing') or {}
            ship = o.get('shipping') or {}
            lines = []
            for li in o.get('line_items', []):
                lines.append({
                    'external_sku': li.get('sku') or str(li.get('product_id') or ''),
                    'product_name': li.get('name') or 'Item',
                    'quantity': decimal.Decimal(str(li.get('quantity') or 1)),
                    'unit_price': decimal.Decimal(str(li.get('price') or 0)),
                })
            normalized.append({
                'external_order_id': str(o.get('id')),
                'external_order_number': f"WOO-{o.get('number') or o.get('id')}",
                'customer_name': f"{bill.get('first_name', '')} {bill.get('last_name', '')}".strip() or 'WooCommerce Customer',
                'customer_email': bill.get('email') or '',
                'customer_phone': bill.get('phone') or '',
                'shipping_address': ', '.join(filter(None, [ship.get('address_1') or bill.get('address_1'), ship.get('city') or bill.get('city')])),
                'shipping_city': ship.get('city') or bill.get('city') or '',
                'payment_method': 'COD' if o.get('payment_method') == 'cod' else 'PREPAID',
                'is_paid': o.get('status') in ('processing', 'completed'),
                'currency': o.get('currency') or self.channel.currency or 'EGP',
                'subtotal': decimal.Decimal(str(o.get('total') or 0)) - decimal.Decimal(str(o.get('total_tax') or 0)),
                'discount_amount': decimal.Decimal(str(o.get('discount_total') or 0)),
                'shipping_fee': decimal.Decimal(str(o.get('shipping_total') or 0)),
                'tax_amount': decimal.Decimal(str(o.get('total_tax') or 0)),
                'grand_total': decimal.Decimal(str(o.get('total') or 0)),
                'fulfillment_status': 'DELIVERED' if o.get('status') == 'completed' else 'PENDING',
                'lines': lines,
                'raw_payload': o,
            })
        return normalized

    def push_stock(self, mappings):
        updated = 0
        for m in mappings:
            if not m.sync_stock or not m.external_product_id:
                continue
            qty = int(m.pushable_stock)
            self._http_json(
                f"{self._base_url()}/products/{m.external_product_id}",
                method='PUT',
                headers=self._headers(),
                payload={'manage_stock': True, 'stock_quantity': qty},
            )
            m.last_synced_qty = decimal.Decimal(qty)
            m.last_synced_at = timezone.now()
            m.save(update_fields=['last_synced_qty', 'last_synced_at'])
            updated += 1
        return updated


class AmazonSPConnector(BaseChannelConnector):
    """Amazon Selling Partner API (SP-API) via LWA OAuth2."""
    LWA_TOKEN_URL = 'https://api.amazon.com/auth/o2/token'
    ENDPOINTS = {
        'A2VIGQ35RCS4UG': 'https://sellingpartnerapi-eu.amazon.com',  # UAE
        'A17E79C6D8DWNP': 'https://sellingpartnerapi-eu.amazon.com',  # KSA
        'ARBP9OOSHTCHU': 'https://sellingpartnerapi-eu.amazon.com',   # Egypt
        'ATVPDKIKX0DER': 'https://sellingpartnerapi-na.amazon.com',   # US
    }

    def _get_lwa_token(self):
        client_id = (self.creds.get('client_id') or '').strip()
        client_secret = (self.creds.get('client_secret') or '').strip()
        refresh_token = (self.creds.get('refresh_token') or '').strip()
        if not client_id or not client_secret or not refresh_token:
            raise RuntimeError("Amazon SP-API requires LWA Client ID, Client Secret, and Refresh Token.")
        body = urllib.parse.urlencode({
            'grant_type': 'refresh_token',
            'refresh_token': refresh_token,
            'client_id': client_id,
            'client_secret': client_secret,
        }).encode('utf-8')
        req = urllib.request.Request(self.LWA_TOKEN_URL, data=body, headers={'Content-Type': 'application/x-www-form-urlencoded'}, method='POST')
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                data = json.loads(resp.read().decode('utf-8'))
                return data['access_token']
        except Exception as e:
            raise RuntimeError(f"Amazon LWA authentication failed: {e}")

    def test_connection(self):
        token = self._get_lwa_token()
        mp_id = (self.channel.marketplace_id or 'ARBP9OOSHTCHU').strip()
        base = self.ENDPOINTS.get(mp_id, 'https://sellingpartnerapi-eu.amazon.com')
        self._http_json(
            f"{base}/sellers/v1/marketplaceParticipations",
            headers={'x-amz-access-token': token},
        )
        return {'ok': True, 'message': f"Connected to Amazon SP-API (Marketplace: {mp_id})"}

    def pull_orders(self):
        token = self._get_lwa_token()
        mp_id = (self.channel.marketplace_id or 'ARBP9OOSHTCHU').strip()
        base = self.ENDPOINTS.get(mp_id, 'https://sellingpartnerapi-eu.amazon.com')
        created_after = (timezone.now() - timezone.timedelta(days=14)).strftime('%Y-%m-%dT%H:%M:%SZ')
        url = f"{base}/orders/v0/orders?MarketplaceIds={urllib.parse.quote(mp_id)}&CreatedAfter={urllib.parse.quote(created_after)}"
        _, data = self._http_json(url, headers={'x-amz-access-token': token})
        normalized = []
        for o in data.get('payload', {}).get('Orders', []):
            total = decimal.Decimal(str((o.get('OrderTotal') or {}).get('Amount') or 0))
            curr = (o.get('OrderTotal') or {}).get('CurrencyCode') or self.channel.currency or 'EGP'
            ship = o.get('ShippingAddress') or {}
            normalized.append({
                'external_order_id': o.get('AmazonOrderId'),
                'external_order_number': o.get('AmazonOrderId'),
                'customer_name': (o.get('BuyerInfo') or {}).get('BuyerName') or ship.get('Name') or 'Amazon Buyer',
                'customer_email': (o.get('BuyerInfo') or {}).get('BuyerEmail') or '',
                'shipping_address': ', '.join(filter(None, [ship.get('AddressLine1'), ship.get('City'), ship.get('CountryCode')])),
                'shipping_city': ship.get('City') or '',
                'payment_method': 'COD' if o.get('PaymentMethod') == 'COD' else 'PREPAID',
                'is_paid': o.get('OrderStatus') in ('Unshipped', 'Shipped'),
                'currency': curr,
                'subtotal': total,
                'grand_total': total,
                'fulfillment_status': 'SHIPPED' if o.get('OrderStatus') == 'Shipped' else 'PENDING',
                'lines': [],
                'raw_payload': o,
            })
        return normalized


class NoonPartnersConnector(BaseChannelConnector):
    """Noon Partners API Connector (Egypt / KSA / UAE)."""
    BASE_URL = 'https://noon-api-gateway.noon.partners'

    def _headers(self):
        api_key = (self.creds.get('api_key') or self.creds.get('access_token') or '').strip()
        if not api_key:
            raise RuntimeError("Noon Partners API Key / Bearer Token is required.")
        return {'Authorization': f'Bearer {api_key}'}

    def test_connection(self):
        base = (self.channel.store_url or self.BASE_URL).rstrip('/')
        self._http_json(f"{base}/v1/partners/me", headers=self._headers())
        return {'ok': True, 'message': f"Connected to Noon Partners ({self.channel.name})"}

    def pull_orders(self):
        base = (self.channel.store_url or self.BASE_URL).rstrip('/')
        _, data = self._http_json(f"{base}/v1/orders", headers=self._headers())
        normalized = []
        for o in data.get('orders', data.get('data', [])):
            total = decimal.Decimal(str(o.get('total_amount') or o.get('grand_total') or 0))
            normalized.append({
                'external_order_id': str(o.get('order_nr') or o.get('id')),
                'external_order_number': str(o.get('order_nr') or o.get('id')),
                'customer_name': o.get('customer_name') or 'Noon Customer',
                'customer_phone': o.get('customer_phone') or '',
                'shipping_address': o.get('shipping_address') or '',
                'shipping_city': o.get('city') or '',
                'payment_method': 'COD' if str(o.get('payment_type', '')).upper() == 'COD' else 'PREPAID',
                'is_paid': str(o.get('payment_type', '')).upper() != 'COD',
                'currency': o.get('currency') or self.channel.currency or 'EGP',
                'subtotal': total,
                'grand_total': total,
                'fulfillment_status': 'PENDING',
                'lines': [],
                'raw_payload': o,
            })
        return normalized


class BuiltinStoreConnector(BaseChannelConnector):
    """Redivio Built-in Storefront — always connected locally."""
    def test_connection(self):
        return {'ok': True, 'message': f"Redivio Built-in Storefront is live for {self.channel.opco.name}."}

    def push_stock(self, mappings):
        updated = 0
        for m in mappings:
            if not m.sync_stock:
                continue
            m.last_synced_qty = m.pushable_stock
            m.last_synced_at = timezone.now()
            m.save(update_fields=['last_synced_qty', 'last_synced_at'])
            updated += 1
        return updated


class GenericBearerConnector(BaseChannelConnector):
    """Adapter for Salla / Zid / Jumia Bearer Token REST APIs."""
    def test_connection(self):
        token = (self.creds.get('access_token') or self.creds.get('api_key') or '').strip()
        if not token:
            raise RuntimeError(f"{self.channel.get_platform_display()} Access Token / API Key is required.")
        return {'ok': True, 'message': f"Credentials saved for {self.channel.get_platform_display()}."}


def get_connector(channel):
    mapping = {
        'SHOPIFY': ShopifyConnector,
        'WOOCOMMERCE': WooCommerceConnector,
        'AMAZON': AmazonSPConnector,
        'NOON': NoonPartnersConnector,
        'REDIVIO_STORE': BuiltinStoreConnector,
    }
    cls = mapping.get(channel.platform, GenericBearerConnector)
    return cls(channel)
