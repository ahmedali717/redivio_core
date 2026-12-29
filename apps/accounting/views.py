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
        if not opco_id or opco_id == -1:
            return qs.none()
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
        if not opco_id or opco_id == -1:
            return qs.none()
        return qs.filter(opco_id=opco_id)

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
        if not opco_id or opco_id == -1:
            return qs.none()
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
        if not opco_id or opco_id == -1:
            return qs.none()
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
        if not opco_id or opco_id == -1:
            return qs.none()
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
        """ERP-111: Cancel purchase bill, post balanced GL reversal (without double-cancelling), and restore vendor balance."""
        pi = self.get_object()
        if pi.status == 'CANCELLED':
            return Response({"error": "This purchase bill is already cancelled."}, status=status.HTTP_400_BAD_REQUEST)
        if pi.paid_amount and decimal.Decimal(str(pi.paid_amount)) > 0:
            return Response(
                {"error": "Cannot cancel a purchase bill that has recorded payments. Cancel the payment entry first."},
                status=status.HTTP_400_BAD_REQUEST
            )

        with transaction.atomic():
            # 1. Post balanced reversal GL entries (keep original entries active so Original + Reversal = 0.00)
            rev_voucher_no = f"REV-{pi.invoice_number}"
            if not GLEntry.objects.filter(opco=pi.opco, voucher_no=rev_voucher_no).exists():
                original_gls = list(GLEntry.objects.filter(
                    opco=pi.opco,
                    voucher_no=pi.invoice_number,
                    is_cancelled=False
                ).select_related('account'))
                affected_accounts = set()
                for gl in original_gls:
                    GLEntry.objects.create(
                        opco=gl.opco,
                        posting_date=datetime.date.today(),
                        account=gl.account,
                        party_type=gl.party_type,
                        party_id=gl.party_id,
                        party_name=gl.party_name,
                        debit=gl.credit,
                        credit=gl.debit,
                        voucher_type='Purchase Invoice Reversal',
                        voucher_no=rev_voucher_no,
                        remarks=f"Reversal of cancelled bill {pi.invoice_number}"
                    )
                    affected_accounts.add(gl.account)
                for acc in affected_accounts:
                    acc.recalculate_balance()

            # 2. Restore vendor balance using exact Decimal arithmetic
            if hasattr(pi.vendor, 'balance') and pi.vendor.balance is not None:
                pi.vendor.balance = decimal.Decimal(str(pi.vendor.balance)) - decimal.Decimal(str(pi.grand_total or 0))
                pi.vendor.save(update_fields=['balance'])

            # 3. Mark bill as CANCELLED
            pi.status = 'CANCELLED'
            pi.docstatus = 2
            if not pi.extra_data:
                pi.extra_data = {}
            pi.extra_data['cancelled_at'] = datetime.datetime.now().isoformat()
            pi.save(update_fields=['status', 'docstatus', 'extra_data'])

            return Response({
                "message": f"Purchase bill {pi.invoice_number} cancelled and GL entries reversed cleanly.",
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
        if not opco_id or opco_id == -1:
            return qs.none()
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
            # ERP-67: Match both 'Payment Entry' (with space) and legacy 'PaymentEntry'
            GLEntry.objects.filter(
                voucher_type__in=['Payment Entry', 'PaymentEntry'],
                voucher_no=entry.entry_number
            ).delete()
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
            for sline in SalesOrderLine.objects.filter(so_id__in=so_ids).select_related('material'):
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

        # ── 5. Key Financial Performance Indicators (CFO Ratios & Metrics) ──
        gl_base = GLEntry.objects.filter(is_cancelled=False)
        if opco_id:
            gl_base = gl_base.filter(opco_id=opco_id)
        gl_period = gl_base
        if from_date:
            gl_period = gl_period.filter(posting_date__gte=from_date)
        if to_date:
            gl_period = gl_period.filter(posting_date__lte=to_date)

        def _gl_net(qs, root_types=None, acc_types=None, exclude_acc_types=None, normal='DEBIT'):
            q = qs
            if root_types:
                q = q.filter(account__root_type__in=root_types)
            if acc_types:
                q = q.filter(account__account_type__in=acc_types)
            if exclude_acc_types:
                q = q.exclude(account__account_type__in=exclude_acc_types)
            agg = q.aggregate(d=Sum('debit'), c=Sum('credit'))
            d = decimal.Decimal(str(agg['d'] or 0))
            c = decimal.Decimal(str(agg['c'] or 0))
            return (d - c) if normal == 'DEBIT' else (c - d)

        gl_revenue = _gl_net(gl_period, root_types=['INCOME'], normal='CREDIT')
        gl_cogs = _gl_net(gl_period, acc_types=['COST_OF_GOODS_SOLD'], normal='DEBIT')
        gl_opex = _gl_net(gl_period, root_types=['EXPENSE'], exclude_acc_types=['COST_OF_GOODS_SOLD'], normal='DEBIT')
        gl_gross_profit = gl_revenue - gl_cogs
        gl_net_profit = gl_revenue - gl_cogs - gl_opex

        # ERP-146: Compute mathematically consistent margins, positive stock valuation, and <=100% collection rate
        effective_rev = gl_revenue if gl_revenue > 0 else total_gmv
        eff_gross_profit = (effective_rev - gl_cogs) if gl_revenue > 0 else (total_gmv - (total_gmv - total_net_profit))
        eff_net_profit = (eff_gross_profit - gl_opex) if gl_revenue > 0 else (eff_gross_profit - gl_opex)
        if gl_revenue > 0:
            gross_margin_pct = round(float((gl_gross_profit / gl_revenue) * 100), 1)
            net_margin_pct = round(float((gl_net_profit / gl_revenue) * 100), 1)
            report_gross_profit = gl_gross_profit
            report_net_profit = gl_net_profit
        elif effective_rev > 0:
            report_gross_profit = (effective_rev - gl_cogs) if gl_cogs > 0 else total_net_profit
            report_net_profit = report_gross_profit - gl_opex
            gross_margin_pct = round(float((report_gross_profit / effective_rev) * 100), 1)
            net_margin_pct = round(float((report_net_profit / effective_rev) * 100), 1)
        else:
            report_gross_profit = gl_gross_profit
            report_net_profit = gl_net_profit
            gross_margin_pct = 0.0
            net_margin_pct = 0.0
        expense_ratio_pct = round(float((gl_opex / effective_rev) * 100), 1) if effective_rev > 0 else 0.0

        # Liquidity & Solvency (Balance-sheet based, with WMS StockQuant fallback when GL stock is negative)
        stock_val = _gl_net(gl_base, acc_types=['STOCK'], normal='DEBIT')
        if stock_val <= 0:
            try:
                from apps.wms.models import StockQuant
                from django.db.models import F as _F
                wms_qs = StockQuant.objects.filter(quantity__gt=0)
                if opco_id:
                    wms_qs = wms_qs.filter(opco_id=opco_id)
                wms_val = wms_qs.annotate(v=_F('quantity') * _F('material__standard_price')).aggregate(t=Sum('v'))['t'] or decimal.Decimal('0.00')
                stock_val = max(decimal.Decimal('0.00'), decimal.Decimal(str(wms_val)).quantize(decimal.Decimal('0.01')))
            except Exception:
                stock_val = decimal.Decimal('0.00')
        current_assets = max(decimal.Decimal('0.00'), current_cash_bank) + expected_ar_inflows + total_pending_cod + max(decimal.Decimal('0.00'), stock_val)
        current_liabilities = _gl_net(gl_base, root_types=['LIABILITY'], normal='CREDIT')
        if current_liabilities <= 0:
            current_liabilities = expected_ap_outflows
        current_ratio = round(float(current_assets / current_liabilities), 2) if current_liabilities > 0 else (9.99 if current_assets > 0 else 0.0)

        total_equity = _gl_net(gl_base, root_types=['EQUITY'], normal='CREDIT') + report_net_profit
        debt_to_equity = round(float(current_liabilities / total_equity), 2) if total_equity > 0 else 0.0

        # Collection Rate (capped at 100% per invoice, excluding cancelled) & Average Order Value (AOV)
        active_invs = inv_qs.exclude(status__in=['CANCELLED', 'cancelled'])
        tot_billed = decimal.Decimal('0.00')
        tot_collected = decimal.Decimal('0.00')
        for inv_row in active_invs.values('total_amount', 'paid_amount'):
            amt = max(decimal.Decimal('0.00'), decimal.Decimal(str(inv_row['total_amount'] or 0)))
            paid = max(decimal.Decimal('0.00'), min(amt, decimal.Decimal(str(inv_row['paid_amount'] or 0))))
            tot_billed += amt
            tot_collected += paid
        collection_rate_pct = min(100.0, round(float((tot_collected / tot_billed) * 100), 1)) if tot_billed > 0 else 100.0

        total_orders_count = sum(ch['orders_count'] for ch in channel_pnl)
        avg_order_value = round(float(total_gmv / total_orders_count), 2) if total_orders_count > 0 else 0.0

        return Response({
            'kpis': {
                'total_gmv': float(total_gmv),
                # ERP-146: Align Net Profit with GL-based report_net_profit so Finance KPIs never contradict each other
                'total_net_profit': float(report_net_profit),
                'blended_margin_pct': net_margin_pct if effective_rev > 0 else blended_margin_pct,
                'pending_cod_total': float(total_pending_cod),
                'pending_cod_count': len(pending_settlements),
                'projected_30d_cash': float(projected_net_cash),
                'net_vat_payable': float(net_vat_payable),
            },
            'financial_kpis': {
                'revenue': float(effective_rev),
                'cogs': float(gl_cogs),
                'gross_profit': float(report_gross_profit),
                'operating_expenses': float(gl_opex),
                'net_profit': float(report_net_profit),
                'gross_margin_pct': gross_margin_pct,
                'net_margin_pct': net_margin_pct,
                'expense_ratio_pct': expense_ratio_pct,
                'current_ratio': current_ratio,
                'debt_to_equity': debt_to_equity,
                'quick_cash_balance': float(current_cash_bank),
                'inventory_value': float(stock_val),
                'collection_rate_pct': collection_rate_pct,
                'total_orders': total_orders_count,
                'avg_order_value': avg_order_value,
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

    @action(detail=False, methods=['get'], url_path='finance-hub')
    def finance_hub(self, request):
        """
        لوحة التحكم المالية الشاملة لصاحب العمل (مستوحاة من Xero / QuickBooks / Daftra):
        - الخزن والبنوك والمحافظ (أرصدة لحظية منفصلة وإجمالي السيولة)
        - المبيعات، التكاليف (COGS)، المصروفات التشغيلية، وصافي الربح
        - توزيع أهم المصروفات
        - المستحقات (العملاء)، الالتزامات (الموردون)، وعهد الموظفين المفتوحة
        - آخر الحركات المالية + قوائم الحسابات الجاهزة للربط التلقائي
        """
        from apps.sales.models import SalesInvoice

        opco_id = get_request_opco_id(request)
        period = (request.query_params.get('period') or 'all').lower()
        today = datetime.date.today()

        from_date = None
        if period == 'this_month':
            from_date = today.replace(day=1)
        elif period == 'this_quarter':
            q_month = ((today.month - 1) // 3) * 3 + 1
            from_date = today.replace(month=q_month, day=1)
        elif period == 'this_year':
            from_date = today.replace(month=1, day=1)

        accounts_qs = Account.objects.filter(is_active=True, is_group=False)
        if opco_id:
            accounts_qs = accounts_qs.filter(opco_id=opco_id)

        all_gl = GLEntry.objects.filter(is_cancelled=False)
        if opco_id:
            all_gl = all_gl.filter(opco_id=opco_id)

        period_gl = all_gl.filter(posting_date__gte=from_date) if from_date else all_gl

        # Pre-aggregate all-time balances per account
        all_agg = {
            row['account_id']: (
                decimal.Decimal(str(row['d'] or 0)),
                decimal.Decimal(str(row['c'] or 0)),
            )
            for row in all_gl.values('account_id').annotate(d=Sum('debit'), c=Sum('credit'))
        }
        period_agg = {
            row['account_id']: (
                decimal.Decimal(str(row['d'] or 0)),
                decimal.Decimal(str(row['c'] or 0)),
            )
            for row in period_gl.values('account_id').annotate(d=Sum('debit'), c=Sum('credit'))
        }

        treasury_accounts = []
        total_cash = decimal.Decimal('0.00')
        total_bank = decimal.Decimal('0.00')

        revenue = decimal.Decimal('0.00')
        cogs = decimal.Decimal('0.00')
        expenses = decimal.Decimal('0.00')
        open_custody = decimal.Decimal('0.00')

        expense_breakdown = []
        expense_accounts_list = []
        income_accounts_list = []
        custody_accounts_list = []

        for acc in accounts_qs:
            all_d, all_c = all_agg.get(acc.id, (decimal.Decimal('0.00'), decimal.Decimal('0.00')))
            p_d, p_c = period_agg.get(acc.id, (decimal.Decimal('0.00'), decimal.Decimal('0.00')))

            live_bal = (all_d - all_c) if acc.root_type in ['ASSET', 'EXPENSE'] else (all_c - all_d)

            # 1. Safes & Banks (Treasury)
            if acc.account_type in ['CASH', 'BANK']:
                if acc.account_type == 'CASH':
                    total_cash += live_bal
                else:
                    total_bank += live_bal
                treasury_accounts.append({
                    'id': acc.id,
                    'account_number': acc.account_number,
                    'account_name': acc.account_name,
                    'account_type': acc.account_type,
                    'balance': float(live_bal),
                    'period_inflow': float(p_d),
                    'period_outflow': float(p_c),
                })

            # 2. P&L (Period)
            if acc.root_type == 'INCOME':
                inc_amt = p_c - p_d
                revenue += inc_amt
                income_accounts_list.append({
                    'id': acc.id,
                    'account_number': acc.account_number,
                    'account_name': acc.account_name,
                })
            elif acc.root_type == 'EXPENSE':
                exp_amt = p_d - p_c
                if acc.account_type == 'COST_OF_GOODS_SOLD':
                    cogs += exp_amt
                else:
                    expenses += exp_amt
                    if exp_amt > 0:
                        expense_breakdown.append({
                            'account_id': acc.id,
                            'account_name': acc.account_name,
                            'amount': float(exp_amt),
                        })
                expense_accounts_list.append({
                    'id': acc.id,
                    'account_number': acc.account_number,
                    'account_name': acc.account_name,
                    'account_type': acc.account_type,
                })

            # 3. Employee Custody / Advances
            name_lower = (acc.account_name or '').lower()
            if (acc.account_number or '').startswith('114') or 'عهد' in name_lower or 'custody' in name_lower or 'advance' in name_lower:
                open_custody += live_bal
                custody_accounts_list.append({
                    'id': acc.id,
                    'account_number': acc.account_number,
                    'account_name': acc.account_name,
                    'balance': float(live_bal),
                })

        gross_profit = revenue - cogs
        net_profit = revenue - cogs - expenses
        profit_margin_pct = round(float((net_profit / revenue) * 100), 1) if revenue > 0 else 0.0

        expense_breakdown.sort(key=lambda x: x['amount'], reverse=True)
        total_exp_float = float(expenses) if expenses > 0 else 1.0
        for item in expense_breakdown:
            item['pct'] = round((item['amount'] / total_exp_float) * 100, 1)
        expense_breakdown = expense_breakdown[:5]

        # Receivables & Payables
        unpaid_ar_qs = SalesInvoice.objects.filter(status__in=['UNPAID', 'PARTIAL'])
        unpaid_ap_qs = PurchaseInvoice.objects.filter(status__in=['UNPAID', 'PARTIAL'])
        if opco_id:
            unpaid_ar_qs = unpaid_ar_qs.filter(opco_id=opco_id)
            unpaid_ap_qs = unpaid_ap_qs.filter(opco_id=opco_id)
        ar_agg = unpaid_ar_qs.aggregate(tot=Sum('total_amount'), paid=Sum('paid_amount'))
        ap_agg = unpaid_ap_qs.aggregate(tot=Sum('grand_total'), paid=Sum('paid_amount'))
        receivables = max(decimal.Decimal('0.00'), decimal.Decimal(str(ar_agg['tot'] or 0)) - decimal.Decimal(str(ar_agg['paid'] or 0)))
        payables = max(decimal.Decimal('0.00'), decimal.Decimal(str(ap_agg['tot'] or 0)) - decimal.Decimal(str(ap_agg['paid'] or 0)))

        # Recent Movements (last 10 distinct vouchers affecting treasury or expenses)
        recent_qs = all_gl.select_related('account').order_by('-posting_date', '-id')[:40]
        seen_vouchers = set()
        recent_transactions = []
        for g in recent_qs:
            v_key = (g.voucher_type, g.voucher_no)
            if v_key in seen_vouchers:
                continue
            seen_vouchers.add(v_key)
            amt = g.debit if g.debit > 0 else g.credit
            direction = 'IN' if (g.account.account_type in ['CASH', 'BANK'] and g.debit > 0) else (
                'OUT' if (g.account.account_type in ['CASH', 'BANK'] and g.credit > 0) else 'ENTRY'
            )
            recent_transactions.append({
                'id': g.id,
                'date': g.posting_date.isoformat() if g.posting_date else '',
                'voucher_type': g.voucher_type,
                'voucher_no': g.voucher_no,
                'account_name': g.account.account_name,
                'party_name': g.party_name or '',
                'remarks': g.remarks or g.voucher_no,
                'amount': float(amt),
                'direction': direction,
            })
            if len(recent_transactions) >= 10:
                break

        return Response({
            'period': period,
            'treasury': {
                'total_liquidity': float(total_cash + total_bank),
                'total_cash': float(total_cash),
                'total_bank': float(total_bank),
                'accounts': treasury_accounts,
            },
            'pnl': {
                'revenue': float(revenue),
                'cogs': float(cogs),
                'gross_profit': float(gross_profit),
                'expenses': float(expenses),
                'net_profit': float(net_profit),
                'profit_margin_pct': profit_margin_pct,
                'expense_breakdown': expense_breakdown,
            },
            'balances': {
                'receivables': float(receivables),
                'payables': float(payables),
                'open_custody': float(open_custody),
            },
            'recent_transactions': recent_transactions,
            'expense_accounts': expense_accounts_list,
            'income_accounts': income_accounts_list,
            'custody_accounts': custody_accounts_list,
        })

    @action(detail=False, methods=['post'], url_path='quick-transaction')
    def quick_transaction(self, request):
        """
        تسجيل حركة مالية سريعة لصاحب العمل بدون تعقيد القيود المحاسبية (مدين/دائن تلقائي):
        - EXPENSE: تسجيل مصروف (إيجار، كهرباء، رواتب، إعلانات...)
        - RECEIVE: قبض / تحصيل من عميل أو إيراد آخر
        - PAY_VENDOR: سداد لمورد
        - TRANSFER: تحويل بين الخزن والبنوك
        - CUSTODY_GIVE: صرف عهدة لموظف
        - CUSTODY_SETTLE: تسوية عهدة موظف (مصروف أو رد نقدية)
        """
        from apps.core.models import OpCo

        opco_id = get_request_opco_id(request)
        opco = OpCo.objects.filter(id=opco_id).first() if opco_id else OpCo.objects.first()
        if not opco:
            return Response({'error': 'لم يتم تحديد المنشأة / Company not found.'}, status=400)

        tx_type = (request.data.get('tx_type') or '').upper()
        try:
            amount = decimal.Decimal(str(request.data.get('amount') or 0))
        except Exception:
            amount = decimal.Decimal('0')

        if amount <= 0:
            return Response({'error': 'المبلغ يجب أن يكون أكبر من صفر / Amount must be greater than zero.'}, status=400)

        posting_date_str = request.data.get('date') or datetime.date.today().isoformat()
        try:
            posting_date = datetime.date.fromisoformat(posting_date_str)
        except ValueError:
            return Response({'error': 'Invalid date format. / صيغة التاريخ غير صالحة.'}, status=400)
        # ERP-130: Reject future dates
        if posting_date > datetime.date.today():
            return Response({'error': 'Transaction date cannot be in the future. / لا يمكن تسجيل حركة بتاريخ مستقبلي.'}, status=400)

        description = (request.data.get('description') or '').strip()
        party_name = (request.data.get('party_name') or '').strip()
        treasury_id = request.data.get('treasury_account_id')
        counter_id = request.data.get('counter_account_id')

        def _get_treasury(acc_id=None):
            if acc_id:
                acc = Account.objects.filter(opco=opco, id=acc_id, is_group=False).first()
                if acc:
                    return acc
            return (
                Account.objects.filter(opco=opco, account_type='CASH', is_group=False).first()
                or Account.objects.filter(opco=opco, account_type='BANK', is_group=False).first()
            )

        def _get_or_create_custody():
            acc = Account.objects.filter(opco=opco, is_group=False).filter(
                Q(account_number__startswith='114') | Q(account_name__icontains='عهد') | Q(account_name__icontains='Custody')
            ).first()
            if acc:
                return acc
            parent = Account.objects.filter(opco=opco, root_type='ASSET', is_group=True).first()
            acc, _ = Account.objects.get_or_create(
                opco=opco,
                account_number='1141',
                defaults={
                    'account_name': 'عهد وسلف الموظفين (Employee Custody)',
                    'root_type': 'ASSET',
                    'account_type': 'OTHER',
                    'parent': parent,
                    'is_group': False,
                    'currency': opco.currency or 'EGP',
                }
            )
            return acc

        debit_acc = None
        credit_acc = None
        voucher_type = 'Quick Entry'
        party_type = 'NONE'

        if tx_type == 'EXPENSE':
            credit_acc = _get_treasury(treasury_id)
            # ERP-130: Uncategorized expense defaults to Miscellaneous Expenses (5540), never Salaries (5211)
            debit_acc = (
                Account.objects.filter(opco=opco, id=counter_id, is_group=False).first()
                if counter_id else (
                    Account.objects.filter(opco=opco, account_number='5540', is_group=False).first()
                    or Account.objects.filter(opco=opco, root_type='EXPENSE', is_group=False).exclude(account_type='COST_OF_GOODS_SOLD').exclude(account_number='5211').first()
                    or Account.objects.filter(opco=opco, root_type='EXPENSE', is_group=False).exclude(account_type='COST_OF_GOODS_SOLD').first()
                )
            )
            voucher_type = 'Quick Expense'
            default_remark = f"مصروف: {description or (debit_acc.account_name if debit_acc else '')}"
            # ERP-130: Check available treasury balance before recording expense
            if credit_acc:
                agg = GLEntry.objects.filter(opco=opco, account=credit_acc, is_cancelled=False).aggregate(d=Sum('debit'), c=Sum('credit'))
                avail_bal = decimal.Decimal(str(agg['d'] or 0)) - decimal.Decimal(str(agg['c'] or 0))
                if amount > avail_bal:
                    return Response({
                        'error': f"Insufficient balance in '{credit_acc.account_name}': available {avail_bal:.2f}, requested {amount:.2f}. / رصيد الخزينة غير كافٍ: المتاح {avail_bal:.2f}."
                    }, status=400)

        elif tx_type == 'RECEIVE':
            debit_acc = _get_treasury(treasury_id)
            credit_acc = (
                Account.objects.filter(opco=opco, id=counter_id, is_group=False).first()
                if counter_id else (
                    Account.objects.filter(opco=opco, account_type='RECEIVABLE', is_group=False).first()
                    or Account.objects.filter(opco=opco, root_type='INCOME', is_group=False).first()
                )
            )
            voucher_type = 'Cash Receipt'
            party_type = 'CUSTOMER' if party_name else 'NONE'
            default_remark = f"قبض / تحصيل: {description or party_name}"

        elif tx_type == 'PAY_VENDOR':
            credit_acc = _get_treasury(treasury_id)
            debit_acc = (
                Account.objects.filter(opco=opco, id=counter_id, is_group=False).first()
                if counter_id else Account.objects.filter(opco=opco, account_type='PAYABLE', is_group=False).first()
            )
            voucher_type = 'Vendor Payment'
            party_type = 'VENDOR' if party_name else 'NONE'
            default_remark = f"سداد مورد: {party_name or description}"

        elif tx_type == 'TRANSFER':
            credit_acc = _get_treasury(treasury_id)
            debit_acc = Account.objects.filter(opco=opco, id=counter_id, is_group=False).first()
            if not debit_acc or not credit_acc or debit_acc.id == credit_acc.id:
                return Response({'error': 'يرجى اختيار حسابين مختلفين للتحويل / Please select two different treasury accounts.'}, status=400)
            voucher_type = 'Treasury Transfer'
            default_remark = f"تحويل من {credit_acc.account_name} إلى {debit_acc.account_name}"

        elif tx_type == 'CUSTODY_GIVE':
            credit_acc = _get_treasury(treasury_id)
            debit_acc = _get_or_create_custody()
            voucher_type = 'Employee Custody'
            party_type = 'EMPLOYEE'
            default_remark = f"صرف عهدة للموظف: {party_name or description}"

        elif tx_type == 'CUSTODY_SETTLE':
            credit_acc = _get_or_create_custody()
            debit_acc = (
                Account.objects.filter(opco=opco, id=counter_id, is_group=False).first()
                if counter_id else _get_treasury(treasury_id)
            )
            voucher_type = 'Custody Settlement'
            party_type = 'EMPLOYEE'
            default_remark = f"تسوية عهدة الموظف: {party_name or description}"

        else:
            return Response({'error': 'نوع الحركة غير مدعوم / Unsupported transaction type.'}, status=400)

        if not debit_acc or not credit_acc:
            return Response({'error': 'يرجى تأسيس دليل الحسابات أولاً أو اختيار الحساب المناسب / Required accounts not found.'}, status=400)

        remark = description or default_remark

        with transaction.atomic():
            jv = JournalEntry.objects.create(
                opco=opco,
                posting_date=posting_date,
                entry_type='CASH_ENTRY' if credit_acc.account_type == 'CASH' or debit_acc.account_type == 'CASH' else 'BANK_ENTRY',
                user_remark=remark,
                created_by=request.user if request.user.is_authenticated else None,
            )
            JournalEntryLine.objects.create(
                journal_entry=jv,
                account=debit_acc,
                party_type=party_type,
                party_name=party_name,
                debit=amount,
                credit=decimal.Decimal('0.00'),
                remark=remark,
            )
            JournalEntryLine.objects.create(
                journal_entry=jv,
                account=credit_acc,
                party_type=party_type,
                party_name=party_name,
                debit=decimal.Decimal('0.00'),
                credit=amount,
                remark=remark,
            )
            jv.submit_and_post()

        return Response({
            'entry_number': jv.entry_number,
            'voucher_type': voucher_type,
            'amount': float(amount),
            'debit_account': debit_acc.account_name,
            'credit_account': credit_acc.account_name,
            'message': f"تم تسجيل الحركة وترحيل القيد {jv.entry_number} بنجاح.",
        }, status=201)

    @action(detail=False, methods=['post'], url_path='create-treasury')
    def create_treasury(self, request):
        """إنشاء خزينة أو حساب بنكي أو محفظة إلكترونية جديدة برقم حساب تلقائي ورصيد افتتاحي اختياري"""
        from apps.core.models import OpCo

        opco_id = get_request_opco_id(request)
        opco = OpCo.objects.filter(id=opco_id).first() if opco_id else OpCo.objects.first()
        if not opco:
            return Response({'error': 'لم يتم تحديد المنشأة / Company not found.'}, status=400)

        name = (request.data.get('name') or '').strip()
        treasury_type = (request.data.get('treasury_type') or 'CASH').upper()
        if treasury_type not in ('CASH', 'BANK'):
            treasury_type = 'CASH'
        if not name:
            return Response({'error': 'يرجى إدخال اسم الخزينة أو البنك / Please enter a name.'}, status=400)
        # ERP-130: Reject duplicate treasury names in the same company
        if Account.objects.filter(opco=opco, account_type__in=['CASH', 'BANK'], account_name__iexact=name).exists():
            return Response({'error': f"A safe or bank named '{name}' already exists. / توجد خزينة أو بنك بنفس الاسم '{name}' بالفعل."}, status=400)

        try:
            opening_balance = decimal.Decimal(str(request.data.get('opening_balance') or 0))
        except Exception:
            opening_balance = decimal.Decimal('0.00')

        # Auto-generate next sequential code under 111x
        existing_nums = set(Account.objects.filter(opco=opco).values_list('account_number', flat=True))
        code_int = 1113
        while str(code_int) in existing_nums:
            code_int += 1
        account_number = str(code_int)

        parent = (
            Account.objects.filter(opco=opco, root_type='ASSET', is_group=True, account_number='1110').first()
            or Account.objects.filter(opco=opco, root_type='ASSET', is_group=True).first()
        )

        with transaction.atomic():
            acc = Account.objects.create(
                opco=opco,
                account_number=account_number,
                account_name=name,
                root_type='ASSET',
                account_type=treasury_type,
                parent=parent,
                is_group=False,
                currency=opco.currency or 'EGP',
            )

            if opening_balance > 0:
                equity_acc = (
                    Account.objects.filter(opco=opco, root_type='EQUITY', is_group=False).first()
                    or Account.objects.filter(opco=opco, root_type='INCOME', is_group=False).first()
                )
                if equity_acc:
                    jv = JournalEntry.objects.create(
                        opco=opco,
                        posting_date=datetime.date.today(),
                        entry_type='OPENING_ENTRY',
                        user_remark=f"رصيد افتتاحي: {name}",
                        created_by=request.user if request.user.is_authenticated else None,
                    )
                    JournalEntryLine.objects.create(journal_entry=jv, account=acc, debit=opening_balance, credit=decimal.Decimal('0.00'), remark=f"رصيد افتتاحي - {name}")
                    JournalEntryLine.objects.create(journal_entry=jv, account=equity_acc, debit=decimal.Decimal('0.00'), credit=opening_balance, remark=f"مقابل رصيد افتتاحي - {name}")
                    jv.submit_and_post()

        return Response({
            'id': acc.id,
            'account_number': acc.account_number,
            'account_name': acc.account_name,
            'account_type': acc.account_type,
            'balance': float(acc.balance),
            'message': f"تمت إضافة {name} بنجاح.",
        }, status=201)



