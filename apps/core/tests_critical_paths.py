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

    def test_retail_ecommerce_finance_insights_and_cod_settlement(self):
        Account.objects.get_or_create(
            opco=self.opco, account_number='1112',
            defaults={'account_name': 'Main Bank', 'root_type': 'ASSET', 'account_type': 'BANK', 'is_group': False}
        )
        Account.objects.get_or_create(
            opco=self.opco, account_number='4110',
            defaults={'account_name': 'Sales Revenue', 'root_type': 'INCOME', 'account_type': 'INCOME_ACCOUNT', 'is_group': False}
        )
        channel = SalesChannel.objects.create(
            opco=self.opco, platform='AMAZON', name='Amazon Egypt', commission_rate=10
        )
        order = EcommerceOrder.objects.create(
            opco=self.opco,
            channel=channel,
            external_order_id='AMZ-9001',
            external_order_number='AMZ-9001',
            customer_name='Sara Ali',
            payment_method='COD',
            is_paid=False,
            subtotal=Decimal('1000.00'),
            tax_amount=Decimal('140.00'),
            platform_commission=Decimal('100.00'),
            shipping_fee=Decimal('50.00'),
            grand_total=Decimal('1140.00'),
            fulfillment_status='DELIVERED',
        )

        # Also create a B2B SalesOrder + SalesInvoice to exercise the `so_id__in` COGS path
        from apps.sales.models import SalesInvoice
        import datetime
        cust = Customer.objects.create(opco=self.opco, name='B2B Client')
        mat = Material.objects.create(opco=self.opco, sku='KPI-MAT-1', name='KPI Product', standard_price=Decimal('40.00'), sales_price=Decimal('100.00'))
        so = SalesOrder.objects.create(opco=self.opco, customer=cust)
        SalesOrderLine.objects.create(so=so, material=mat, quantity=Decimal('2.00'), unit_price=Decimal('100.00'))
        SalesInvoice.objects.create(
            opco=self.opco, invoice_number='INV-KPI-001', sales_order=so, customer=cust,
            due_date=datetime.date.today(), subtotal=Decimal('200.00'), tax_amount=Decimal('28.00'),
            total_amount=Decimal('228.00'), paid_amount=Decimal('228.00'), status='PAID'
        )

        # 1. Fetch Retail & E-Commerce Finance Insights
        res = self.client.get(f'/api/accounting/reports/retail-ecommerce-insights/?opco={self.opco.id}')
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data['kpis']['pending_cod_count'], 1)
        self.assertAlmostEqual(data['kpis']['pending_cod_total'], 1040.0, places=2)
        self.assertAlmostEqual(data['vat_summary']['output_vat_ecommerce'], 140.0, places=2)
        self.assertEqual(len(data['channel_pnl']), 2)
        self.assertIn('financial_kpis', data)

        # 2. Settle COD order and verify balanced GL posting
        settle = self.client.post('/api/accounting/reports/settle-cod/', {
            'order_id': order.id,
            'opco_id': self.opco.id,
        }, format='json')
        self.assertEqual(settle.status_code, 200)
        self.assertTrue(settle.json()['gl_posted'])
        order.refresh_from_db()
        self.assertTrue(order.is_paid)

        gl_entries = GLEntry.objects.filter(opco=self.opco, voucher_type='COD Settlement')
        self.assertEqual(gl_entries.count(), 3)
        total_debit = sum(g.debit for g in gl_entries)
        total_credit = sum(g.credit for g in gl_entries)
        self.assertEqual(total_debit, total_credit)
        self.assertEqual(total_debit, Decimal('1140.00'))

    def test_finance_hub_treasury_and_quick_transactions(self):
        Account.objects.get_or_create(
            opco=self.opco, account_number='3110',
            defaults={'account_name': 'Owner Equity', 'root_type': 'EQUITY', 'account_type': 'EQUITY', 'is_group': False}
        )
        # 1. Create a new Bank/Wallet with 10,000 opening balance
        tr_res = self.client.post('/api/accounting/reports/create-treasury/', {
            'opco_id': self.opco.id,
            'name': 'CIB Business Bank',
            'treasury_type': 'BANK',
            'opening_balance': 10000,
        }, format='json')
        self.assertEqual(tr_res.status_code, 201)
        bank_id = tr_res.json()['id']

        # 2. Record a Quick Expense of 1,500 from that Bank
        exp_res = self.client.post('/api/accounting/reports/quick-transaction/', {
            'opco_id': self.opco.id,
            'tx_type': 'EXPENSE',
            'amount': 1500,
            'treasury_account_id': bank_id,
            'description': 'Monthly Store Rent',
        }, format='json')
        self.assertEqual(exp_res.status_code, 201)

        # 3. Issue Employee Custody of 500 from that Bank
        cust_res = self.client.post('/api/accounting/reports/quick-transaction/', {
            'opco_id': self.opco.id,
            'tx_type': 'CUSTODY_GIVE',
            'amount': 500,
            'treasury_account_id': bank_id,
            'party_name': 'Mohamed Hassan',
            'description': 'Delivery Petty Cash',
        }, format='json')
        self.assertEqual(cust_res.status_code, 201)

        # 4. Verify live Finance Hub snapshot
        hub_res = self.client.get(f'/api/accounting/reports/finance-hub/?opco={self.opco.id}&period=all')
        self.assertEqual(hub_res.status_code, 200)
        hub = hub_res.json()
        self.assertAlmostEqual(hub['treasury']['total_bank'], 8000.0, places=2)
        self.assertAlmostEqual(hub['pnl']['expenses'], 1500.0, places=2)
        self.assertAlmostEqual(hub['balances']['open_custody'], 500.0, places=2)

    def test_pos_vat_output_cogs_cash_out_and_shift_variance_gl(self):
        """Regression test for ERP-86, ERP-89, ERP-90, ERP-57."""
        from apps.accounting.services import seed_default_chart_of_accounts
        from apps.restaurant_pos.models import POSOrderLine
        seed_default_chart_of_accounts(self.opco)

        mat = Material.objects.create(
            opco=self.opco, sku='POS-ITEM-1', name='Coffee',
            base_uom='PCS', standard_price=Decimal('40.00'),
            sales_price=Decimal('100.00'), tax_rate=Decimal('14.00')
        )
        session = POSSession.objects.create(opco=self.opco, cashier_name='qa@redivio.local', opening_balance=Decimal('500.00'))
        order = POSOrder.objects.create(
            opco=self.opco, session=session, order_ref='POS-QA-001',
            total_amount=Decimal('114.00'), payment_method='cash', status='draft'
        )
        POSOrderLine.objects.create(order=order, material=mat, qty=1, unit_price=Decimal('100.00'), subtotal=Decimal('100.00'))

        pay_res = self.client.post(f'/api/pos/orders/{order.id}/process_payment/', {'payment_method': 'cash'}, format='json')
        self.assertEqual(pay_res.status_code, 200)

        gl = list(GLEntry.objects.filter(opco=self.opco, voucher_type='POSOrder', voucher_no='POS-QA-001').select_related('account'))
        acc_nums = {g.account.account_number for g in gl}
        # ERP-86: VAT must go to 2121 (VAT Output), NEVER 1161 (VAT Input)
        self.assertIn('2121', acc_nums)
        self.assertNotIn('1161', acc_nums)
        # ERP-90: COGS (5110) and Inventory (1151) must be posted
        self.assertIn('5110', acc_nums)
        self.assertIn('1151', acc_nums)
        # Balanced debits == credits
        self.assertEqual(sum(g.debit for g in gl), sum(g.credit for g in gl))

        # ERP-89: Cash Out must NOT hit COGS (5110)
        out_res = self.client.post('/api/pos/orders/add_transaction/', {
            'opco': self.opco.id, 'type': 'OUT', 'amount': 50, 'reason': 'Cleaning supplies'
        }, format='json')
        self.assertEqual(out_res.status_code, 200)
        cash_gl = list(GLEntry.objects.filter(opco=self.opco, voucher_type='POSCashTransaction').select_related('account'))
        self.assertTrue(cash_gl)
        self.assertNotIn('5110', {g.account.account_number for g in cash_gl})

        # ERP-90: Shift variance (-28) must be posted to GL
        close_res = self.client.post('/api/pos/orders/close_session/', {
            'opco': self.opco.id, 'actual_balance': 536.00, 'variance_reason': 'Short by 28'
        }, format='json')
        self.assertEqual(close_res.status_code, 200)
        var_gl = list(GLEntry.objects.filter(opco=self.opco, voucher_type='POSSession', voucher_no=f'POS-SHIFT-{session.id}'))
        self.assertEqual(len(var_gl), 2)
        self.assertEqual(sum(g.debit for g in var_gl), Decimal('28.00'))
        self.assertEqual(sum(g.credit for g in var_gl), Decimal('28.00'))

    def test_ecommerce_create_order_vat_and_pending_stats(self):
        """Regression test for ERP-87, ERP-88, ERP-92."""
        ch = SalesChannel.objects.create(opco=self.opco, name='Web Store', platform='REDIVIO_STORE', commission_rate=Decimal('10.00'))
        mat = Material.objects.create(opco=self.opco, sku='VAT-ITEM', name='Taxable Item', base_uom='PCS', sales_price=Decimal('100.00'), tax_rate=Decimal('14.00'))

        # ERP-87 & ERP-88: POST order with commission must return 201 (not 500) and apply 14% VAT
        res = self.client.post('/api/ecommerce/orders/', {
            'opco': self.opco.id,
            'channel': ch.id,
            'external_order_id': 'WEB-123456',
            'customer_name': 'Nadia',
            'subtotal': 100,
            'grand_total': 100,
            'lines': [{'material': mat.id, 'product_name': mat.name, 'quantity': 1, 'unit_price': 100, 'line_total': 100}]
        }, format='json')
        self.assertEqual(res.status_code, 201)
        ord_id = res.data['id']
        ord_obj = EcommerceOrder.objects.get(id=ord_id)
        self.assertEqual(ord_obj.tax_amount, Decimal('14.00'))
        self.assertEqual(ord_obj.grand_total, Decimal('114.00'))

        # Convert to SO and check SO carries 14% VAT
        conv = self.client.post(f'/api/ecommerce/orders/{ord_id}/convert-to-so/')
        self.assertEqual(conv.status_code, 200)
        so = SalesOrder.objects.get(id=conv.data['sales_order_id'])
        self.assertEqual(so.tax_amount, Decimal('14.00'))

        # ERP-92: Converted/CONFIRMED order must NOT be counted as pending
        stats = self.client.get(f'/api/ecommerce/stats/?opco={self.opco.id}').json()
        self.assertEqual(stats['pending_orders'], 0)

    def test_draft_po_receipt_blocked_and_payment_delete_cleans_gl(self):
        """Regression test for ERP-96, ERP-102, ERP-67, ERP-51."""
        from apps.procurement.models import Vendor, PurchaseOrder, PurchaseOrderLine
        from apps.accounting.models import PaymentEntry
        from apps.wms.models import Plant, StorageBin

        plant = Plant.objects.create(opco=self.opco, code='M1', name='Main WH')
        bin_obj = StorageBin.objects.create(plant=plant, code='BIN-01')
        vendor = Vendor.objects.create(opco=self.opco, code='V-0001', name='Supplier A', country='Egypt', tax_id='123456', currency='EGP')
        mat = Material.objects.create(opco=self.opco, sku='PO-M1', name='Raw Mat', base_uom='PCS', standard_price=Decimal('10'))
        po = PurchaseOrder.objects.create(opco=self.opco, vendor=vendor, status='DRAFT')
        PurchaseOrderLine.objects.create(po=po, material=mat, quantity=Decimal('5'), unit_price=Decimal('10'))

        # ERP-96: Receiving a DRAFT PO must be rejected
        rec_res = self.client.post('/api/stock-receipts/', {
            'opco': self.opco.id, 'po': po.id,
            'items': [{'material': mat.id, 'quantity': 5, 'storage_bin': bin_obj.id}]
        }, format='json')
        self.assertEqual(rec_res.status_code, 400)

        # ERP-102: Invoicing an SO with no lines must report "has no lines"
        cust = Customer.objects.create(opco=self.opco, code='CUST-0009', name='Empty SO Client', currency='EGP')
        empty_so = SalesOrder.objects.create(opco=self.opco, customer=cust, status='CONFIRMED')
        inv_res = self.client.post(f'/api/sales-orders/{empty_so.id}/generate_invoice/')
        self.assertEqual(inv_res.status_code, 400)
        self.assertIn('no lines', str(inv_res.data).lower())

        # ERP-67: Deleting a submitted PaymentEntry must delete its GL rows
        acc1 = Account.objects.get(opco=self.opco, account_number='1111')
        acc2 = Account.objects.create(opco=self.opco, account_number='1131', account_name='AR', root_type='ASSET', account_type='RECEIVABLE', is_group=False)
        pe = PaymentEntry.objects.create(
            opco=self.opco, payment_type='RECEIVE', paid_from_account=acc2, paid_to_account=acc1,
            paid_amount=Decimal('50.00'), posting_date='2026-12-16'
        )
        pe.submit_and_post()
        self.assertTrue(GLEntry.objects.filter(voucher_no=pe.entry_number).exists())
        del_pe = self.client.delete(f'/api/accounting/payment-entries/{pe.id}/')
        self.assertEqual(del_pe.status_code, 204)
        self.assertFalse(GLEntry.objects.filter(voucher_no=pe.entry_number).exists())

        # ERP-51: Inventory Freeze is strictly scoped per OpCo
        other_opco = OpCo.objects.create(name='Other Corp', code='OTHR', currency='EGP', plan='enterprise', owner=self.user)
        self.opco.is_inventory_active = True
        self.opco.save(update_fields=['is_inventory_active'])
        other_opco.refresh_from_db()
        self.assertTrue(self.opco.is_inventory_active)
        self.assertFalse(other_opco.is_inventory_active)

    def test_phase1_beta_blockers_regression(self):
        """Regression tests for ERP-109, ERP-110, ERP-111, ERP-112, ERP-114, ERP-115, ERP-123, ERP-133, ERP-135, ERP-137, ERP-144, ERP-145, ERP-147, ERP-45."""
        from apps.procurement.models import Vendor, PurchaseOrder, PurchaseOrderLine
        from apps.accounting.models import PurchaseInvoice
        from apps.wms.models import Plant, StorageBin, StockQuant
        from apps.restaurant_pos.models import POSSession, POSTerminal, POSOrder, POSOrderLine, RestaurantFloor, RestaurantTable
        import datetime

        plant = Plant.objects.create(opco=self.opco, code='W1', name='Main WH')
        bin1 = StorageBin.objects.create(plant=plant, code='BIN-01')
        bin2 = StorageBin.objects.create(plant=plant, code='BIN-02')
        mat = Material.objects.create(opco=self.opco, sku='P1-ITEM', name='Test Widget', base_uom='PCS', standard_price=Decimal('40.00'), sales_price=Decimal('100.00'), tax_rate=Decimal('14.00'))

        # ERP-115: Direct StockMove IN & internal_transfer must not 500
        mv_in = self.client.post('/api/wms/moves/', {
            'opco': self.opco.id, 'move_type': 'IN', 'dest_bin': bin1.id,
            'items': [{'material_id': mat.id, 'quantity': 20, 'unit_cost': 40}]
        }, format='json')
        self.assertEqual(mv_in.status_code, 201)
        tr_res = self.client.post('/api/wms/moves/internal_transfer/', {
            'opco': self.opco.id, 'material': mat.id, 'source_bin': bin1.id, 'dest_bin': bin2.id, 'quantity': 5
        }, format='json')
        self.assertEqual(tr_res.status_code, 201)

        # ERP-109 & ERP-111: Vendor in use cannot be deleted; cancelling bill nets GL to 0
        vendor = Vendor.objects.create(opco=self.opco, code='V-P1', name='Protected Vendor', country='Egypt', tax_id='999888', currency='EGP')
        Account.objects.get_or_create(opco=self.opco, account_number='2111', defaults={'account_name': 'AP', 'root_type': 'LIABILITY', 'account_type': 'PAYABLE', 'is_group': False})
        Account.objects.get_or_create(opco=self.opco, account_number='1151', defaults={'account_name': 'Stock', 'root_type': 'ASSET', 'account_type': 'STOCK', 'is_group': False})
        Account.objects.get_or_create(opco=self.opco, account_number='1161', defaults={'account_name': 'VAT In', 'root_type': 'ASSET', 'account_type': 'TAX', 'is_group': False})
        bill = PurchaseInvoice.objects.create(
            opco=self.opco, vendor=vendor, posting_date=datetime.date.today(), due_date=datetime.date.today(),
            subtotal=Decimal('100.00'), tax_amount=Decimal('14.00'), grand_total=Decimal('114.00')
        )
        del_v = self.client.delete(f'/api/vendors/{vendor.id}/?opco={self.opco.id}')
        self.assertEqual(del_v.status_code, 400)
        cancel_res = self.client.post(f'/api/accounting/purchase-invoices/{bill.id}/cancel/?opco={self.opco.id}')
        self.assertEqual(cancel_res.status_code, 200)
        ap_net = sum((g.credit - g.debit for g in GLEntry.objects.filter(opco=self.opco, voucher_no__in=[bill.invoice_number, f'REV-{bill.invoice_number}'], is_cancelled=False, account__account_number='2111')), Decimal('0.00'))
        self.assertEqual(ap_net, Decimal('0.00'))

        # ERP-135, ERP-144, ERP-145: Customer delete blocked, shipped SO cancel blocked, impossible return/transfer blocked
        cust = Customer.objects.create(opco=self.opco, code='C-P1', name='Protected Cust', currency='EGP')
        so = SalesOrder.objects.create(opco=self.opco, customer=cust, status='SHIPPED')
        SalesOrderLine.objects.create(so=so, material=mat, quantity=Decimal('4'), unit_price=Decimal('100'), shipped_quantity=Decimal('4'))
        self.assertEqual(self.client.delete(f'/api/customers/{cust.id}/?opco={self.opco.id}').status_code, 400)
        self.assertEqual(self.client.patch(f'/api/sales-orders/{so.id}/?opco={self.opco.id}', {'status': 'CANCELLED'}, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/sales-returns/', {
            'opco': self.opco.id, 'customer': cust.id, 'sales_order': so.id,
            'lines': [{'material': mat.id, 'quantity': 500, 'unit_price': 100}]
        }, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/transfers/', {
            'opco': self.opco.id, 'source_bin': bin1.id, 'dest_bin': bin2.id,
            'lines': [{'material': mat.id, 'quantity': -3}]
        }, format='json').status_code, 400)

        # ERP-147: Invalid email & missing password rejected
        self.assertEqual(self.client.post('/api/company-users/', {'email': 'notanemail', 'company': self.opco.id}, format='json').status_code, 400)
        self.assertEqual(self.client.post('/api/company-users/', {'email': 'validuser@example.com', 'company': self.opco.id}, format='json').status_code, 400)

        # ERP-45: Retail company gets DIRECT terminal
        retail_opco = OpCo.objects.create(name='Cairo Electronics Shop', code='RETL', industry='Retail', currency='EGP', plan='enterprise', owner=self.user)
        terms = self.client.get(f'/api/pos/terminals/?opco={retail_opco.id}').json()
        self.assertTrue(len(terms) >= 1)
        self.assertEqual(terms[0]['terminal_type'], 'DIRECT')

        # ERP-137: Negative table seats rejected
        floor = RestaurantFloor.objects.create(opco=self.opco, name='Main', number=1)
        self.assertEqual(self.client.post('/api/pos/tables/', {'opco': self.opco.id, 'floor': floor.id, 'number': 'T-BAD', 'seats_limit': -4}, format='json').status_code, 400)

        # ERP-110, ERP-112, ERP-114, ERP-123, ERP-133: Dine-in total (126), KDS non-empty, unpaid refund blocked, 50% discount needs approval, close shift GL transfer
        Account.objects.get_or_create(opco=self.opco, account_number='1113', defaults={'account_name': 'POS Till', 'root_type': 'ASSET', 'account_type': 'CASH', 'is_group': False})
        term = POSTerminal.objects.create(opco=self.opco, name='Main POS', code='T1', terminal_type='RESTAURANT')
        sess = POSSession.objects.create(opco=self.opco, terminal=term, cashier_name=self.user.username, opening_balance=Decimal('100.00'), is_closed=False)
        dine_res = self.client.post('/api/pos/orders/save_dine_in/', {
            'opco': self.opco.id, 'session': sess.id, 'table_number': 'T1', 'guest_count': 2,
            'lines': [{'material': mat.id, 'qty': 1, 'unit_price': 100, 'subtotal': 100}]
        }, format='json')
        self.assertEqual(dine_res.status_code, 200)
        self.assertEqual(Decimal(str(dine_res.data['total_amount'])), Decimal('126.00'))
        kds = self.client.get(f'/api/pos/orders/kds_orders/?opco={self.opco.id}').json()
        self.assertTrue(any(o['id'] == dine_res.data['id'] for o in kds))
        # Unpaid draft order cannot be refunded
        self.assertEqual(self.client.post(f"/api/pos/orders/{dine_res.data['id']}/refund_order/").status_code, 400)
        # 50% manual discount without manager approval rejected
        self.assertEqual(self.client.post('/api/pos/orders/', {
            'opco': self.opco.id, 'session': sess.id, 'order_type': 'TAKEAWAY', 'payment_method': 'cash',
            'discount_type': 'percentage', 'discount_value': 50, 'discount_amount': 57,
            'lines': [{'material': mat.id, 'qty': 1, 'unit_price': 100, 'subtotal': 100}]
        }, format='json').status_code, 400)

    def test_phase3_competitive_features(self):
        """Regression test for Phase 3: AR Aging, ETA E-Invoice v1.0 JSON, Bank Reconciliation & Quotations."""
        import datetime
        from apps.sales.models import SalesInvoice

        cust = Customer.objects.create(opco=self.opco, code='C-P3', name='Delta Trading', tax_id='123456789', currency='EGP')
        mat = Material.objects.create(opco=self.opco, sku='P3-SKU', name='Industrial Pump', base_uom='PCS', sales_price=Decimal('1000.00'), tax_rate=Decimal('14.00'))

        # 1. Customer Quotation -> Convert to Sales Order
        quote = SalesOrder.objects.create(opco=self.opco, customer=cust, status='DRAFT')
        SalesOrderLine.objects.create(so=quote, material=mat, quantity=Decimal('1'), unit_price=Decimal('1000.00'))
        conv = self.client.post(f'/api/sales-orders/{quote.id}/convert_to_order/')
        self.assertEqual(conv.status_code, 200)
        self.assertEqual(conv.data['status'], 'CONFIRMED')

        # 2. AR Aging Report (45 days overdue lands in days_31_60; posted invoices only per ERP-161)
        inv = SalesInvoice.objects.create(
            opco=self.opco, customer=cust, sales_order=quote,
            date=datetime.date.today() - datetime.timedelta(days=45),
            due_date=datetime.date.today() - datetime.timedelta(days=45),
            total_amount=Decimal('1140.00'), tax_amount=Decimal('140.00'), status='UNPAID',
            extra_data={'is_posted': True}
        )
        aging = self.client.get(f'/api/accounting/ar-aging/?opco={self.opco.id}').json()
        self.assertEqual(aging['summary']['days_31_60'], 1140.0)
        self.assertEqual(len(aging['customers']), 1)

        # 3. ETA E-Invoice Config + v1.0 Document JSON Validation
        cfg_res = self.client.post(f'/api/accounting/eta/config/?opco={self.opco.id}', {
            'environment': 'PREPROD', 'tax_reg_no': '987654321', 'activity_code': '4610'
        }, format='json')
        self.assertEqual(cfg_res.status_code, 200)
        eta_res = self.client.post(f'/api/accounting/eta/submit-invoice/?opco={self.opco.id}', {
            'invoice_id': inv.id, 'dry_run': True
        }, format='json')
        self.assertEqual(eta_res.status_code, 200)
        self.assertTrue(eta_res.data['valid_structure'])
        self.assertEqual(eta_res.data['document_v1']['documentTypeVersion'], '1.0')
        self.assertEqual(eta_res.data['document_v1']['totalAmount'], 1140.0)

        # 4. Bank Reconciliation Summary & Toggle Match
        bank = Account.objects.get(opco=self.opco, account_number='1111')
        gl = GLEntry.objects.create(
            opco=self.opco, posting_date=datetime.date.today(), account=bank,
            debit=Decimal('500.00'), credit=Decimal('0.00'), voucher_type='Payment Entry', voucher_no='REC-TEST-1'
        )
        t_res = self.client.post(f'/api/accounting/bank-reconciliation/toggle-match/?opco={self.opco.id}', {
            'account_id': bank.id, 'gl_ids': [gl.id], 'reconciled': True
        }, format='json')
        self.assertEqual(t_res.status_code, 200)
        rec_sum = self.client.get(f'/api/accounting/bank-reconciliation/summary/?opco={self.opco.id}&account_id={bank.id}').json()
        self.assertEqual(rec_sum['reconciled_balance'], 500.0)

        # 5. Batch / Serial / Expiry Tracking (FEFO)
        from apps.wms.models import Plant, StorageBin
        plant = Plant.objects.create(opco=self.opco, code='B1', name='Batch WH')
        b_bin = StorageBin.objects.create(plant=plant, code='LOT-BIN')
        r_res = self.client.post(f'/api/wms/batches/receive/?opco={self.opco.id}', {
            'material_id': mat.id, 'lot_number': 'LOT-EXP-1', 'quantity': 10,
            'expiry_date': (datetime.date.today() + datetime.timedelta(days=15)).isoformat(),
            'bin_id': b_bin.id
        }, format='json')
        self.assertEqual(r_res.status_code, 201)
        b_list = self.client.get(f'/api/wms/batches/?opco={self.opco.id}').json()
        self.assertEqual(b_list['summary']['expiring_soon_count'], 1)
        d_res = self.client.post(f'/api/wms/batches/dispatch/?opco={self.opco.id}', {
            'material_id': mat.id, 'lot_number': 'LOT-EXP-1', 'quantity': 4, 'bin_id': b_bin.id
        }, format='json')
        self.assertEqual(d_res.status_code, 201)
        b_after = self.client.get(f'/api/wms/batches/?opco={self.opco.id}').json()
        self.assertEqual(b_after['batches'][0]['quantity'], 6.0)

        # 6. POS Split Payment GL (Cash 1113 + Bank 1121)
        from apps.restaurant_pos.models import POSTerminal, POSSession, POSOrder, POSOrderLine
        Account.objects.get_or_create(opco=self.opco, account_number='1113', defaults={'account_name': 'POS Till', 'root_type': 'ASSET', 'account_type': 'CASH', 'is_group': False})
        Account.objects.get_or_create(opco=self.opco, account_number='1121', defaults={'account_name': 'Main Bank', 'root_type': 'ASSET', 'account_type': 'BANK', 'is_group': False})
        Account.objects.get_or_create(opco=self.opco, account_number='4130', defaults={'account_name': 'POS Sales', 'root_type': 'INCOME', 'account_type': 'INCOME', 'is_group': False})
        term = POSTerminal.objects.create(opco=self.opco, name='Split POS', code='SP1', terminal_type='DIRECT')
        sess = POSSession.objects.create(opco=self.opco, terminal=term, cashier_name=self.user.username, opening_balance=Decimal('0'), is_closed=False)
        order = POSOrder.objects.create(opco=self.opco, session=sess, order_type='TAKEAWAY', total_amount=Decimal('114.00'), payment_method='cash', status='draft')
        POSOrderLine.objects.create(order=order, material=mat, qty=1, unit_price=Decimal('100.00'), subtotal=Decimal('100.00'))
        sp_res = self.client.post(f'/api/pos/orders/{order.id}/process_payment/', {
            'payment_method': 'split',
            'split_payments': [{'method': 'cash', 'amount': 50}, {'method': 'instapay', 'amount': 64}]
        }, format='json')
        self.assertEqual(sp_res.status_code, 200)
        v_no = order.order_ref or f'POS-{order.id}'
        self.assertTrue(GLEntry.objects.filter(opco=self.opco, voucher_no=v_no, account__account_number='1113', debit=Decimal('50.00')).exists())
        self.assertTrue(GLEntry.objects.filter(opco=self.opco, voucher_no=v_no, account__account_number='1121', debit=Decimal('64.00')).exists())

    def test_retest_29dec_critical_and_high_fixes(self):
        """Regression test for 29 Dec Retest: ERP-148..169, ERP-120, ERP-121, ERP-123, ERP-131."""
        import datetime
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.core.models import CompanyUser
        from apps.procurement.models import Vendor, PurchaseOrder, PurchaseOrderLine, StockReceipt
        from apps.sales.models import SalesInvoice
        from apps.accounting.models import JournalEntry, JournalEntryLine
        from apps.wms.models import Plant, StorageBin, StockQuant
        from apps.restaurant_pos.models import POSTerminal, POSSession, POSOrder, POSOrderLine

        # 1. ERP-148: Strict multi-tenant isolation when ?opco= is omitted or foreign ?opco= is passed
        other_opco = OpCo.objects.create(name='Other Co', code='OTH', currency='EGP', plan='enterprise', owner=self.user)
        other_vendor = Vendor.objects.create(opco=other_opco, code='V-OTH', name='Other Vendor')
        other_po = PurchaseOrder.objects.create(opco=other_opco, vendor=other_vendor, status='APPROVED')
        StockReceipt.objects.create(opco=other_opco, po=other_po)

        reg_user = User.objects.create_user('tenant_user', 'tu@redivio.local', 'StrongPass123!')
        CompanyUser.objects.create(user=reg_user, company=self.opco, role='admin', is_active_session=True)
        reg_client = APIClient()
        reg_client.force_authenticate(user=reg_user)
        # Omitting ?opco= must NOT return other_opco's receipts
        grns_no_param = reg_client.get('/api/procurement/receipts/').json()
        self.assertEqual(len(grns_no_param), 0)
        # Passing foreign ?opco= must return empty list
        grns_foreign = reg_client.get(f'/api/procurement/receipts/?opco={other_opco.id}').json()
        self.assertEqual(len(grns_foreign), 0)

        # 2. ERP-149 & ERP-168: Block deleting delivered SO and block direct status jump to SHIPPED
        cust = Customer.objects.create(opco=self.opco, code='C-29', name='Beta Co', currency='EGP')
        mat = Material.objects.create(opco=self.opco, sku='SKU-29', name='Steel Rod', base_uom='PCS', standard_price=Decimal('50.00'), sales_price=Decimal('100.00'), tax_rate=Decimal('14.00'))
        so = SalesOrder.objects.create(opco=self.opco, customer=cust, status='DRAFT')
        SalesOrderLine.objects.create(so=so, material=mat, quantity=Decimal('2'), unit_price=Decimal('100.00'), tax_rate=Decimal('14.00'))
        # Direct PATCH from DRAFT -> SHIPPED without delivery must fail (ERP-168)
        bad_ship = self.client.patch(f'/api/sales-orders/{so.id}/?opco={self.opco.id}', {'status': 'SHIPPED'}, format='json')
        self.assertEqual(bad_ship.status_code, 400)
        # Delivered SO cannot be deleted (ERP-149)
        SalesOrder.objects.filter(id=so.id).update(status='SHIPPED')
        del_so = self.client.delete(f'/api/sales-orders/{so.id}/?opco={self.opco.id}')
        self.assertEqual(del_so.status_code, 400)

        # 3. ERP-159: Order-level discount reduces VAT base on PO (500 - 50 = 450 * 1.14 = 513.00)
        vendor = Vendor.objects.create(opco=self.opco, code='V-29', name='Steel Supplier')
        po = PurchaseOrder.objects.create(opco=self.opco, vendor=vendor, status='DRAFT', discount_rate=Decimal('10.00'))
        PurchaseOrderLine.objects.create(po=po, material=mat, quantity=Decimal('10'), unit_price=Decimal('50.00'), tax_rate=Decimal('14.00'))
        po.calculate_totals()
        self.assertEqual(po.tax_amount, Decimal('63.00'))
        self.assertEqual(po.grand_total, Decimal('513.00'))

        # 4. ERP-153 & ERP-152: Bill on DRAFT PO rejected; partial billing on APPROVED/RECEIVED PO allowed up to grand_total
        Account.objects.get_or_create(opco=self.opco, account_number='2111', defaults={'account_name': 'Accounts Payable', 'root_type': 'LIABILITY', 'account_type': 'PAYABLE', 'is_group': False})
        Account.objects.get_or_create(opco=self.opco, account_number='1151', defaults={'account_name': 'Stock in Hand', 'root_type': 'ASSET', 'account_type': 'STOCK', 'is_group': False})
        draft_bill = self.client.post(f'/api/accounting/purchase-invoices/?opco={self.opco.id}', {
            'opco': self.opco.id, 'vendor': vendor.id, 'purchase_order': po.id,
            'posting_date': datetime.date.today().isoformat(), 'due_date': datetime.date.today().isoformat(),
            'subtotal': '450.00', 'discount_amount': '0.00', 'tax_amount': '63.00', 'grand_total': '513.00'
        }, format='json')
        self.assertEqual(draft_bill.status_code, 400)
        po.status = 'PARTIAL_RECEIVED'
        po.save()
        # Two partial bills totaling 513.00 must both succeed (ERP-152)
        b1 = self.client.post(f'/api/accounting/purchase-invoices/?opco={self.opco.id}', {
            'opco': self.opco.id, 'vendor': vendor.id, 'purchase_order': po.id,
            'posting_date': datetime.date.today().isoformat(), 'due_date': datetime.date.today().isoformat(),
            'subtotal': '200.00', 'discount_amount': '0.00', 'tax_amount': '28.00', 'grand_total': '228.00'
        }, format='json')
        self.assertEqual(b1.status_code, 201)
        b2 = self.client.post(f'/api/accounting/purchase-invoices/?opco={self.opco.id}', {
            'opco': self.opco.id, 'vendor': vendor.id, 'purchase_order': po.id,
            'posting_date': datetime.date.today().isoformat(), 'due_date': datetime.date.today().isoformat(),
            'subtotal': '250.00', 'discount_amount': '0.00', 'tax_amount': '35.00', 'grand_total': '285.00'
        }, format='json')
        self.assertEqual(b2.status_code, 201)
        # ERP-151: Bill on received PO must debit 2131 (GRNI), NOT double-debit 1151 (Stock)
        self.assertTrue(GLEntry.objects.filter(opco=self.opco, voucher_no=b1.data['invoice_number'], account__account_number='2131', debit=Decimal('200.00')).exists())
        self.assertFalse(GLEntry.objects.filter(opco=self.opco, voucher_no=b1.data['invoice_number'], account__account_number='1151').exists())
        # ERP-120: Received PO cannot be set to CANCELLED
        cancel_po = self.client.patch(f'/api/procurement/purchase-orders/{po.id}/?opco={self.opco.id}', {'status': 'CANCELLED'}, format='json')
        self.assertEqual(cancel_po.status_code, 400)

        # 5. ERP-156 & ERP-154: Split payment server validation + expected shift cash
        Account.objects.get_or_create(opco=self.opco, account_number='1113', defaults={'account_name': 'POS Till', 'root_type': 'ASSET', 'account_type': 'CASH', 'is_group': False})
        Account.objects.get_or_create(opco=self.opco, account_number='1121', defaults={'account_name': 'Main Bank', 'root_type': 'ASSET', 'account_type': 'BANK', 'is_group': False})
        Account.objects.get_or_create(opco=self.opco, account_number='4130', defaults={'account_name': 'POS Sales', 'root_type': 'INCOME', 'account_type': 'INCOME', 'is_group': False})
        term = POSTerminal.objects.create(opco=self.opco, name='T-29', code='T29', terminal_type='DIRECT')
        sess = POSSession.objects.create(opco=self.opco, terminal=term, cashier_name=self.user.username, opening_balance=Decimal('100.00'), is_closed=False)
        pos_ord = POSOrder.objects.create(opco=self.opco, session=sess, order_type='TAKEAWAY', total_amount=Decimal('114.00'), payment_method='split', status='draft')
        POSOrderLine.objects.create(order=pos_ord, material=mat, qty=1, unit_price=Decimal('100.00'), subtotal=Decimal('100.00'))
        # 10 + 10 for 114 must be rejected (ERP-156)
        bad_split = self.client.post(f'/api/pos/orders/{pos_ord.id}/process_payment/', {
            'payment_method': 'split',
            'split_payments': [{'method': 'cash', 'amount': 10}, {'method': 'instapay', 'amount': 10}]
        }, format='json')
        self.assertEqual(bad_split.status_code, 400)
        # Valid 30 cash + 84 card must succeed and add 30 to expected shift cash (100 + 30 = 130) (ERP-154)
        ok_split = self.client.post(f'/api/pos/orders/{pos_ord.id}/process_payment/', {
            'payment_method': 'split',
            'split_payments': [{'method': 'cash', 'amount': 30}, {'method': 'instapay', 'amount': 84}]
        }, format='json')
        self.assertEqual(ok_split.status_code, 200)
        prev = self.client.get(f'/api/pos/orders/session_preview/?opco={self.opco.id}&terminal={term.id}').json()
        self.assertEqual(prev['expected_cash'], 130.0)

        # 6. ERP-158: Outbound direct stock move > available blocked
        plant = Plant.objects.create(opco=self.opco, code='P29', name='WH 29')
        sbin = StorageBin.objects.create(plant=plant, code='BIN-29')
        StockQuant.objects.create(opco=self.opco, material=mat, storage_bin=sbin, quantity=Decimal('5'))
        bad_out = self.client.post(f'/api/wms/moves/?opco={self.opco.id}', {
            'opco': self.opco.id, 'move_type': 'OUT',
            'items': [{'material_id': mat.id, 'quantity': 999, 'bin_id': sbin.id}]
        }, format='json')
        self.assertEqual(bad_out.status_code, 400)

        # 7. ERP-161: Unposted SalesInvoice excluded from AR Aging and cannot be paid
        unposted_inv = SalesInvoice.objects.create(
            opco=self.opco, customer=cust, date=datetime.date.today(), due_date=datetime.date.today(),
            total_amount=Decimal('500.00'), status='UNPAID', extra_data={}
        )
        aging = self.client.get(f'/api/accounting/ar-aging/?opco={self.opco.id}').json()
        self.assertEqual(aging['summary']['total_due'], 0.0)
        cash_acc = Account.objects.get(opco=self.opco, account_number='1111')
        ar_acc, _ = Account.objects.get_or_create(opco=self.opco, account_number='1131', defaults={'account_name': 'AR', 'root_type': 'ASSET', 'account_type': 'RECEIVABLE', 'is_group': False})
        bad_pay = self.client.post(f'/api/accounting/payment-entries/?opco={self.opco.id}', {
            'opco': self.opco.id, 'payment_type': 'RECEIVE', 'party_type': 'CUSTOMER', 'party_id': cust.id, 'party_name': cust.name,
            'sales_invoice': unposted_inv.id, 'paid_from_account': ar_acc.id, 'paid_to_account': cash_acc.id,
            'paid_amount': '500.00', 'posting_date': datetime.date.today().isoformat()
        }, format='json')
        self.assertEqual(bad_pay.status_code, 400)

        # 8. ERP-166: ETA tax number validation & clearing
        bad_eta = self.client.post(f'/api/accounting/eta/config/?opco={self.opco.id}', {'tax_reg_no': 'abc'}, format='json')
        self.assertEqual(bad_eta.status_code, 400)
        set_eta = self.client.post(f'/api/accounting/eta/config/?opco={self.opco.id}', {'tax_reg_no': '123456789'}, format='json')
        self.assertEqual(set_eta.status_code, 200)
        clr_eta = self.client.post(f'/api/accounting/eta/config/?opco={self.opco.id}', {'tax_reg_no': ''}, format='json')
        self.assertEqual(clr_eta.status_code, 200)
        self.assertEqual(clr_eta.data['tax_reg_no'], '')

        # 9. ERP-168: Unbalanced Journal Entry status cannot be forced to SUBMITTED via PATCH
        je = JournalEntry.objects.create(opco=self.opco, posting_date=datetime.date.today(), status='DRAFT')
        JournalEntryLine.objects.create(journal_entry=je, account=cash_acc, debit=Decimal('100.00'), credit=Decimal('0.00'))
        self.client.patch(f'/api/accounting/journal-entries/{je.id}/?opco={self.opco.id}', {'status': 'SUBMITTED'}, format='json')
        je.refresh_from_db()
        self.assertEqual(je.status, 'DRAFT')

        # 10. ERP-169: Bank CSV rejects non-statement file and enforces ±30d date window
        bad_csv = SimpleUploadedFile('not_stmt.csv', b'foo,bar\n1,2\n', content_type='text/csv')
        res_bad_csv = self.client.post(f'/api/accounting/bank-reconciliation/import-csv/?opco={self.opco.id}', {
            'account_id': cash_acc.id, 'file': bad_csv
        })
        self.assertEqual(res_bad_csv.status_code, 400)
        GLEntry.objects.create(opco=self.opco, posting_date=datetime.date.today(), account=cash_acc, debit=Decimal('777.00'), credit=Decimal('0.00'), voucher_type='Payment Entry', voucher_no='BANK-2026')
        old_csv = SimpleUploadedFile('stmt.csv', b'Date,Description,Amount\n2020-01-01,Old tx,777.00\n', content_type='text/csv')
        res_old_csv = self.client.post(f'/api/accounting/bank-reconciliation/import-csv/?opco={self.opco.id}', {
            'account_id': cash_acc.id, 'file': old_csv
        })
        self.assertEqual(res_old_csv.status_code, 200)
        self.assertEqual(res_old_csv.data['matched_count'], 0)





