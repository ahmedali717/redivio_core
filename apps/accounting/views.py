import datetime
import decimal
from django.db import transaction
from django.db.models import Sum, Q
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from .models import Account, CostCenter, JournalEntry, JournalEntryLine, GLEntry, PurchaseInvoice, PaymentEntry
from .serializers import (
    AccountSerializer, CostCenterSerializer, JournalEntrySerializer,
    GLEntrySerializer, PurchaseInvoiceSerializer, PaymentEntrySerializer
)
from .services import seed_default_chart_of_accounts


def get_request_opco_id(request):
    """
    استخراج معرف الشركة التابعة (OpCo ID) من الطلب بعدة طرق موثوقة:
    1. Query param 'opco' أو 'opco_id'
    2. Body param 'opco' أو 'opco_id'
    3. request.tenant (من TenantMiddleware)
    4. request.session['active_opco_id']
    5. Fallback إلى أول شركة موجودة في النظام
    """
    opco_id = None
    if hasattr(request, 'query_params'):
        opco_id = request.query_params.get('opco') or request.query_params.get('opco_id')
    if not opco_id and hasattr(request, 'data') and isinstance(request.data, dict):
        opco_id = request.data.get('opco_id') or request.data.get('opco')

    if opco_id and str(opco_id).lower() not in ['null', 'undefined', '', 'none', 'all']:
        try:
            return int(opco_id)
        except (ValueError, TypeError):
            return opco_id

    if opco_id and str(opco_id).lower() == 'all':
        return None

    if hasattr(request, 'tenant') and request.tenant:
        return request.tenant.id

    if hasattr(request, 'session'):
        session_opco = request.session.get('active_opco_id')
        if session_opco:
            return session_opco

    from apps.core.models import OpCo
    first_opco = OpCo.objects.first()
    return first_opco.id if first_opco else None


class AccountViewSet(viewsets.ModelViewSet):
    queryset = Account.objects.none()
    serializer_class = AccountSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = Account.objects.all().select_related('parent')
        opco_id = get_request_opco_id(self.request)
        if opco_id:
            qs = qs.filter(opco_id=opco_id)
        root_type = self.request.query_params.get('root_type')
        if root_type:
            qs = qs.filter(root_type=root_type)
        is_group = self.request.query_params.get('is_group')
        if is_group is not None:
            qs = qs.filter(is_group=(is_group.lower() == 'true'))
        return qs

    def perform_create(self, serializer):
        opco_id = get_request_opco_id(self.request)
        if 'opco' not in serializer.validated_data and opco_id:
            from apps.core.models import OpCo
            serializer.save(opco=OpCo.objects.filter(id=opco_id).first())
        else:
            serializer.save()

    @action(detail=False, methods=['post'], url_path='seed-coa')
    def seed_coa(self, request):
        """توليد شجرة الحسابات القياسية للشركة التابعة بضغطة زر"""
        from apps.core.models import OpCo
        opco_id = get_request_opco_id(request)
        opco = None
        if opco_id:
            opco = OpCo.objects.filter(id=opco_id).first()
        if not opco and hasattr(request, 'tenant') and request.tenant:
            opco = request.tenant
        if not opco:
            opco = OpCo.objects.first()

        if not opco:
            return Response({"error": "الشركة التابعة (OpCo) غير محددة أو غير موجودة."}, status=status.HTTP_400_BAD_REQUEST)

        created_count, total_count = seed_default_chart_of_accounts(opco)
        if created_count > 0:
            return Response({
                "message": f"تم توليد وتحديث شجرة الحسابات المحاسبية المعتمدة لـ Redivio ERP بنجاح للشركة: {opco.name} (تمت إضافة {created_count} حساباً جديداً، الإجمالي: {total_count})",
                "opco_id": opco.id,
                "opco_name": opco.name,
                "created_count": created_count,
                "total_count": total_count
            })
        else:
            return Response({
                "message": f"شجرة الحسابات المحاسبية المعتمدة لـ Redivio ERP مكتملة ومحدثة بالكامل للشركة: {opco.name} (إجمالي {total_count} حساباً)",
                "opco_id": opco.id,
                "opco_name": opco.name,
                "created_count": created_count,
                "total_count": total_count
            }, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='tree')
    def tree(self, request):
        """إرجاع شجرة الحسابات بتسلسل هرمي للعرض المرئي"""
        qs = self.get_queryset()
        accounts = list(qs.order_by('account_number'))
        account_dict = {a.id: {
            'id': a.id,
            'account_number': a.account_number,
            'account_name': a.account_name,
            'root_type': a.root_type,
            'account_type': a.account_type,
            'is_group': a.is_group,
            'currency': a.currency,
            'balance': float(a.balance),
            'parent': a.parent_id,
            'children': []
        } for a in accounts}

        tree = []
        for a in accounts:
            node = account_dict[a.id]
            if a.parent_id and a.parent_id in account_dict:
                account_dict[a.parent_id]['children'].append(node)
            else:
                tree.append(node)

        return Response(tree)


class CostCenterViewSet(viewsets.ModelViewSet):
    queryset = CostCenter.objects.none()
    serializer_class = CostCenterSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = CostCenter.objects.all()
        opco_id = get_request_opco_id(self.request)
        if opco_id:
            qs = qs.filter(opco_id=opco_id)
        return qs

    def perform_create(self, serializer):
        opco_id = get_request_opco_id(self.request)
        if 'opco' not in serializer.validated_data and opco_id:
            from apps.core.models import OpCo
            serializer.save(opco=OpCo.objects.filter(id=opco_id).first())
        else:
            serializer.save()


class JournalEntryViewSet(viewsets.ModelViewSet):
    queryset = JournalEntry.objects.none()
    serializer_class = JournalEntrySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = JournalEntry.objects.all().prefetch_related('lines__account')
        opco_id = get_request_opco_id(self.request)
        if opco_id:
            qs = qs.filter(opco_id=opco_id)
        entry_status = self.request.query_params.get('status')
        if entry_status:
            qs = qs.filter(status=entry_status)
        return qs

    def perform_create(self, serializer):
        opco_id = get_request_opco_id(self.request)
        kwargs = {'created_by': self.request.user}
        if 'opco' not in serializer.validated_data and opco_id:
            from apps.core.models import OpCo
            kwargs['opco'] = OpCo.objects.filter(id=opco_id).first()
        serializer.save(**kwargs)

    @action(detail=True, methods=['post'], url_path='submit')
    def submit_entry(self, request, pk=None):
        """اعتماد وترحيل سند القيد"""
        entry = self.get_object()
        try:
            entry.submit_and_post()
            return Response({"message": f"تم اعتماد وترحيل سند القيد {entry.entry_number} بنجاح.", "status": entry.status})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='cancel')
    def cancel_entry(self, request, pk=None):
        """إلغاء سند القيد وعكس قيود الأستاذ العام"""
        entry = self.get_object()
        try:
            entry.cancel()
            return Response({"message": f"تم إلغاء سند القيد {entry.entry_number}.", "status": entry.status})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class GLEntryViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = GLEntry.objects.none()
    serializer_class = GLEntrySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = GLEntry.objects.filter(is_cancelled=False).select_related('account')
        opco_id = get_request_opco_id(self.request)
        if opco_id:
            qs = qs.filter(opco_id=opco_id)
        account_id = self.request.query_params.get('account')
        if account_id:
            qs = qs.filter(account_id=account_id)
        from_date = self.request.query_params.get('from_date')
        if from_date:
            qs = qs.filter(posting_date__gte=from_date)
        to_date = self.request.query_params.get('to_date')
        if to_date:
            qs = qs.filter(posting_date__lte=to_date)
        voucher_no = self.request.query_params.get('voucher_no')
        if voucher_no:
            qs = qs.filter(voucher_no__icontains=voucher_no)
        party_type = self.request.query_params.get('party_type')
        if party_type:
            qs = qs.filter(party_type=party_type)
        party_id = self.request.query_params.get('party_id')
        if party_id:
            qs = qs.filter(party_id=party_id)
        return qs.order_by('-posting_date', '-id')


class PurchaseInvoiceViewSet(viewsets.ModelViewSet):
    queryset = PurchaseInvoice.objects.none()
    serializer_class = PurchaseInvoiceSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = PurchaseInvoice.objects.all().select_related('vendor', 'purchase_order')
        opco_id = get_request_opco_id(self.request)
        if opco_id:
            qs = qs.filter(opco_id=opco_id)
        inv_status = self.request.query_params.get('status')
        if inv_status:
            qs = qs.filter(status=inv_status)
        vendor_id = self.request.query_params.get('vendor')
        if vendor_id:
            qs = qs.filter(vendor_id=vendor_id)
        return qs

    def perform_create(self, serializer):
        opco_id = get_request_opco_id(self.request)
        extra = {}
        if self.request.data and isinstance(self.request.data, dict):
            if 'items' in self.request.data and self.request.data['items']:
                extra['items'] = self.request.data['items']
            if 'extra_data' in self.request.data and isinstance(self.request.data['extra_data'], dict):
                extra.update(self.request.data['extra_data'])

        # ربط تلقائي بأمر الشراء إن وجد
        po_id = self.request.data.get('purchase_order') if hasattr(self.request, 'data') else None
        po_obj = None
        if po_id:
            from apps.procurement.models import PurchaseOrder
            try:
                po_obj = PurchaseOrder.objects.filter(id=int(po_id)).first()
            except (ValueError, TypeError):
                po_obj = PurchaseOrder.objects.filter(po_number=str(po_id).strip()).first()

        save_kwargs = {}
        if extra:
            save_kwargs['extra_data'] = extra
        if po_obj:
            save_kwargs['purchase_order'] = po_obj
        if 'opco' not in serializer.validated_data and opco_id:
            from apps.core.models import OpCo
            save_kwargs['opco'] = OpCo.objects.filter(id=opco_id).first()

        serializer.save(**save_kwargs)

    @action(detail=True, methods=['post'], url_path='post-gl')
    def post_invoice(self, request, pk=None):
        """اعتماد وترحيل فاتورة المشتريات إلى دفتر الأستاذ العام"""
        pi = self.get_object()
        try:
            pi.post_gl_entries()
            pi.docstatus = 1
            if not pi.extra_data:
                pi.extra_data = {}
            pi.extra_data['is_posted'] = True
            pi.save(update_fields=['docstatus', 'extra_data'])
            return Response({"message": f"تم ترحيل فاتورة المشتريات {pi.invoice_number} بنجاح إلى دفتر الأستاذ العام."})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='cancel')
    def cancel_invoice(self, request, pk=None):
        """إلغاء فاتورة المشتريات وعكس قيودها المحاسبية في الأستاذ العام وتعديل رصيد المورد"""
        pi = self.get_object()
        if pi.status == 'CANCELLED':
            return Response({"error": "الفاتورة ملغاة بالفعل."}, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            # 1. إيجاد القيود المحاسبية الأصلية لهذه الفاتورة وعكسها
            original_gls = GLEntry.objects.filter(
                voucher_no=pi.invoice_number,
                is_cancelled=False
            )
            for gl in original_gls:
                GLEntry.objects.create(
                    opco=gl.opco,
                    posting_date=datetime.date.today(),
                    account=gl.account,
                    party_type=gl.party_type,
                    party_id=gl.party_id,
                    party_name=gl.party_name,
                    debit=gl.credit,   # عكس الدائن والمدين
                    credit=gl.debit,
                    voucher_type='Purchase Invoice Reversal',
                    voucher_no=f"REV-{pi.invoice_number}",
                    remarks=f"عكس وإلغاء قيد الفاتورة: {pi.invoice_number}"
                )
                gl.account.recalculate_balance()

            original_gls.update(is_cancelled=True)

            # 2. تعديل رصيد المورد
            if hasattr(pi.vendor, 'balance') and pi.vendor.balance is not None:
                pi.vendor.balance = max(0, float(pi.vendor.balance) - float(pi.grand_total))
                pi.vendor.save(update_fields=['balance'])

            # 3. تحديث حالة الفاتورة إلى CANCELLED
            pi.status = 'CANCELLED'
            pi.docstatus = 2
            if not pi.extra_data:
                pi.extra_data = {}
            pi.extra_data['cancelled_at'] = datetime.datetime.now().isoformat()
            pi.save(update_fields=['status', 'docstatus', 'extra_data'])

            return Response({
                "message": f"تم إلغاء فاتورة الشراء {pi.invoice_number} وعكس كافة قيودها المحاسبية في الأستاذ العام بنجاح.",
                "invoice_number": pi.invoice_number,
                "status": "CANCELLED"
            })



class PaymentEntryViewSet(viewsets.ModelViewSet):
    queryset = PaymentEntry.objects.none()
    serializer_class = PaymentEntrySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = PaymentEntry.objects.all().select_related('paid_from_account', 'paid_to_account', 'sales_invoice', 'purchase_invoice')
        opco_id = get_request_opco_id(self.request)
        if opco_id:
            qs = qs.filter(opco_id=opco_id)
        payment_type = self.request.query_params.get('payment_type')
        if payment_type:
            qs = qs.filter(payment_type=payment_type)
        entry_status = self.request.query_params.get('status')
        if entry_status:
            qs = qs.filter(status=entry_status)
        return qs

    def perform_create(self, serializer):
        opco_id = get_request_opco_id(self.request)
        auto_submit = self.request.data.get('auto_submit', False)
        with transaction.atomic():
            if 'opco' not in serializer.validated_data and opco_id:
                from apps.core.models import OpCo
                entry = serializer.save(opco=OpCo.objects.filter(id=opco_id).first())
            else:
                entry = serializer.save()
            if auto_submit in (True, 'true', 'True', 1, '1'):
                entry.submit_and_post()

    def destroy(self, request, *args, **kwargs):
        entry = self.get_object()
        with transaction.atomic():
            GLEntry.objects.filter(voucher_type='PaymentEntry', voucher_no=entry.entry_number).delete()
            return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=['post'], url_path='submit')
    def submit_payment(self, request, pk=None):
        entry = self.get_object()
        try:
            entry.submit_and_post()
            return Response({"message": f"تم اعتماد وترحيل سند الدفع {entry.entry_number} بنجاح.", "status": entry.status})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='cancel')
    def cancel_payment(self, request, pk=None):
        entry = self.get_object()
        try:
            entry.cancel()
            return Response({"message": f"تم إلغاء سند الدفع {entry.entry_number}.", "status": entry.status})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class FinancialReportsViewSet(viewsets.ViewSet):
    """
    محرك التقارير المالية المتطورة المستوحى من ERPNext و Odoo:
    - ميزان المراجعة الشجري الهرمي (Hierarchical Trial Balance)
    - قائمة الدخل / الأرباح والخسائر الشجرية (Profit and Loss Statement)
    - الميزانية العمومية وقائمة المركز المالي الشجرية (Balance Sheet)
    - دعم التوسيع والضم التلقائي واليدوي لجميع مستويات الحسابات
    """
    permission_classes = [IsAuthenticated]

    @staticmethod
    def _build_account_tree(accounts_qs, gl_qs):
        import collections
        accounts = list(accounts_qs.order_by('account_number'))
        account_map = {acc.id: acc for acc in accounts}
        children_map = collections.defaultdict(list)
        for acc in accounts:
            if acc.parent_id and acc.parent_id in account_map:
                children_map[acc.parent_id].append(acc.id)

        agg = gl_qs.values('account_id').annotate(d=Sum('debit'), c=Sum('credit'))
        leaf_debits = {row['account_id']: (row['d'] or decimal.Decimal('0.00')) for row in agg}
        leaf_credits = {row['account_id']: (row['c'] or decimal.Decimal('0.00')) for row in agg}

        # حساب المجاميع التراكمية للمجموعات والأصول والفروع (Rollup)
        memo = {}
        def get_rollup(acc_id):
            if acc_id in memo:
                return memo[acc_id]
            d = leaf_debits.get(acc_id, decimal.Decimal('0.00'))
            c = leaf_credits.get(acc_id, decimal.Decimal('0.00'))
            for child_id in children_map.get(acc_id, []):
                cd, cc = get_rollup(child_id)
                d += cd
                c += cc
            memo[acc_id] = (d, c)
            return d, c

        rows = []
        for acc in accounts:
            d, c = get_rollup(acc.id)
            rows.append({
                'account_id': acc.id,
                'parent_id': acc.parent_id,
                'is_group': acc.is_group,
                'account_number': acc.account_number,
                'account_name': acc.account_name,
                'root_type': acc.root_type,
                'account_type': acc.account_type,
                'currency': acc.currency or 'EGP',
                'has_children': len(children_map.get(acc.id, [])) > 0,
                'children_count': len(children_map.get(acc.id, [])),
                'debit': float(d),
                'credit': float(c),
                'net': float(d - c)
            })

        total_debit = sum(leaf_debits.values(), decimal.Decimal('0.00'))
        total_credit = sum(leaf_credits.values(), decimal.Decimal('0.00'))

        return rows, total_debit, total_credit

    @action(detail=False, methods=['get'], url_path='trial-balance')
    def trial_balance(self, request):
        opco_id = get_request_opco_id(request)
        from_date = request.query_params.get('from_date')
        to_date = request.query_params.get('to_date', datetime.date.today().isoformat())

        accounts_qs = Account.objects.all()
        if opco_id:
            accounts_qs = accounts_qs.filter(opco_id=opco_id)

        gl_qs = GLEntry.objects.filter(is_cancelled=False)
        if opco_id:
            gl_qs = gl_qs.filter(opco_id=opco_id)
        if from_date:
            gl_qs = gl_qs.filter(posting_date__gte=from_date)
        if to_date:
            gl_qs = gl_qs.filter(posting_date__lte=to_date)

        rows, total_debit, total_credit = self._build_account_tree(accounts_qs, gl_qs)

        return Response({
            'from_date': from_date,
            'to_date': to_date,
            'total_debit': float(total_debit),
            'total_credit': float(total_credit),
            'is_balanced': abs(total_debit - total_credit) < decimal.Decimal('0.01'),
            'rows': rows
        })

    @action(detail=False, methods=['get'], url_path='profit-and-loss')
    def profit_and_loss(self, request):
        opco_id = get_request_opco_id(request)
        from_date = request.query_params.get('from_date')
        to_date = request.query_params.get('to_date', datetime.date.today().isoformat())

        accounts_qs = Account.objects.filter(root_type__in=['INCOME', 'EXPENSE'])
        if opco_id:
            accounts_qs = accounts_qs.filter(opco_id=opco_id)

        gl_qs = GLEntry.objects.filter(is_cancelled=False)
        if opco_id:
            gl_qs = gl_qs.filter(opco_id=opco_id)
        if from_date:
            gl_qs = gl_qs.filter(posting_date__gte=from_date)
        if to_date:
            gl_qs = gl_qs.filter(posting_date__lte=to_date)

        rows, _, _ = self._build_account_tree(accounts_qs, gl_qs)

        # حساب الإيرادات والمصروفات وصافي الربح
        total_income = sum(r['credit'] - r['debit'] for r in rows if r['root_type'] == 'INCOME' and not r['has_children'])
        total_expenses = sum(r['debit'] - r['credit'] for r in rows if r['root_type'] == 'EXPENSE' and not r['has_children'])
        net_profit = total_income - total_expenses

        return Response({
            'from_date': from_date,
            'to_date': to_date,
            'total_income': float(total_income),
            'total_expenses': float(total_expenses),
            'net_profit': float(net_profit),
            'rows': rows
        })

    @action(detail=False, methods=['get'], url_path='balance-sheet')
    def balance_sheet(self, request):
        opco_id = get_request_opco_id(request)
        as_of_date = request.query_params.get('as_of_date', datetime.date.today().isoformat())

        accounts_qs = Account.objects.filter(root_type__in=['ASSET', 'LIABILITY', 'EQUITY'])
        if opco_id:
            accounts_qs = accounts_qs.filter(opco_id=opco_id)

        gl_qs = GLEntry.objects.filter(is_cancelled=False, posting_date__lte=as_of_date)
        if opco_id:
            gl_qs = gl_qs.filter(opco_id=opco_id)

        rows, _, _ = self._build_account_tree(accounts_qs, gl_qs)

        total_assets = sum(r['debit'] - r['credit'] for r in rows if r['root_type'] == 'ASSET' and not r['has_children'])
        total_liabilities = sum(r['credit'] - r['debit'] for r in rows if r['root_type'] == 'LIABILITY' and not r['has_children'])
        total_equity = sum(r['credit'] - r['debit'] for r in rows if r['root_type'] == 'EQUITY' and not r['has_children'])

        # أرباح الفترة
        pnl_accs = Account.objects.filter(root_type__in=['INCOME', 'EXPENSE'])
        if opco_id:
            pnl_accs = pnl_accs.filter(opco_id=opco_id)
        pnl_rows, _, _ = self._build_account_tree(pnl_accs, gl_qs)
        inc = sum(r['credit'] - r['debit'] for r in pnl_rows if r['root_type'] == 'INCOME' and not r['has_children'])
        exp = sum(r['debit'] - r['credit'] for r in pnl_rows if r['root_type'] == 'EXPENSE' and not r['has_children'])
        period_profit = inc - exp

        total_equity_with_profit = total_equity + period_profit
        is_balanced = abs(total_assets - (total_liabilities + total_equity_with_profit)) < 0.01

        return Response({
            'as_of_date': as_of_date,
            'total_assets': float(total_assets),
            'total_liabilities': float(total_liabilities),
            'total_equity': float(total_equity_with_profit),
            'period_profit': float(period_profit),
            'is_balanced': is_balanced,
            'rows': rows
        })

    @action(detail=False, methods=['get'], url_path='retail-ecommerce-insights')
    def retail_ecommerce_insights(self, request):
        """
        تحليلات مالية متقدمة للتجزئة والتجارة الإلكترونية:
        1. ربحية القنوات (Channel P&L & Unit Economics)
        2. ربحية الأصناف (Top SKU Profitability)
        3. تسويات الدفع عند الاستلام والمنصات (COD & Marketplace Settlements)
        4. توقعات التدفق النقدي لـ 30 يوماً (30-Day Cash Flow Forecast)
        5. ملخص إقرار ضريبة القيمة المضافة (VAT Return Summary)
        """
        from apps.ecommerce.models import EcommerceOrder, EcommerceOrderLine
        from apps.sales.models import SalesInvoice, SalesOrderLine
        from apps.restaurant_pos.models import POSOrder

        opco_id = get_request_opco_id(request)
        from_date = request.query_params.get('from_date')
        to_date = request.query_params.get('to_date')

        # ── 1. Channel P&L & Unit Economics ──
        ecom_qs = EcommerceOrder.objects.select_related('channel').prefetch_related('lines__material').exclude(
            fulfillment_status__in=['CANCELLED', 'RETURNED']
        )
        if opco_id:
            ecom_qs = ecom_qs.filter(opco_id=opco_id)
        if from_date:
            ecom_qs = ecom_qs.filter(order_date__date__gte=from_date)
        if to_date:
            ecom_qs = ecom_qs.filter(order_date__date__lte=to_date)

        channel_map = {}
        sku_map = {}

        def _add_sku(sku_code, name, qty, rev, cogs):
            key = sku_code or name or 'UNKNOWN'
            if key not in sku_map:
                sku_map[key] = {
                    'sku': sku_code or '-',
                    'name': name or sku_code or 'Item',
                    'units_sold': decimal.Decimal('0.00'),
                    'revenue': decimal.Decimal('0.00'),
                    'cogs': decimal.Decimal('0.00'),
                }
            sku_map[key]['units_sold'] += decimal.Decimal(str(qty or 0))
            sku_map[key]['revenue'] += decimal.Decimal(str(rev or 0))
            sku_map[key]['cogs'] += decimal.Decimal(str(cogs or 0))

        for order in ecom_qs:
            ch_key = f"ECOM_{order.channel_id}"
            if ch_key not in channel_map:
                channel_map[ch_key] = {
                    'channel_name': order.channel.name if order.channel else 'E-Commerce',
                    'platform': order.channel.platform if order.channel else 'ECOMMERCE',
                    'orders_count': 0,
                    'gmv': decimal.Decimal('0.00'),
                    'cogs': decimal.Decimal('0.00'),
                    'commission': decimal.Decimal('0.00'),
                    'shipping': decimal.Decimal('0.00'),
                }
            ch = channel_map[ch_key]
            ch['orders_count'] += 1
            ch['gmv'] += decimal.Decimal(str(order.grand_total or 0))
            ch['commission'] += decimal.Decimal(str(order.platform_commission or 0))
            ch['shipping'] += decimal.Decimal(str(order.shipping_fee or 0))

            for line in order.lines.all():
                qty = decimal.Decimal(str(line.quantity or 0))
                unit_cost = decimal.Decimal(str(getattr(line.material, 'standard_price', 0) or 0)) if line.material else decimal.Decimal('0.00')
                line_cogs = qty * unit_cost
                ch['cogs'] += line_cogs
                _add_sku(
                    line.material.sku if line.material else (line.external_sku or ''),
                    line.material.name if line.material else line.product_name,
                    qty,
                    line.line_total or (qty * decimal.Decimal(str(line.unit_price or 0))),
                    line_cogs,
                )

        # POS Retail Channel
        pos_qs = POSOrder.objects.exclude(status__in=['cancelled', 'refunded']).filter(is_refunded=False)
        if opco_id:
            pos_qs = pos_qs.filter(opco_id=opco_id)
        if from_date:
            pos_qs = pos_qs.filter(created_at__date__gte=from_date)
        if to_date:
            pos_qs = pos_qs.filter(created_at__date__lte=to_date)

        pos_count = pos_qs.count()
        pos_gmv = pos_qs.aggregate(total=Sum('total_amount'))['total'] or decimal.Decimal('0.00')
        if pos_count > 0:
            channel_map['POS_RETAIL'] = {
                'channel_name': 'POS / In-Store Retail',
                'platform': 'POS',
                'orders_count': pos_count,
                'gmv': decimal.Decimal(str(pos_gmv)),
                'cogs': decimal.Decimal('0.00'),
                'commission': decimal.Decimal('0.00'),
                'shipping': decimal.Decimal('0.00'),
            }

        # Direct B2B Sales Invoices
        inv_qs = SalesInvoice.objects.exclude(status='CANCELLED').select_related('sales_order')
        if opco_id:
            inv_qs = inv_qs.filter(opco_id=opco_id)
        if from_date:
            inv_qs = inv_qs.filter(date__gte=from_date)
        if to_date:
            inv_qs = inv_qs.filter(date__lte=to_date)

        inv_count = inv_qs.count()
        inv_gmv = inv_qs.aggregate(total=Sum('total_amount'))['total'] or decimal.Decimal('0.00')
        inv_cogs = decimal.Decimal('0.00')
        so_ids = [i.sales_order_id for i in inv_qs if i.sales_order_id]
        if so_ids:
            for sline in SalesOrderLine.objects.filter(sales_order_id__in=so_ids).select_related('material'):
                qty = decimal.Decimal(str(sline.quantity or 0))
                cost = decimal.Decimal(str(getattr(sline.material, 'standard_price', 0) or 0))
                line_cogs = qty * cost
                inv_cogs += line_cogs
                _add_sku(sline.material.sku, sline.material.name, qty, sline.total, line_cogs)
        if inv_count > 0:
            channel_map['B2B_DIRECT'] = {
                'channel_name': 'Direct Sales / B2B',
                'platform': 'DIRECT',
                'orders_count': inv_count,
                'gmv': decimal.Decimal(str(inv_gmv)),
                'cogs': inv_cogs,
                'commission': decimal.Decimal('0.00'),
                'shipping': decimal.Decimal('0.00'),
            }

        channel_pnl = []
        total_gmv = decimal.Decimal('0.00')
        total_net_profit = decimal.Decimal('0.00')
        for ch in channel_map.values():
            net_profit = ch['gmv'] - ch['cogs'] - ch['commission'] - ch['shipping']
            margin_pct = float((net_profit / ch['gmv']) * 100) if ch['gmv'] > 0 else 0.0
            total_gmv += ch['gmv']
            total_net_profit += net_profit
            channel_pnl.append({
                'channel_name': ch['channel_name'],
                'platform': ch['platform'],
                'orders_count': ch['orders_count'],
                'gmv': float(ch['gmv']),
                'cogs': float(ch['cogs']),
                'commission': float(ch['commission']),
                'shipping': float(ch['shipping']),
                'net_profit': float(net_profit),
                'margin_pct': round(margin_pct, 2),
            })
        channel_pnl.sort(key=lambda x: x['gmv'], reverse=True)
        blended_margin_pct = round(float((total_net_profit / total_gmv) * 100), 2) if total_gmv > 0 else 0.0

        # Top SKUs
        top_skus = []
        for s in sku_map.values():
            net_p = s['revenue'] - s['cogs']
            m_pct = float((net_p / s['revenue']) * 100) if s['revenue'] > 0 else 0.0
            top_skus.append({
                'sku': s['sku'],
                'name': s['name'],
                'units_sold': float(s['units_sold']),
                'revenue': float(s['revenue']),
                'cogs': float(s['cogs']),
                'net_profit': float(net_p),
                'margin_pct': round(m_pct, 2),
            })
        top_skus.sort(key=lambda x: x['net_profit'], reverse=True)
        top_skus = top_skus[:8]

        # ── 2. Pending COD & Marketplace Settlements ──
        pending_cod_qs = EcommerceOrder.objects.select_related('channel').filter(
            is_paid=False
        ).exclude(fulfillment_status__in=['CANCELLED', 'RETURNED'])
        if opco_id:
            pending_cod_qs = pending_cod_qs.filter(opco_id=opco_id)

        pending_settlements = []
        total_pending_cod = decimal.Decimal('0.00')
        for o in pending_cod_qs[:50]:
            net_set = o.net_settlement
            total_pending_cod += net_set
            pending_settlements.append({
                'id': o.id,
                'order_number': o.external_order_number or o.external_order_id,
                'channel_name': o.channel.name if o.channel else 'E-Commerce',
                'platform': o.channel.platform if o.channel else 'ECOMMERCE',
                'customer_name': o.customer_name,
                'payment_method': o.payment_method,
                'fulfillment_status': o.fulfillment_status,
                'grand_total': float(o.grand_total or 0),
                'platform_commission': float(o.platform_commission or 0),
                'net_settlement': float(net_set),
                'order_date': o.order_date.strftime('%Y-%m-%d') if o.order_date else '',
            })

        # ── 3. 30-Day Cash Flow Forecast ──
        cash_accs = Account.objects.filter(account_type__in=['CASH', 'BANK'])
        if opco_id:
            cash_accs = cash_accs.filter(opco_id=opco_id)
        cash_gl = GLEntry.objects.filter(is_cancelled=False, account__in=cash_accs).aggregate(
            d=Sum('debit'), c=Sum('credit')
        )
        current_cash_bank = decimal.Decimal(str(cash_gl['d'] or 0)) - decimal.Decimal(str(cash_gl['c'] or 0))

        unpaid_ar_qs = SalesInvoice.objects.filter(status__in=['UNPAID', 'PARTIAL'])
        if opco_id:
            unpaid_ar_qs = unpaid_ar_qs.filter(opco_id=opco_id)
        ar_agg = unpaid_ar_qs.aggregate(tot=Sum('total_amount'), paid=Sum('paid_amount'))
        expected_ar_inflows = max(decimal.Decimal('0.00'), decimal.Decimal(str(ar_agg['tot'] or 0)) - decimal.Decimal(str(ar_agg['paid'] or 0)))

        unpaid_ap_qs = PurchaseInvoice.objects.filter(status__in=['UNPAID', 'PARTIAL'])
        if opco_id:
            unpaid_ap_qs = unpaid_ap_qs.filter(opco_id=opco_id)
        ap_agg = unpaid_ap_qs.aggregate(tot=Sum('grand_total'), paid=Sum('paid_amount'))
        expected_ap_outflows = max(decimal.Decimal('0.00'), decimal.Decimal(str(ap_agg['tot'] or 0)) - decimal.Decimal(str(ap_agg['paid'] or 0)))

        projected_net_cash = current_cash_bank + total_pending_cod + expected_ar_inflows - expected_ap_outflows

        # ── 4. VAT Return Summary ──
        output_vat_sales = inv_qs.aggregate(t=Sum('tax_amount'))['t'] or decimal.Decimal('0.00')
        output_vat_ecom = ecom_qs.aggregate(t=Sum('tax_amount'))['t'] or decimal.Decimal('0.00')
        total_output_vat = decimal.Decimal(str(output_vat_sales)) + decimal.Decimal(str(output_vat_ecom))

        pi_vat_qs = PurchaseInvoice.objects.exclude(status='CANCELLED')
        if opco_id:
            pi_vat_qs = pi_vat_qs.filter(opco_id=opco_id)
        if from_date:
            pi_vat_qs = pi_vat_qs.filter(posting_date__gte=from_date)
        if to_date:
            pi_vat_qs = pi_vat_qs.filter(posting_date__lte=to_date)
        input_vat_purchases = decimal.Decimal(str(pi_vat_qs.aggregate(t=Sum('tax_amount'))['t'] or 0))
        net_vat_payable = total_output_vat - input_vat_purchases

        return Response({
            'kpis': {
                'total_gmv': float(total_gmv),
                'total_net_profit': float(total_net_profit),
                'blended_margin_pct': blended_margin_pct,
                'pending_cod_total': float(total_pending_cod),
                'pending_cod_count': len(pending_settlements),
                'projected_30d_cash': float(projected_net_cash),
                'net_vat_payable': float(net_vat_payable),
            },
            'channel_pnl': channel_pnl,
            'top_skus': top_skus,
            'pending_settlements': pending_settlements,
            'cash_flow_forecast': {
                'current_cash_bank': float(current_cash_bank),
                'expected_cod_inflows': float(total_pending_cod),
                'expected_ar_inflows': float(expected_ar_inflows),
                'expected_ap_outflows': float(expected_ap_outflows),
                'projected_net_cash': float(projected_net_cash),
            },
            'vat_summary': {
                'output_vat_sales': float(output_vat_sales),
                'output_vat_ecommerce': float(output_vat_ecom),
                'total_output_vat': float(total_output_vat),
                'input_vat_purchases': float(input_vat_purchases),
                'net_vat_payable': float(net_vat_payable),
            },
        })

    @action(detail=False, methods=['post'], url_path='settle-cod')
    def settle_cod(self, request):
        """
        تسوية دفعات COD أو منصات التجارة الإلكترونية وترحيل قيد آلي متوازن في الأستاذ العام:
        مدين البنك (الصافي) + مدين مصروف العمولات (إن وجد) -> دائن المبيعات / العملاء (الإجمالي)
        """
        from apps.ecommerce.models import EcommerceOrder

        opco_id = get_request_opco_id(request)
        order_ids = request.data.get('order_ids') or []
        single_id = request.data.get('order_id')
        if single_id and single_id not in order_ids:
            order_ids.append(single_id)

        if not order_ids:
            return Response({'error': 'يرجى تحديد طلب واحد على الأقل للتسوية / Please provide order_id or order_ids.'}, status=400)

        qs = EcommerceOrder.objects.select_related('channel', 'opco').filter(id__in=order_ids, is_paid=False)
        if opco_id:
            qs = qs.filter(opco_id=opco_id)

        orders = list(qs)
        if not orders:
            return Response({'error': 'لا توجد طلبات غير مسواة مطابقة / No unsettled orders found.'}, status=404)

        total_net = decimal.Decimal('0.00')
        total_comm = decimal.Decimal('0.00')
        gl_posted = False
        today = datetime.date.today()

        with transaction.atomic():
            for order in orders:
                grand_total = decimal.Decimal(str(order.grand_total or 0))
                commission = decimal.Decimal(str(order.platform_commission or 0))
                net_amount = max(decimal.Decimal('0.00'), grand_total - commission)

                order.is_paid = True
                order.save(update_fields=['is_paid', 'updated_at'])

                total_net += net_amount
                total_comm += commission

                bank_acc = (
                    Account.objects.filter(opco=order.opco, account_type='BANK', is_group=False).first()
                    or Account.objects.filter(opco=order.opco, account_type='CASH', is_group=False).first()
                )
                credit_acc = (
                    Account.objects.filter(opco=order.opco, account_type='INCOME_ACCOUNT', is_group=False).first()
                    or Account.objects.filter(opco=order.opco, account_type='RECEIVABLE', is_group=False).first()
                )
                comm_acc = (
                    Account.objects.filter(opco=order.opco, account_type='EXPENSE_ACCOUNT', is_group=False).first()
                )

                if bank_acc and credit_acc and grand_total > 0:
                    voucher_no = f"COD-{order.external_order_number or order.external_order_id}"
                    # 1. Debit Bank/Cash with net settlement
                    if net_amount > 0:
                        GLEntry.objects.create(
                            opco=order.opco,
                            posting_date=today,
                            account=bank_acc,
                            party_type='CUSTOMER',
                            party_name=order.customer_name or 'E-Commerce Customer',
                            debit=net_amount,
                            credit=decimal.Decimal('0.00'),
                            voucher_type='COD Settlement',
                            voucher_no=voucher_no,
                            remarks=f"COD/Marketplace Settlement ({order.channel.name if order.channel else 'E-Com'}) #{voucher_no}",
                        )
                        bank_acc.recalculate_balance()

                    # 2. Debit Commission Expense (if applicable)
                    if commission > 0 and comm_acc:
                        GLEntry.objects.create(
                            opco=order.opco,
                            posting_date=today,
                            account=comm_acc,
                            party_type='NONE',
                            party_name=order.channel.name if order.channel else 'Marketplace',
                            debit=commission,
                            credit=decimal.Decimal('0.00'),
                            voucher_type='COD Settlement',
                            voucher_no=voucher_no,
                            remarks=f"Platform Commission ({order.channel.name if order.channel else 'E-Com'}) #{voucher_no}",
                        )
                        comm_acc.recalculate_balance()
                        credit_amount = net_amount + commission
                    else:
                        credit_amount = net_amount

                    # 3. Credit Revenue / Receivable with balanced total
                    if credit_amount > 0:
                        GLEntry.objects.create(
                            opco=order.opco,
                            posting_date=today,
                            account=credit_acc,
                            party_type='CUSTOMER',
                            party_name=order.customer_name or 'E-Commerce Customer',
                            debit=decimal.Decimal('0.00'),
                            credit=credit_amount,
                            voucher_type='COD Settlement',
                            voucher_no=voucher_no,
                            remarks=f"Settlement Revenue/AR for #{voucher_no}",
                        )
                        credit_acc.recalculate_balance()
                        gl_posted = True

        return Response({
            'settled_count': len(orders),
            'total_net_settled': float(total_net),
            'total_commission': float(total_comm),
            'gl_posted': gl_posted,
            'message': f"تمت تسوية {len(orders)} طلب(ات) بنجاح وترحيل القيد المحاسبي." if gl_posted else f"تمت تسوية {len(orders)} طلب(ات) بنجاح.",
        })


