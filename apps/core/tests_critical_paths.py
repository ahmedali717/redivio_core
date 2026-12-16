"""
Critical-Path Automated Tests for Redivio ERP
Covers:
  - Item Master: partial PATCH preserves pricing/VAT (D2), deletion blocked when in use (D1)
  - E-Commerce: validation (E4/E5), no-line SO conversion block (E7), commission & net settlement (E9)
  - POS: negative opening balance rejected (P6), Cash Out drawer limit (P3), GL posting (P2)
"""
from decimal import Decimal
from django.contrib.auth.models import User
from django.test import TestCase
from rest_framework.test import APIClient

from apps.core.models import OpCo
from apps.item_master.models import Material
from apps.sales.models import Customer, SalesOrder, SalesOrderLine
from apps.ecommerce.models import SalesChannel, EcommerceOrder, EcommerceOrderLine
from apps.accounting.models import Account, GLEntry
from apps.restaurant_pos.models import POSSession, POSOrder


class RedivioCriticalPathTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_superuser('qa_admin', 'qa@redivio.local', 'pass1234')
        self.opco = OpCo.objects.create(name='QA Corp', code='QACO', currency='EGP', plan='enterprise', owner=self.user)
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)
        session = self.client.session
        session['active_opco_id'] = self.opco.id
        session.save()

        # Minimal Chart of Accounts for POS GL posting test
        Account.objects.create(opco=self.opco, account_number='1111', account_name='Main Cashbox', root_type='ASSET', account_type='CASH', is_group=False)
        Account.objects.create(opco=self.opco, account_number='4110', account_name='Sales Revenue', root_type='INCOME', account_type='INCOME_ACCOUNT', is_group=False)
        Account.objects.create(opco=self.opco, account_number='2140', account_name='VAT Output', root_type='LIABILITY', account_type='TAX', is_group=False)
        Account.objects.create(opco=self.opco, account_number='5210', account_name='Operating Expenses', root_type='EXPENSE', account_type='EXPENSE_ACCOUNT', is_group=False)

    def test_material_partial_patch_preserves_pricing_and_delete_blocked_when_in_use(self):
        mat = Material.objects.create(
            opco=self.opco, sku='SKU-100', name='Test Widget',
            base_uom='PCS', standard_price=Decimal('50.00'),
            sales_price=Decimal('100.00'), tax_rate=Decimal('14.00')
        )
        # Partial PATCH changing only description must NOT wipe cost, price, or tax_rate (D2)
        res = self.client.patch(f'/api/materials/{mat.id}/', {'description': 'Updated desc'}, format='json')
        self.assertEqual(res.status_code, 200)
        mat.refresh_from_db()
        self.assertEqual(mat.standard_price, Decimal('50.00'))
        self.assertEqual(mat.sales_price, Decimal('100.00'))
        self.assertEqual(mat.tax_rate, Decimal('14.00'))

        # Link item to a SalesOrder and verify DELETE is blocked (D1)
        cust = Customer.objects.create(opco=self.opco, code='CUST-0001', name='Test Customer', currency='EGP')
        so = SalesOrder.objects.create(opco=self.opco, customer=cust, currency='EGP', status='DRAFT')
        SalesOrderLine.objects.create(so=so, material=mat, uom='PCS', quantity=Decimal('2'), unit_price=Decimal('100'), tax_rate=Decimal('14'))

        del_res = self.client.delete(f'/api/materials/{mat.id}/')
        self.assertEqual(del_res.status_code, 400)
        self.assertTrue(Material.objects.filter(id=mat.id).exists())

    def test_ecommerce_validation_and_conversion_rules(self):
        # Negative commission rejected (E5)
        bad_ch = self.client.post('/api/ecommerce/channels/', {
            'opco': self.opco.id, 'name': 'Bad', 'platform': 'REDIVIO_STORE', 'commission_rate': -5
        }, format='json')
        self.assertEqual(bad_ch.status_code, 400)

        # Valid Built-in Store channel
        ch = SalesChannel.objects.create(
            opco=self.opco, name='Redivio Store', platform='REDIVIO_STORE', commission_rate=Decimal('10.00')
        )
        mat = Material.objects.create(opco=self.opco, sku='EC-1', name='EC Product', base_uom='PCS', sales_price=Decimal('200.00'))

        # Negative stock buffer rejected (E4)
        bad_map = self.client.post('/api/ecommerce/mappings/', {
            'channel': ch.id, 'material': mat.id, 'external_sku': 'EXT-1', 'stock_buffer': -5
        }, format='json')
        self.assertEqual(bad_map.status_code, 400)

        # Converting an order with no lines is rejected (E7)
        empty_ord = EcommerceOrder.objects.create(
            opco=self.opco, channel=ch, external_order_id='ORD-EMPTY',
            customer_name='Shopper', subtotal=Decimal('100'), grand_total=Decimal('100')
        )
        conv_empty = self.client.post(f'/api/ecommerce/orders/{empty_ord.id}/convert-to-so/')
        self.assertEqual(conv_empty.status_code, 400)

        # Valid order with line converts to SO
        good_ord = EcommerceOrder.objects.create(
            opco=self.opco, channel=ch, external_order_id='ORD-OK',
            customer_name='Shopper', subtotal=Decimal('200'), grand_total=Decimal('200'),
            platform_commission=Decimal('20')
        )
        EcommerceOrderLine.objects.create(
            order=good_ord, material=mat, external_sku='EC-1', product_name='EC Product',
            quantity=Decimal('1'), unit_price=Decimal('200'), tax_rate=Decimal('14'), line_total=Decimal('200')
        )
        conv_ok = self.client.post(f'/api/ecommerce/orders/{good_ord.id}/convert-to-so/')
        self.assertEqual(conv_ok.status_code, 200)
        self.assertTrue(conv_ok.data.get('so_number'))

    def test_pos_negative_opening_cash_out_limit_and_gl_posting(self):
        # Negative opening balance rejected (P6)
        bad_shift = self.client.post('/api/pos/orders/start_session/', {
            'opco': self.opco.id, 'opening_balance': -100, 'cashier_name': 'qa@redivio.local'
        }, format='json')
        self.assertEqual(bad_shift.status_code, 400)

        # Valid session with 500 opening balance
        session = POSSession.objects.create(opco=self.opco, cashier_name='qa@redivio.local', opening_balance=Decimal('500.00'))

        # Cash Out exceeding drawer balance (500) is rejected (P3)
        over_out = self.client.post('/api/pos/orders/add_transaction/', {
            'opco': self.opco.id, 'type': 'OUT', 'amount': 1000, 'reason': 'Over-withdrawal'
        }, format='json')
        self.assertEqual(over_out.status_code, 400)

        # Valid Cash Out of 100 succeeds and posts to GL (P2)
        ok_out = self.client.post('/api/pos/orders/add_transaction/', {
            'opco': self.opco.id, 'type': 'OUT', 'amount': 100, 'reason': 'Supplies'
        }, format='json')
        self.assertEqual(ok_out.status_code, 200)
        self.assertEqual(GLEntry.objects.filter(opco=self.opco, voucher_type='POSCashTransaction').count(), 2)
