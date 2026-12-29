"""
Phase 3 Competitive Enterprise Features for Redivio ERP:
1. AR Aging & Late-Payment Follow-up (تقادم الديون ومتابعة المتأخرات)
2. Egyptian Tax Authority (ETA) E-Invoice & E-Receipt Hub (Document v1.0 JSON + OAuth2)
3. Bank Reconciliation & Statement Matching (التسوية البنكية ومطابقة كشف الحساب)
"""

import csv
import datetime
import decimal
import io
import json
import urllib.parse
import urllib.request
from django.db.models import Sum
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.mixins import get_request_opco_id
from apps.core.models import OpCo
from .models import Account, GLEntry


class ARAgingViewSet(viewsets.ViewSet):
    """Accounts Receivable Aging Report (0, 1-30, 31-60, 61-90, 90+ days) & Follow-up Reminders."""
    permission_classes = [IsAuthenticated]

    def list(self, request):
        from apps.sales.models import SalesInvoice

        opco_id = get_request_opco_id(request)
        as_of_str = request.query_params.get('as_of')
        try:
            as_of = datetime.date.fromisoformat(as_of_str) if as_of_str else datetime.date.today()
        except ValueError:
            as_of = datetime.date.today()

        if not opco_id or opco_id == -1:
            return Response({
                'as_of': as_of.isoformat(),
                'summary': {'current': 0.0, 'days_1_30': 0.0, 'days_31_60': 0.0, 'days_61_90': 0.0, 'days_90_plus': 0.0, 'total_due': 0.0, 'invoice_count': 0, 'customer_count': 0},
                'customers': [],
                'invoices': [],
            })

        qs = SalesInvoice.objects.select_related('customer', 'sales_order').filter(opco_id=opco_id).exclude(
            status__in=['PAID', 'paid', 'CANCELLED', 'cancelled', 'DRAFT', 'draft']
        )

        # ERP-161: Only count POSTED invoices as AR owed (exclude unposted/draft invoices)
        posted_vnos = set(
            GLEntry.objects.filter(opco_id=opco_id, is_cancelled=False).values_list('voucher_no', flat=True)
        )

        totals = {
            'current': decimal.Decimal('0.00'),
            'days_1_30': decimal.Decimal('0.00'),
            'days_31_60': decimal.Decimal('0.00'),
            'days_61_90': decimal.Decimal('0.00'),
            'days_90_plus': decimal.Decimal('0.00'),
            'total_due': decimal.Decimal('0.00'),
        }
        by_customer = {}
        invoices_out = []

        for inv in qs.order_by('due_date', 'date'):
            is_posted = bool((inv.extra_data or {}).get('is_posted')) or (inv.invoice_number in posted_vnos)
            if not is_posted:
                continue
            total_amt = decimal.Decimal(str(inv.total_amount or 0))
            paid_amt = decimal.Decimal(str(inv.paid_amount or 0))
            due_amt = max(decimal.Decimal('0.00'), total_amt - paid_amt)
            if due_amt <= 0:
                continue

            due_date = inv.due_date or inv.date or as_of
            days_overdue = (as_of - due_date).days
            if days_overdue <= 0:
                bucket = 'current'
            elif days_overdue <= 30:
                bucket = 'days_1_30'
            elif days_overdue <= 60:
                bucket = 'days_31_60'
            elif days_overdue <= 90:
                bucket = 'days_61_90'
            else:
                bucket = 'days_90_plus'

            totals[bucket] += due_amt
            totals['total_due'] += due_amt

            cid = inv.customer_id or 0
            cname = inv.customer.name if inv.customer else 'Unknown Customer'
            cphone = (getattr(inv.customer, 'phone', '') or '') if inv.customer else ''
            cemail = (getattr(inv.customer, 'email', '') or '') if inv.customer else ''

            if cid not in by_customer:
                by_customer[cid] = {
                    'customer_id': cid,
                    'customer_name': cname,
                    'phone': cphone,
                    'email': cemail,
                    'current': decimal.Decimal('0.00'),
                    'days_1_30': decimal.Decimal('0.00'),
                    'days_31_60': decimal.Decimal('0.00'),
                    'days_61_90': decimal.Decimal('0.00'),
                    'days_90_plus': decimal.Decimal('0.00'),
                    'total_due': decimal.Decimal('0.00'),
                    'max_days_overdue': 0,
                    'invoice_count': 0,
                }
            row = by_customer[cid]
            row[bucket] += due_amt
            row['total_due'] += due_amt
            row['max_days_overdue'] = max(row['max_days_overdue'], max(0, days_overdue))
            row['invoice_count'] += 1

            invoices_out.append({
                'id': inv.id,
                'invoice_number': inv.invoice_number,
                'customer_id': cid,
                'customer_name': cname,
                'customer_phone': cphone,
                'customer_email': cemail,
                'date': str(inv.date or ''),
                'due_date': str(due_date),
                'days_overdue': max(0, days_overdue),
                'bucket': bucket,
                'total_amount': float(total_amt),
                'paid_amount': float(paid_amt),
                'balance_due': float(due_amt),
                'status': inv.status,
            })

        customers_out = []
        for r in sorted(by_customer.values(), key=lambda x: x['total_due'], reverse=True):
            customers_out.append({
                'customer_id': r['customer_id'],
                'customer_name': r['customer_name'],
                'phone': r['phone'],
                'email': r['email'],
                'current': float(r['current']),
                'days_1_30': float(r['days_1_30']),
                'days_31_60': float(r['days_31_60']),
                'days_61_90': float(r['days_61_90']),
                'days_90_plus': float(r['days_90_plus']),
                'total_due': float(r['total_due']),
                'max_days_overdue': r['max_days_overdue'],
                'invoice_count': r['invoice_count'],
            })

        return Response({
            'as_of': str(as_of),
            'summary': {k: float(v) for k, v in totals.items()},
            'customers': customers_out,
            'invoices': invoices_out,
        })


class ETAEInvoiceViewSet(viewsets.ViewSet):
    """
    Egyptian Tax Authority (ETA) E-Invoice & E-Receipt Hub.
    - Stores per-OpCo ETA credentials in OpCo.extra_data['eta_config']
    - Builds compliant ETA Document v1.0 JSON from SalesInvoice
    - Submits via ETA OAuth2 (PreProd or Prod) or validates in Sandbox/Dry-Run mode
    """
    permission_classes = [IsAuthenticated]

    @staticmethod
    def _get_opco(request):
        opco_id = get_request_opco_id(request)
        if not opco_id:
            return None
        return OpCo.all_objects.filter(id=opco_id).first()

    @staticmethod
    def _build_eta_v1_document(opco, invoice, cfg):
        """Build standard Egyptian Tax Authority E-Invoice JSON (Document v1.0)."""
        tax_reg_no = (cfg.get('tax_reg_no') or getattr(opco, 'tax_id', '') or '').replace('-', '').strip()
        activity_code = (cfg.get('activity_code') or '4610').strip()
        branch_id = str(cfg.get('branch_id') or '0').strip()

        cust = invoice.customer
        cust_tax_id = (getattr(cust, 'tax_id', '') or '').replace('-', '').strip() if cust else ''
        receiver_type = 'B' if len(cust_tax_id) >= 9 else 'P'

        # Build invoice lines from linked SalesOrder if available, else single summary line
        eta_lines = []
        total_sales = decimal.Decimal('0.00')
        total_discount = decimal.Decimal('0.00')
        total_vat = decimal.Decimal('0.00')

        so_lines = list(invoice.sales_order.lines.select_related('material').all()) if invoice.sales_order_id else []
        if so_lines:
            for ln in so_lines:
                qty = decimal.Decimal(str(ln.quantity or 1))
                unit_price = decimal.Decimal(str(ln.unit_price or 0))
                gross = (qty * unit_price).quantize(decimal.Decimal('0.01'))
                disc = decimal.Decimal(str(ln.discount_amount or 0)).quantize(decimal.Decimal('0.01'))
                net = max(decimal.Decimal('0.00'), gross - disc)
                vat_rate = decimal.Decimal(str(ln.tax_rate if ln.tax_rate is not None else 14))
                vat_amt = (net * vat_rate / decimal.Decimal('100')).quantize(decimal.Decimal('0.01'))
                line_total = (net + vat_amt).quantize(decimal.Decimal('0.01'))

                item_code = getattr(ln.material, 'barcode', None) or getattr(ln.material, 'sku', None) or f"EG-{tax_reg_no or '000000000'}-{ln.material_id}"
                code_type = 'GS1' if str(item_code).isdigit() and len(str(item_code)) in (8, 12, 13, 14) else 'EGS'
                if code_type == 'EGS' and not str(item_code).startswith('EG-'):
                    item_code = f"EG-{tax_reg_no or '000000000'}-{item_code}"

                eta_lines.append({
                    'description': ln.material.name if ln.material else 'Item',
                    'itemType': code_type,
                    'itemCode': str(item_code),
                    'unitType': 'EA',
                    'quantity': float(qty),
                    'internalCode': str(getattr(ln.material, 'sku', ln.material_id)),
                    'salesTotal': float(gross),
                    'total': float(line_total),
                    'valueDifference': 0.0,
                    'totalTaxableFees': 0.0,
                    'netTotal': float(net),
                    'itemsDiscount': 0.0,
                    'unitValue': {
                        'currencySold': invoice.currency or 'EGP',
                        'amountEGP': float(unit_price),
                    },
                    'discount': {
                        'rate': float(ln.discount_rate or 0),
                        'amount': float(disc),
                    },
                    'taxableItems': [{
                        'taxType': 'T1',
                        'amount': float(vat_amt),
                        'subType': 'V009',
                        'rate': float(vat_rate),
                    }] if vat_amt > 0 else [],
                })
                total_sales += gross
                total_discount += disc
                total_vat += vat_amt
        else:
            grand = decimal.Decimal(str(invoice.total_amount or 0))
            vat_amt = decimal.Decimal(str(invoice.tax_amount or 0))
            net = max(decimal.Decimal('0.00'), grand - vat_amt)
            eta_lines.append({
                'description': f"Sales Invoice {invoice.invoice_number}",
                'itemType': 'EGS',
                'itemCode': f"EG-{tax_reg_no or '000000000'}-INV",
                'unitType': 'EA',
                'quantity': 1.0,
                'internalCode': invoice.invoice_number,
                'salesTotal': float(net),
                'total': float(grand),
                'valueDifference': 0.0,
                'totalTaxableFees': 0.0,
                'netTotal': float(net),
                'itemsDiscount': 0.0,
                'unitValue': {'currencySold': invoice.currency or 'EGP', 'amountEGP': float(net)},
                'discount': {'rate': 0.0, 'amount': 0.0},
                'taxableItems': [{'taxType': 'T1', 'amount': float(vat_amt), 'subType': 'V009', 'rate': 14.0}] if vat_amt > 0 else [],
            })
            total_sales = net
            total_vat = vat_amt

        net_total = max(decimal.Decimal('0.00'), total_sales - total_discount)
        total_amount = (net_total + total_vat).quantize(decimal.Decimal('0.01'))
        issued_dt = f"{(invoice.date or datetime.date.today()).isoformat()}T12:00:00Z"

        doc = {
            'issuer': {
                'address': {
                    'branchID': branch_id,
                    'country': 'EG',
                    'governate': cfg.get('governate') or 'Cairo',
                    'regionCity': cfg.get('city') or 'Cairo',
                    'street': cfg.get('street') or (getattr(opco, 'address', '') or 'Main Street'),
                    'buildingNumber': cfg.get('building_no') or '1',
                },
                'type': 'B',
                'id': tax_reg_no,
                'name': opco.name,
            },
            'receiver': {
                'address': {
                    'country': 'EG',
                    'governate': 'Cairo',
                    'regionCity': 'Cairo',
                    'street': (getattr(cust, 'address', '') or 'N/A') if cust else 'N/A',
                    'buildingNumber': '1',
                },
                'type': receiver_type,
                'id': cust_tax_id if receiver_type == 'B' else '',
                'name': cust.name if cust else 'Walk-in Customer',
            },
            'documentType': 'I',
            'documentTypeVersion': '1.0',
            'dateTimeIssued': issued_dt,
            'taxpayerActivityCode': activity_code,
            'internalID': invoice.invoice_number,
            'invoiceLines': eta_lines,
            'totalDiscountAmount': float(total_discount),
            'totalSalesAmount': float(total_sales),
            'netAmount': float(net_total),
            'taxTotals': [{'taxType': 'T1', 'amount': float(total_vat)}] if total_vat > 0 else [],
            'totalAmount': float(total_amount),
            'extraDiscountAmount': 0.0,
            'totalItemsDiscountAmount': 0.0,
        }

        warnings = []
        if len(tax_reg_no) != 9 or not tax_reg_no.isdigit():
            warnings.append('Issuer Tax Registration Number (9 digits) must be configured in ETA Settings before live submission.')
        # ERP-166: Warn when a business customer has no valid 9-digit tax registration number
        cust_type_raw = str(getattr(cust, 'customer_type', '') or '').upper() if cust else ''
        is_business_customer = cust_type_raw in ('COMPANY', 'BUSINESS', 'CORPORATE', 'B2B')
        if is_business_customer and (len(cust_tax_id) != 9 or not cust_tax_id.isdigit()):
            warnings.append(f'Business customer "{getattr(cust, "name", "")}" is missing a valid 9-digit Tax Registration Number.')
        if receiver_type == 'P' and total_amount >= decimal.Decimal('25000'):
            warnings.append('Invoices >= 25,000 EGP to individuals require a National ID or Business Tax ID per ETA rules.')

        return doc, warnings

    @staticmethod
    def _get_eta_storage_account(opco):
        """Use the company's VAT Output account (2121) or any leaf account's extra_data JSONField to store ETA config cleanly without schema changes."""
        acc = (
            Account.objects.filter(opco=opco, account_number='2121').first()
            or Account.objects.filter(opco=opco, account_type='TAX').first()
            or Account.objects.filter(opco=opco).first()
        )
        if not acc:
            acc = Account.objects.create(
                opco=opco,
                account_number='2121',
                account_name='VAT Output Tax',
                root_type='LIABILITY',
                account_type='TAX',
                is_group=False,
            )
        return acc

    @classmethod
    def _load_eta_config(cls, opco):
        acc = cls._get_eta_storage_account(opco)
        extra = acc.extra_data if isinstance(acc.extra_data, dict) else {}
        cfg = dict(extra.get('eta_config') or {})
        # ERP-166: Only fallback to opco.tax_id if tax_reg_no key was never explicitly saved/cleared
        if 'tax_reg_no' not in cfg and getattr(opco, 'tax_id', None):
            cfg['tax_reg_no'] = str(opco.tax_id).strip()
        return cfg

    @classmethod
    def _save_eta_config(cls, opco, cfg):
        acc = cls._get_eta_storage_account(opco)
        extra = dict(acc.extra_data or {}) if isinstance(acc.extra_data, dict) else {}
        extra['eta_config'] = cfg
        acc.extra_data = extra
        acc.save(update_fields=['extra_data'])
        # ERP-166: Always sync opco.tax_id including clearing it when tax_reg_no is cleared to ''
        if 'tax_reg_no' in cfg and hasattr(opco, 'tax_id'):
            opco.tax_id = cfg['tax_reg_no'] or ''
            opco.save(update_fields=['tax_id'])

    @action(detail=False, methods=['get', 'post'], url_path='config')
    def config(self, request):
        opco = self._get_opco(request)
        if not opco:
            return Response({'error': 'Active company not found.'}, status=400)
        cfg = self._load_eta_config(opco)

        if request.method == 'POST':
            # ERP-166: Validate Egyptian Tax Registration Number (empty to clear, or exactly 9 digits)
            if 'tax_reg_no' in request.data:
                raw_tax = str(request.data.get('tax_reg_no') or '').replace('-', '').strip()
                if raw_tax and (not raw_tax.isdigit() or len(raw_tax) != 9):
                    return Response(
                        {'error': 'Tax Registration Number must be exactly 9 digits (e.g. 123456789), or left blank to clear.'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
                cfg['tax_reg_no'] = raw_tax
            for key in ('environment', 'activity_code', 'branch_id', 'client_id', 'governate', 'city', 'street', 'building_no'):
                if key in request.data:
                    cfg[key] = str(request.data.get(key) or '').strip()
            if request.data.get('client_secret'):
                cfg['client_secret'] = str(request.data.get('client_secret')).strip()
            if cfg.get('environment') not in ('PREPROD', 'PROD'):
                cfg['environment'] = 'PREPROD'
            self._save_eta_config(opco, cfg)

        safe_cfg = dict(cfg)
        has_secret = bool(safe_cfg.pop('client_secret', ''))
        safe_cfg['has_client_secret'] = has_secret
        safe_cfg.setdefault('environment', 'PREPROD')
        safe_cfg.setdefault('activity_code', '4610')
        safe_cfg.setdefault('branch_id', '0')
        return Response(safe_cfg)

    @action(detail=False, methods=['get'], url_path='documents')
    def documents(self, request):
        from apps.sales.models import SalesInvoice

        opco = self._get_opco(request)
        if not opco:
            return Response([])
        invs = SalesInvoice.objects.filter(opco=opco).select_related('customer').order_by('-date', '-id')[:100]
        rows = []
        for inv in invs:
            extra = inv.extra_data if isinstance(inv.extra_data, dict) else {}
            eta = extra.get('eta') or {}
            rows.append({
                'id': inv.id,
                'invoice_number': inv.invoice_number,
                'customer_name': inv.customer.name if inv.customer else '',
                'customer_tax_id': getattr(inv.customer, 'tax_id', '') if inv.customer else '',
                'date': str(inv.date or ''),
                'total_amount': float(inv.total_amount or 0),
                'tax_amount': float(inv.tax_amount or 0),
                'eta_status': eta.get('status', 'NOT_SUBMITTED'),
                'eta_uuid': eta.get('uuid', ''),
                'eta_submission_id': eta.get('submission_id', ''),
                'eta_submitted_at': eta.get('submitted_at', ''),
                'eta_message': eta.get('message', ''),
            })
        return Response(rows)

    @action(detail=False, methods=['post'], url_path='submit-invoice')
    def submit_invoice(self, request):
        from apps.sales.models import SalesInvoice

        opco = self._get_opco(request)
        if not opco:
            return Response({'error': 'Active company not found.'}, status=400)
        inv_id = request.data.get('invoice_id')
        dry_run = bool(request.data.get('dry_run', False))
        invoice = SalesInvoice.objects.filter(id=inv_id, opco=opco).select_related('customer', 'sales_order').first()
        if not invoice:
            return Response({'error': 'Sales invoice not found.'}, status=404)

        cfg = self._load_eta_config(opco)
        doc, warnings = self._build_eta_v1_document(opco, invoice, cfg)

        if dry_run or not (cfg.get('client_id') and cfg.get('client_secret')):
            return Response({
                'mode': 'DRY_RUN',
                'valid_structure': len(warnings) == 0,
                'warnings': warnings,
                'document_v1': doc,
                'message': 'ETA Document v1.0 JSON generated and validated locally. Enter Client ID & Client Secret in ETA Settings to submit live.',
            })

        # Live OAuth2 token + submission to Egyptian Tax Authority
        env = cfg.get('environment', 'PREPROD')
        id_base = 'https://id.eta.gov.eg' if env == 'PROD' else 'https://id.preprod.eta.gov.eg'
        api_base = 'https://api.eta.gov.eg' if env == 'PROD' else 'https://api.preprod.eta.gov.eg'

        try:
            token_data = urllib.parse.urlencode({
                'grant_type': 'client_credentials',
                'client_id': cfg['client_id'],
                'client_secret': cfg['client_secret'],
                'scope': 'InvoicingAPI',
            }).encode('utf-8')
            token_req = urllib.request.Request(
                f"{id_base}/connect/token",
                data=token_data,
                headers={'Content-Type': 'application/x-www-form-urlencoded'},
                method='POST'
            )
            with urllib.request.urlopen(token_req, timeout=15) as resp:
                token_json = json.loads(resp.read().decode('utf-8'))
            access_token = token_json.get('access_token')
            if not access_token:
                return Response({'error': 'ETA OAuth2 did not return an access token.'}, status=400)

            payload = json.dumps({'documents': [doc]}).encode('utf-8')
            sub_req = urllib.request.Request(
                f"{api_base}/api/v1/documentsubmissions",
                data=payload,
                headers={
                    'Authorization': f'Bearer {access_token}',
                    'Content-Type': 'application/json',
                },
                method='POST'
            )
            with urllib.request.urlopen(sub_req, timeout=20) as resp:
                sub_json = json.loads(resp.read().decode('utf-8'))

            accepted = sub_json.get('acceptedDocuments') or []
            rejected = sub_json.get('rejectedDocuments') or []
            inv_extra = dict(invoice.extra_data or {}) if isinstance(invoice.extra_data, dict) else {}
            if accepted:
                eta_info = {
                    'status': 'SUBMITTED',
                    'uuid': accepted[0].get('uuid', ''),
                    'submission_id': sub_json.get('submissionId', ''),
                    'submitted_at': datetime.datetime.now().isoformat(),
                    'message': 'Accepted by ETA',
                }
            else:
                err_msg = str(rejected[0].get('error', {})) if rejected else 'Rejected by ETA'
                eta_info = {
                    'status': 'REJECTED',
                    'submission_id': sub_json.get('submissionId', ''),
                    'submitted_at': datetime.datetime.now().isoformat(),
                    'message': err_msg[:300],
                }
            inv_extra['eta'] = eta_info
            invoice.extra_data = inv_extra
            invoice.save(update_fields=['extra_data'])

            return Response({
                'mode': env,
                'eta': eta_info,
                'raw': sub_json,
                'document_v1': doc,
            })
        except Exception as e:
            return Response({'error': f'ETA submission failed: {str(e)}', 'document_v1': doc}, status=400)


class BankReconciliationViewSet(viewsets.ViewSet):
    """
    Bank Reconciliation & Statement Matching (التسوية البنكية):
    - Lists Bank/Cash accounts with Book Balance vs Reconciled Balance
    - Imports CSV bank statement lines & auto-matches against GLEntry rows
    - Toggles reconciled status cleanly in Account.extra_data['reconciled_gl_ids']
    """
    permission_classes = [IsAuthenticated]

    @action(detail=False, methods=['get'], url_path='summary')
    def summary(self, request):
        opco_id = get_request_opco_id(request)
        banks_qs = Account.objects.filter(account_type__in=['BANK', 'CASH'], is_group=False).order_by('account_number')
        if opco_id:
            banks_qs = banks_qs.filter(opco_id=opco_id)

        account_id = request.query_params.get('account_id')
        selected = banks_qs.filter(id=account_id).first() if account_id else banks_qs.first()

        banks_list = [{
            'id': b.id,
            'account_number': b.account_number,
            'account_name': b.account_name,
            'account_type': b.account_type,
            'balance': float(b.balance or 0),
        } for b in banks_qs]

        if not selected:
            return Response({'accounts': [], 'selected_account': None, 'gl_entries': [], 'book_balance': 0.0, 'reconciled_balance': 0.0, 'unreconciled_count': 0})

        extra = selected.extra_data if isinstance(selected.extra_data, dict) else {}
        reconciled_ids = set(int(x) for x in (extra.get('reconciled_gl_ids') or []) if str(x).isdigit())

        gls = GLEntry.objects.filter(account=selected, is_cancelled=False).order_by('-posting_date', '-id')[:200]
        book_balance = decimal.Decimal('0.00')
        reconciled_balance = decimal.Decimal('0.00')
        unreconciled_count = 0
        gl_rows = []

        for g in gls:
            net = decimal.Decimal(str(g.debit or 0)) - decimal.Decimal(str(g.credit or 0))
            book_balance += net
            is_rec = g.id in reconciled_ids
            if is_rec:
                reconciled_balance += net
            else:
                unreconciled_count += 1
            gl_rows.append({
                'id': g.id,
                'posting_date': str(g.posting_date),
                'voucher_type': g.voucher_type,
                'voucher_no': g.voucher_no,
                'party_name': g.party_name or '',
                'remarks': g.remarks or '',
                'debit': float(g.debit or 0),
                'credit': float(g.credit or 0),
                'net': float(net),
                'reconciled': is_rec,
            })

        return Response({
            'accounts': banks_list,
            'selected_account': {
                'id': selected.id,
                'account_number': selected.account_number,
                'account_name': selected.account_name,
            },
            'book_balance': float(book_balance),
            'reconciled_balance': float(reconciled_balance),
            'unreconciled_balance': float(book_balance - reconciled_balance),
            'unreconciled_count': unreconciled_count,
            'gl_entries': gl_rows,
        })

    @action(detail=False, methods=['post'], url_path='toggle-match')
    def toggle_match(self, request):
        account_id = request.data.get('account_id')
        gl_ids = request.data.get('gl_ids') or []
        reconciled = bool(request.data.get('reconciled', True))
        opco_id = get_request_opco_id(request)

        acc_qs = Account.objects.filter(id=account_id)
        if opco_id:
            acc_qs = acc_qs.filter(opco_id=opco_id)
        acc = acc_qs.first()
        if not acc:
            return Response({'error': 'Bank account not found.'}, status=404)

        extra = dict(acc.extra_data or {}) if isinstance(acc.extra_data, dict) else {}
        rec_set = set(int(x) for x in (extra.get('reconciled_gl_ids') or []) if str(x).isdigit())
        for gid in gl_ids:
            try:
                gid_int = int(gid)
                if reconciled:
                    rec_set.add(gid_int)
                else:
                    rec_set.discard(gid_int)
            except (ValueError, TypeError):
                continue
        extra['reconciled_gl_ids'] = sorted(rec_set)
        acc.extra_data = extra
        acc.save(update_fields=['extra_data'])
        return Response({'reconciled_count': len(rec_set), 'reconciled_gl_ids': extra['reconciled_gl_ids']})

    @action(detail=False, methods=['post'], url_path='import-csv')
    def import_csv(self, request):
        """Parse uploaded CSV bank statement and auto-match against unreconciled GLEntries."""
        account_id = request.data.get('account_id')
        file_obj = request.FILES.get('file')
        if not account_id or not file_obj:
            return Response({'error': 'Both account_id and CSV file are required.'}, status=400)

        acc = Account.objects.filter(id=account_id).first()
        if not acc:
            return Response({'error': 'Bank account not found.'}, status=404)

        raw = file_obj.read()
        try:
            text = raw.decode('utf-8-sig')
        except UnicodeDecodeError:
            text = raw.decode('windows-1256', errors='ignore')

        reader = csv.DictReader(io.StringIO(text))
        # ERP-169: Validate that uploaded file is an actual bank statement CSV with required columns
        headers_lower = {str(h).strip().lower() for h in (reader.fieldnames or []) if h}
        has_date_col = bool(headers_lower & {'date', 'posting_date', 'transaction date', 'التاريخ'})
        has_amt_col = bool(headers_lower & {'amount', 'deposit', 'credit', 'withdrawal', 'debit', 'المبلغ', 'إيداع', 'سحب'})
        if not headers_lower or not has_date_col or not has_amt_col:
            return Response(
                {'error': 'Invalid bank statement CSV. Expected columns for Date and Amount (or Deposit/Withdrawal).'},
                status=status.HTTP_400_BAD_REQUEST
            )

        def _parse_stmt_date(val):
            s = str(val or '').strip()
            if not s:
                return None
            for fmt in ('%Y-%m-%d', '%d/%m/%Y', '%m/%d/%Y', '%d-%m-%Y', '%Y/%m/%d'):
                try:
                    return datetime.datetime.strptime(s[:10], fmt).date()
                except ValueError:
                    continue
            return None

        extra = dict(acc.extra_data or {}) if isinstance(acc.extra_data, dict) else {}
        rec_set = set(int(x) for x in (extra.get('reconciled_gl_ids') or []) if str(x).isdigit())
        unmatched_gls = list(GLEntry.objects.filter(account=acc, is_cancelled=False).exclude(id__in=rec_set))

        statement_lines = []
        matched_count = 0
        used_gl_ids = set()

        for idx, row in enumerate(reader):
            norm = {str(k).strip().lower(): (str(v).strip() if v is not None else '') for k, v in row.items() if k}
            date_val = norm.get('date') or norm.get('posting_date') or norm.get('transaction date') or norm.get('التاريخ') or ''
            desc_val = norm.get('description') or norm.get('details') or norm.get('reference') or norm.get('البيان') or f'Line #{idx+1}'

            amt = decimal.Decimal('0.00')
            try:
                if norm.get('amount') or norm.get('المبلغ'):
                    amt = decimal.Decimal((norm.get('amount') or norm.get('المبلغ')).replace(',', ''))
                else:
                    dep = decimal.Decimal((norm.get('deposit') or norm.get('credit') or norm.get('إيداع') or '0').replace(',', '') or '0')
                    wdr = decimal.Decimal((norm.get('withdrawal') or norm.get('debit') or norm.get('سحب') or '0').replace(',', '') or '0')
                    amt = dep - wdr
            except Exception:
                amt = decimal.Decimal('0.00')

            stmt_date = _parse_stmt_date(date_val)
            matched_gl = None
            for g in unmatched_gls:
                if g.id in used_gl_ids:
                    continue
                g_net = decimal.Decimal(str(g.debit or 0)) - decimal.Decimal(str(g.credit or 0))
                if abs(g_net - amt) <= decimal.Decimal('0.01'):
                    # ERP-169: Enforce ±30 day date window so a 2020 line never matches a 2026 payment
                    if stmt_date and g.posting_date and abs((stmt_date - g.posting_date).days) > 30:
                        continue
                    matched_gl = g
                    used_gl_ids.add(g.id)
                    rec_set.add(g.id)
                    matched_count += 1
                    break

            statement_lines.append({
                'line': idx + 1,
                'date': date_val,
                'description': desc_val,
                'amount': float(amt),
                'matched': matched_gl is not None,
                'matched_voucher': matched_gl.voucher_no if matched_gl else None,
                'matched_gl_id': matched_gl.id if matched_gl else None,
            })

        if not statement_lines:
            return Response({'error': 'Bank statement CSV contains no transaction rows.'}, status=status.HTTP_400_BAD_REQUEST)

        if matched_count > 0:
            extra['reconciled_gl_ids'] = sorted(rec_set)
            acc.extra_data = extra
            acc.save(update_fields=['extra_data'])

        return Response({
            'total_lines': len(statement_lines),
            'matched_count': matched_count,
            'unmatched_count': len(statement_lines) - matched_count,
            'lines': statement_lines,
        })
