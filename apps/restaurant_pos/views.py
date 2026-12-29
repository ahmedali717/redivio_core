from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import POSOrder, POSSession, POSCashTransaction, Recipe, RestaurantFloor, RestaurantTable, POSTerminal, PromoCode
from .serializers import POSOrderSerializer, RestaurantFloorSerializer, RestaurantTableSerializer, POSTerminalSerializer, PromoCodeSerializer
from django.utils import timezone

def check_terminal_permission(user, terminal_id, language_code='en'):
    if not terminal_id or terminal_id in ['null', 'undefined', '']:
        return None
    try:
        t_id = int(terminal_id)
        terminal = POSTerminal.objects.filter(id=t_id).first()
        if terminal and terminal.allowed_users.exists():
            if user and not user.is_superuser:
                if not terminal.allowed_users.filter(id=user.id).exists():
                    is_ar = language_code and language_code.startswith('ar')
                    err_msg = 'ليس لديك صلاحية للدخول إلى نقطة البيع هذه.' if is_ar else 'You do not have permission to access this POS terminal.'
                    return err_msg
    except (ValueError, TypeError):
        pass
    return None

class POSOrderViewSet(viewsets.ModelViewSet):
    queryset = POSOrder.objects.all()
    serializer_class = POSOrderSerializer

    # الحقول الأساسية الموجودة دائماً (قبل أي migration جديد)
    _CORE_FIELDS = [
        'id', 'opco_id', 'session_id', 'order_ref', 'order_type',
        'table_number', 'guest_count', 'total_amount', 'payment_method',
        'status', 'created_at', 'inventory_deducted',
        'kitchen_received_at', 'kitchen_started_at', 'kitchen_done_at', 'kitchen_cancelled_at',
        'is_refunded',
    ]

    def get_queryset(self):
        from apps.core.mixins import get_request_opco_id
        clean_opco_id = get_request_opco_id(self.request)
        if not clean_opco_id or clean_opco_id == -1:
            return self.queryset.none()

        queryset = self.queryset.filter(opco_id=clean_opco_id)
            
        session_id = self.request.query_params.get('session')
        if session_id and session_id != 'null':
            queryset = queryset.filter(session_id=session_id)
            
        # Filter orders so non-superusers only see orders for terminals they have permission to access
        user = self.request.user
        if user and not user.is_superuser:
            from django.db.models import Q
            queryset = queryset.filter(
                Q(session__terminal__isnull=True) |
                Q(session__terminal__allowed_users__isnull=True) |
                Q(session__terminal__allowed_users=user)
            ).distinct()
            
        return queryset

    def list(self, request, *args, **kwargs):
        """Override list to gracefully handle missing DB columns (unapplied migrations)."""
        try:
            return super().list(request, *args, **kwargs)
        except Exception as e:
            err_str = str(e).lower()
            if 'no such column' in err_str or 'column' in err_str or 'does not exist' in err_str:
                # Fallback: return only core fields, ignore new columns
                qs = self.get_queryset().only(*self._CORE_FIELDS)
                from .serializers import POSOrderFallbackSerializer
                data = POSOrderFallbackSerializer(qs, many=True).data
                return Response(data)
            raise

    @action(detail=False, methods=['get'])
    def active_session(self, request):
        opco_id = request.query_params.get('opco')
        if not opco_id or opco_id in ['null', 'undefined']:
            return Response({}, status=200)
        try:
            opco_id = int(opco_id)
        except (ValueError, TypeError):
            return Response({}, status=200)
            
        terminal_id = request.query_params.get('terminal')
        
        # Enforce terminal access permission check if a terminal is requested
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            err_msg = check_terminal_permission(request.user, terminal_id, request.LANGUAGE_CODE)
            if err_msg:
                return Response({'error': err_msg}, status=status.HTTP_403_FORBIDDEN)

        session_qs = POSSession.objects.filter(opco_id=opco_id, is_closed=False)
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            session_qs = session_qs.filter(terminal_id=terminal_id)
            
        # Filter session_qs so non-superusers only see sessions for terminals they are allowed to access
        user = request.user
        if user and not user.is_superuser:
            from django.db.models import Q
            session_qs = session_qs.filter(
                Q(terminal__isnull=True) | Q(terminal__allowed_users__isnull=True) | Q(terminal__allowed_users=user)
            ).distinct()
            
        # Filter session_qs so non-superusers only see their own active sessions
        if user and not user.is_superuser:
            from django.db.models import Q
            session_qs = session_qs.filter(
                Q(cashier_name=user.email) | Q(cashier_name=user.username)
            )

        session = session_qs.first()
        if session:
            # Enforce permission check for the session's active cashier
            if session.terminal and session.terminal.allowed_users.exists():
                from django.contrib.auth import get_user_model
                User = get_user_model()
                cashier_user = User.objects.filter(email=session.cashier_name).first() or User.objects.filter(username=session.cashier_name).first()
                user_to_check = cashier_user
                if user_to_check and not user_to_check.is_superuser:
                    if not session.terminal.allowed_users.filter(id=user_to_check.id).exists():
                        is_ar = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
                        err_msg = 'ليس لديك صلاحية للدخول إلى نقطة البيع هذه (الكاشير غير مصرح له).' if is_ar else 'You do not have permission to access this POS terminal (session cashier is unauthorized).'
                        return Response({'error': err_msg}, status=status.HTTP_403_FORBIDDEN)

            from .serializers import POSSessionSerializer
            return Response(POSSessionSerializer(session).data)
        return Response({}, status=200)

    @action(detail=False, methods=['get'], permission_classes=[])
    def debug_logs(self, request):
        from django.conf import settings
        from django.http import HttpResponse
        import os
        log_path = os.path.join(settings.BASE_DIR, 'scratch', 'debug_logs.txt')
        if not os.path.exists(log_path):
            log_path = os.path.join(settings.BASE_DIR, 'debug_logs.txt')
        if os.path.exists(log_path):
            with open(log_path, 'r', encoding='utf-8') as f:
                content = f.read()
            return HttpResponse(content, content_type='text/plain')
        return HttpResponse("No debug logs found.", content_type='text/plain')

    @action(detail=False, methods=['get'])
    def session_history(self, request):
        opco_id = request.query_params.get('opco')
        if not opco_id or opco_id in ['null', 'undefined']:
            return Response([])
        try:
            opco_id = int(opco_id)
        except (ValueError, TypeError):
            return Response([])
        sessions = POSSession.objects.filter(opco_id=opco_id).order_by('-start_time')
        
        terminal_id = request.query_params.get('terminal')
        date_from = request.query_params.get('from')
        date_to = request.query_params.get('to')
        
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            try:
                sessions = sessions.filter(terminal_id=int(terminal_id))
            except (ValueError, TypeError):
                pass
                
        if date_from:
            sessions = sessions.filter(start_time__date__gte=date_from)
        if date_to:
            sessions = sessions.filter(start_time__date__lte=date_to)
            
        data = []
        for s in sessions:
            data.append({
                'id': s.id,
                'cashier': s.cashier_name,
                'terminal_name': s.terminal.name if s.terminal else None,
                'start_time': s.start_time,
                'end_time': s.end_time,
                'is_closed': s.is_closed,
                'total_sales': s.total_sales,
                'opening_balance': s.opening_balance,
                'actual_balance': s.actual_closing_balance,
                'order_count': s.orders.count()
            })
        return Response(data)

    @action(detail=False, methods=['post'])
    def start_session(self, request):
        opco_id = request.data.get('opco') or request.session.get('active_opco_id')
        if opco_id:
            try:
                opco_id = int(opco_id)
            except (ValueError, TypeError):
                opco_id = None

        if not opco_id:
            return Response({'error': 'اسم الشركة (OpCo) مطلوب لبدء الوردية.'}, status=status.HTTP_400_BAD_REQUEST)

        cashier_name = request.data.get('cashier_name', 'Admin')
        try:
            opening_balance = float(request.data.get('opening_balance', 0) or 0)
        except (ValueError, TypeError):
            return Response({'error': 'Invalid opening balance. / رصيد الافتتاح غير صالح.'}, status=status.HTTP_400_BAD_REQUEST)
        if opening_balance < 0:
            return Response({'error': 'Opening balance cannot be negative. / لا يمكن أن يكون رصيد الافتتاح بالسالب.'}, status=status.HTTP_400_BAD_REQUEST)
        
        terminal_id = request.data.get('terminal')
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            try:
                terminal_id = int(terminal_id)
            except (ValueError, TypeError):
                terminal_id = None
        else:
            terminal_id = None

        cashier_id = request.data.get('cashier_id')
        if cashier_id and cashier_id not in ['null', 'undefined', '']:
            try:
                cashier_id = int(cashier_id)
            except (ValueError, TypeError):
                cashier_id = None
        else:
            cashier_id = None
        
        # Resolve cashier_id (CompanyUser ID) to the actual Django User object
        from apps.core.models import CompanyUser
        cashier_user = None
        if cashier_id:
            cu = CompanyUser.objects.filter(id=cashier_id).first()
            if cu:
                cashier_user = cu.user
                
        # Fallback: resolve cashier_user from cashier_name if cashier_id was None
        if not cashier_user and cashier_name:
            from django.contrib.auth import get_user_model
            User = get_user_model()
            cashier_user = User.objects.filter(email=cashier_name).first() or User.objects.filter(username=cashier_name).first()
                
        # Write debug logs
        import os
        from django.conf import settings
        log_path = os.path.join(settings.BASE_DIR, 'scratch', 'debug_logs.txt')
        if not os.path.exists(os.path.dirname(log_path)):
            os.makedirs(os.path.dirname(log_path), exist_ok=True)
        try:
            terminal_to_log = POSTerminal.objects.filter(id=terminal_id).first() if terminal_id else None
            with open(log_path, 'a', encoding='utf-8') as f:
                f.write(f"\n--- start_session called at {timezone.now()} ---\n")
                f.write(f"Request User: {request.user} (is_superuser: {request.user.is_superuser if request.user else 'N/A'})\n")
                f.write(f"Cashier ID in request: {cashier_id}\n")
                f.write(f"Cashier Name in request: {cashier_name}\n")
                f.write(f"Terminal ID in request: {terminal_id}\n")
                if terminal_to_log:
                    f.write(f"Terminal Name: {terminal_to_log.name}\n")
                    f.write(f"Terminal Allowed Users count: {terminal_to_log.allowed_users.count()}\n")
                    f.write(f"Terminal Allowed Users IDs: {list(terminal_to_log.allowed_users.values_list('id', flat=True))}\n")
                    f.write(f"Terminal Allowed Users usernames: {list(terminal_to_log.allowed_users.values_list('username', flat=True))}\n")
                if cashier_user:
                    f.write(f"Resolved Cashier User: {cashier_user.username} (id: {cashier_user.id}, is_superuser: {cashier_user.is_superuser})\n")
                else:
                    f.write("Resolved Cashier User: None\n")
        except Exception as ex:
            try:
                with open(log_path, 'a', encoding='utf-8') as f:
                    f.write(f"Logging failed: {str(ex)}\n")
            except:
                pass
                
        # Enforce terminal access permission
        if terminal_id:
            terminal = POSTerminal.objects.filter(id=terminal_id).first()
            if not terminal:
                return Response({'error': 'نقطة البيع المحددة غير موجودة.'}, status=status.HTTP_400_BAD_REQUEST)
            if terminal.allowed_users.exists():
                # Check logged-in user
                if request.user and not request.user.is_superuser:
                    if not terminal.allowed_users.filter(id=request.user.id).exists():
                        is_ar = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
                        err_msg = 'ليس لديك صلاحية للدخول إلى نقطة البيع هذه.' if is_ar else 'You do not have permission to access this POS terminal.'
                        return Response({'error': err_msg}, status=status.HTTP_403_FORBIDDEN)
                
                # Check cashier user
                if cashier_user and not cashier_user.is_superuser:
                    if not terminal.allowed_users.filter(id=cashier_user.id).exists():
                        is_ar = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
                        err_msg = 'عفواً، هذا الكاشير غير مصرح له بالدخول إلى نقطة البيع هذه.' if is_ar else 'Sorry, this cashier is not authorized to access this POS terminal.'
                        return Response({'error': err_msg}, status=status.HTTP_403_FORBIDDEN)
        
        # Check if there is already an active session for this terminal and cashier to prevent duplicate sessions
        if terminal_id:
            existing_session = POSSession.objects.filter(opco_id=opco_id, terminal_id=terminal_id, cashier_name=cashier_name, is_closed=False).first()
        else:
            existing_session = POSSession.objects.filter(opco_id=opco_id, terminal_id__isnull=True, cashier_name=cashier_name, is_closed=False).first()
            
        if existing_session:
            from .serializers import POSSessionSerializer
            return Response(POSSessionSerializer(existing_session).data)

        # Close previous sessions for this cashier / OpCo (as safety fallback)
        POSSession.objects.filter(opco_id=opco_id, cashier_name=cashier_name, is_closed=False).update(is_closed=True, end_time=timezone.now())
        
        session = POSSession.objects.create(
            opco_id=opco_id,
            cashier_name=cashier_name,
            opening_balance=opening_balance,
            terminal_id=terminal_id,
            is_closed=False
        )
        # ERP-133: Post POS opening cash transfer (Dr 1113 POS Till Cash / Cr 1111 Main Cashbox)
        if opening_balance > 0:
            try:
                from decimal import Decimal
                from apps.accounting.models import Account, GLEntry
                till_acc = Account.objects.filter(opco_id=opco_id, account_number='1113', is_group=False).first()
                main_cash = Account.objects.filter(opco_id=opco_id, account_number='1111', is_group=False).first()
                if till_acc and main_cash and till_acc.id != main_cash.id:
                    open_amt = Decimal(str(opening_balance)).quantize(Decimal('0.01'))
                    v_no = f"POS-OPEN-{session.id}"
                    posting_date = timezone.now().date()
                    GLEntry.objects.create(
                        opco_id=opco_id, posting_date=posting_date, account=till_acc,
                        debit=open_amt, credit=Decimal('0'),
                        voucher_type='POSSessionOpen', voucher_no=v_no,
                        remarks=f"POS Shift #{session.id} Opening Float"
                    )
                    GLEntry.objects.create(
                        opco_id=opco_id, posting_date=posting_date, account=main_cash,
                        debit=Decimal('0'), credit=open_amt,
                        voucher_type='POSSessionOpen', voucher_no=v_no,
                        remarks=f"POS Shift #{session.id} Opening Float"
                    )
            except Exception as open_gl_err:
                print(f"[POS Opening Float GL Warning] {open_gl_err}")
        from .serializers import POSSessionSerializer
        return Response(POSSessionSerializer(session).data)

    @action(detail=True, methods=['post'])
    def process_payment(self, request, pk=None):
        order = self.get_object()
        # Enforce inventory freeze
        if order.opco.is_inventory_active:
            is_arabic = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
            err_msg = "لا يمكن إتمام البيع حالياً لوجود عملية جرد مخزني نشطة." if is_arabic else "Cannot process payment. Inventory count is currently active and stock movements are frozen."
            return Response({'error': err_msg}, status=status.HTTP_400_BAD_REQUEST)

        # Allow processing payment for unpaid orders (draft, inprogress, done)
        if order.status in ['paid', 'refunded', 'cancelled']:
            return Response({'error': 'Order already processed'}, status=status.HTTP_400_BAD_REQUEST)
        # ERP-123: Reject payment on closed shift or empty order
        if order.session and order.session.is_closed:
            return Response({'error': 'Cannot process payment on a closed POS shift. / لا يمكن الدفع على وردية مغلقة.'}, status=status.HTTP_400_BAD_REQUEST)
        if not order.lines.exists():
            return Response({'error': 'Cannot process payment for an order with no items. / لا يمكن الدفع لطلب بدون أصناف.'}, status=status.HTTP_400_BAD_REQUEST)
        
        # Allow updating payment method from request
        payment_method = request.data.get('payment_method')
        if payment_method:
            order.payment_method = payment_method

        # Update delivery customer info if provided
        customer_name = request.data.get('customer_name')
        customer_phone = request.data.get('customer_phone')
        customer_address = request.data.get('customer_address')
        delivery_notes = request.data.get('delivery_notes')
        # ERP-137: Validate delivery phone number
        if customer_phone:
            import re
            digits_only = re.sub(r'[^0-9]', '', str(customer_phone))
            if len(digits_only) < 7 or re.search(r'[A-Za-z\u0621-\u064A]', str(customer_phone)):
                return Response({'error': 'Invalid delivery phone number. Please enter digits only (at least 7 digits).'}, status=status.HTTP_400_BAD_REQUEST)
        if customer_name:
            order.customer_name = customer_name
        if customer_phone:
            order.customer_phone = customer_phone
        if customer_address:
            order.customer_address = customer_address
        if delivery_notes:
            order.delivery_notes = delivery_notes
        
        # ERP-112: Recompute Dine-In total including VAT + 12% service charge (and optional discount)
        from decimal import Decimal
        if order.order_type == 'DINE_IN':
            ln_sub = Decimal('0.00')
            ln_vat = Decimal('0.00')
            for ln in order.lines.select_related('material').all():
                s = Decimal(str(ln.subtotal or 0))
                rate = Decimal(str(getattr(ln.material, 'tax_rate', 14) or 0))
                ln_sub += s
                ln_vat += (s * rate / Decimal('100')).quantize(Decimal('0.01'))
            service_charge = (ln_sub * Decimal('0.12')).quantize(Decimal('0.01'))
            disc_amt = Decimal(str(request.data.get('discount_amount') or getattr(order, 'discount_amount', 0) or 0))
            computed_total = max(Decimal('0.00'), (ln_sub + ln_vat + service_charge - disc_amt).quantize(Decimal('0.01')))
            if computed_total > 0:
                order.total_amount = computed_total
                if hasattr(order, 'discount_amount'):
                    order.discount_amount = disc_amt

        # ERP-155 & ERP-156: Strictly validate split_payments on server BEFORE marking order paid
        pm_check = (order.payment_method or 'cash').lower()
        split_payments_raw = request.data.get('split_payments')
        validated_splits = []
        if pm_check == 'split':
            if not isinstance(split_payments_raw, list) or len(split_payments_raw) == 0:
                return Response(
                    {'error': 'Split payment requires a non-empty list of payment legs (split_payments).'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            split_sum = Decimal('0.00')
            for sp in split_payments_raw:
                try:
                    sp_amt = Decimal(str(sp.get('amount') or 0)).quantize(Decimal('0.01'))
                except Exception:
                    return Response({'error': 'Invalid split payment amount.'}, status=status.HTTP_400_BAD_REQUEST)
                if sp_amt <= 0:
                    return Response({'error': 'Each split payment leg must be greater than zero.'}, status=status.HTTP_400_BAD_REQUEST)
                sp_method = str(sp.get('method') or 'cash').lower()
                validated_splits.append({'method': sp_method, 'amount': sp_amt})
                split_sum += sp_amt
            order_total_dec = Decimal(str(order.total_amount or 0)).quantize(Decimal('0.01'))
            if split_sum < (order_total_dec - Decimal('0.01')):
                return Response(
                    {'error': f'Split payment total ({split_sum}) is less than order total ({order_total_dec}).'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            if abs(split_sum - order_total_dec) > Decimal('0.05'):
                return Response(
                    {'error': f'Split payment total ({split_sum}) must match order total ({order_total_dec}).'},
                    status=status.HTTP_400_BAD_REQUEST
                )

        # Update status: only change to 'paid' if it wasn't already in progress or done in the kitchen
        if order.status not in ['inprogress', 'done']:
            order.status = 'paid'
            order.kitchen_received_at = timezone.now()
        
        order.save()

        # ERP-165: Deduct FEFO batch lots on POS sale if batches exist for sold items
        try:
            from apps.wms.batch_views import deduct_material_batches_fefo
            v_ref = order.order_ref or f"POS-{order.id}"
            for ln in order.lines.select_related('material').all():
                deduct_material_batches_fefo(order.opco, ln.material, ln.qty, reference=v_ref)
        except Exception:
            pass

        # 📒 ترحيل فاتورة نقاط البيع إلى الأستاذ العام (ERP-57, ERP-86, ERP-90)
        try:
            from decimal import Decimal
            from apps.accounting.models import Account, GLEntry
            voucher_no = order.order_ref or f"POS-{order.id}"
            if not GLEntry.objects.filter(opco=order.opco, voucher_type='POSOrder', voucher_no=voucher_no).exists():
                total_amt = Decimal(str(order.total_amount or 0))
                if total_amt > 0:
                    pm = (order.payment_method or 'cash').lower()
                    if pm == 'cash':
                        debit_acc = (
                            Account.objects.filter(opco=order.opco, account_number='1113', is_group=False).first()
                            or Account.objects.filter(opco=order.opco, account_number='1111', is_group=False).first()
                            or Account.objects.filter(opco=order.opco, account_type='CASH', is_group=False).first()
                            or Account.objects.filter(opco=order.opco, account_type__in=['CASH', 'BANK'], is_group=False).first()
                        )
                    elif pm == 'credit':
                        # ERP-129: Credit POS sales debit Accounts Receivable (1131), never Main Bank (1121)
                        debit_acc = (
                            Account.objects.filter(opco=order.opco, account_number='1131', is_group=False).first()
                            or Account.objects.filter(opco=order.opco, account_type='RECEIVABLE', is_group=False).first()
                            or Account.objects.filter(opco=order.opco, account_number='1121', is_group=False).first()
                        )
                    else:
                        debit_acc = (
                            Account.objects.filter(opco=order.opco, account_number='1121', is_group=False).first()
                            or Account.objects.filter(opco=order.opco, account_type='BANK', is_group=False).first()
                            or Account.objects.filter(opco=order.opco, account_number='1112', is_group=False).first()
                            or Account.objects.filter(opco=order.opco, account_type__in=['BANK', 'CASH'], is_group=False).first()
                        )
                    sales_acc = (
                        Account.objects.filter(opco=order.opco, account_number='4130', is_group=False).first()
                        or Account.objects.filter(opco=order.opco, account_number='4110', is_group=False).first()
                        or Account.objects.filter(opco=order.opco, root_type='INCOME', is_group=False).first()
                    )
                    # ERP-86: Always post POS Output VAT to LIABILITY TAX account (2121), never ASSET VAT Input Tax (1161)
                    vat_acc = (
                        Account.objects.filter(opco=order.opco, account_number='2121', is_group=False).first()
                        or Account.objects.filter(opco=order.opco, root_type='LIABILITY', account_type='TAX', is_group=False).first()
                    )
                    # Calculate line-based VAT & COGS from actual item tax_rate and standard_price
                    lines_sub = Decimal('0')
                    lines_vat = Decimal('0')
                    total_cogs = Decimal('0')
                    for ln in order.lines.select_related('material').all():
                        ln_sub = Decimal(str(ln.subtotal or 0))
                        rate = Decimal(str(getattr(ln.material, 'tax_rate', 14) or 0))
                        lines_sub += ln_sub
                        lines_vat += (ln_sub * rate / Decimal('100')).quantize(Decimal('0.01'))
                        unit_cost = Decimal(str(getattr(ln.material, 'standard_price', 0) or 0))
                        qty = Decimal(str(getattr(ln, 'qty', 0) or 0))
                        if unit_cost > 0 and qty > 0:
                            total_cogs += (unit_cost * qty).quantize(Decimal('0.01'))
                    if lines_vat > total_amt:
                        lines_vat = Decimal('0')
                    net_sales = (total_amt - lines_vat).quantize(Decimal('0.01'))
                    posting_date = timezone.now().date()
                    split_payments = request.data.get('split_payments')
                    if debit_acc and sales_acc:
                        if pm == 'split' and isinstance(split_payments, list) and len(split_payments) > 0:
                            cash_acc = (
                                Account.objects.filter(opco=order.opco, account_number='1113', is_group=False).first()
                                or Account.objects.filter(opco=order.opco, account_number='1111', is_group=False).first()
                                or debit_acc
                            )
                            bank_acc = (
                                Account.objects.filter(opco=order.opco, account_number='1121', is_group=False).first()
                                or Account.objects.filter(opco=order.opco, account_type='BANK', is_group=False).first()
                                or cash_acc
                            )
                            for sp in split_payments:
                                sp_amt = Decimal(str(sp.get('amount') or 0)).quantize(Decimal('0.01'))
                                if sp_amt <= 0:
                                    continue
                                sp_method = str(sp.get('method') or 'cash').lower()
                                target_acc = cash_acc if sp_method == 'cash' else bank_acc
                                GLEntry.objects.create(
                                    opco=order.opco, posting_date=posting_date, account=target_acc,
                                    debit=sp_amt, credit=Decimal('0'),
                                    voucher_type='POSOrder', voucher_no=voucher_no,
                                    remarks=f"POS Split Sale {voucher_no} ({sp_method})"
                                )
                        else:
                            GLEntry.objects.create(
                                opco=order.opco, posting_date=posting_date, account=debit_acc,
                                debit=total_amt, credit=Decimal('0'),
                                voucher_type='POSOrder', voucher_no=voucher_no,
                                remarks=f"POS Sale {voucher_no} ({order.payment_method})"
                            )
                        if vat_acc and lines_vat > 0:
                            GLEntry.objects.create(
                                opco=order.opco, posting_date=posting_date, account=sales_acc,
                                debit=Decimal('0'), credit=net_sales,
                                voucher_type='POSOrder', voucher_no=voucher_no,
                                remarks=f"POS Sales Revenue {voucher_no}"
                            )
                            GLEntry.objects.create(
                                opco=order.opco, posting_date=posting_date, account=vat_acc,
                                debit=Decimal('0'), credit=lines_vat,
                                voucher_type='POSOrder', voucher_no=voucher_no,
                                remarks=f"POS Output VAT {voucher_no}"
                            )
                        else:
                            GLEntry.objects.create(
                                opco=order.opco, posting_date=posting_date, account=sales_acc,
                                debit=Decimal('0'), credit=total_amt,
                                voucher_type='POSOrder', voucher_no=voucher_no,
                                remarks=f"POS Sales Revenue {voucher_no}"
                            )
                    # ERP-90: Post COGS / Inventory GL entry for POS sale
                    if total_cogs > 0:
                        cogs_acc = (
                            Account.objects.filter(opco=order.opco, account_number='5110', is_group=False).first()
                            or Account.objects.filter(opco=order.opco, account_type='COST_OF_GOODS_SOLD', is_group=False).first()
                        )
                        inv_acc = (
                            Account.objects.filter(opco=order.opco, account_number='1151', is_group=False).first()
                            or Account.objects.filter(opco=order.opco, account_type='STOCK', is_group=False).first()
                        )
                        if cogs_acc and inv_acc:
                            GLEntry.objects.create(
                                opco=order.opco, posting_date=posting_date, account=cogs_acc,
                                debit=total_cogs, credit=Decimal('0'),
                                voucher_type='POSOrder', voucher_no=voucher_no,
                                remarks=f"POS COGS {voucher_no}"
                            )
                            GLEntry.objects.create(
                                opco=order.opco, posting_date=posting_date, account=inv_acc,
                                debit=Decimal('0'), credit=total_cogs,
                                voucher_type='POSOrder', voucher_no=voucher_no,
                                remarks=f"POS Inventory Deduction {voucher_no}"
                            )
        except Exception as gl_err:
            print(f"[POS GL Posting Warning] {gl_err}")
        
        # 🚚 إنشاء / ربط عميل في موديول المبيعات لطلبات التوصيل
        if order.order_type == 'DELIVERY' and order.customer_phone:
            try:
                from apps.sales.models import Customer
                import re
                # توليد كود العميل من رقم التليفون
                phone_clean = re.sub(r'\D', '', order.customer_phone)
                customer_code = f"POS-{phone_clean}"
                customer, created = Customer.objects.get_or_create(
                    opco=order.opco,
                    code=customer_code,
                    defaults={
                        'name': order.customer_name or order.customer_phone,
                        'phone': order.customer_phone,
                        'address': order.customer_address or '',
                    }
                )
                # تحديث البيانات لو العميل موجود مسبقاً
                if not created and order.customer_name:
                    customer.name = order.customer_name
                    customer.address = order.customer_address or customer.address
                    customer.save()
                order.sales_customer = customer
                order.save()
            except Exception as e:
                from django.conf import settings
                import os
                import traceback
                log_dir = os.path.join(settings.BASE_DIR, 'scratch')
                if not os.path.exists(log_dir):
                    log_dir = settings.BASE_DIR
                log_path = os.path.join(log_dir, 'debug_logs.txt')
                try:
                    with open(log_path, "a", encoding="utf-8") as f:
                        f.write(f"\n--- ERROR AT {timezone.now()} ---\n")
                        f.write(f"Order ID: {order.id}\n")
                        f.write(f"Customer Name: {order.customer_name}\n")
                        f.write(f"Customer Phone: {order.customer_phone}\n")
                        f.write(f"Customer Address: {order.customer_address}\n")
                        f.write(f"Exception: {e}\n")
                        f.write(traceback.format_exc())
                except Exception as log_err:
                    print("Error writing log file:", log_err)
                print(f"Warning: Could not link delivery customer to sales: {e}")

        # Update session total sales
        session = order.session
        session.total_sales += order.total_amount
        session.save()
        
        # Free the table if this was a Dine-In order
        if order.order_type == 'DINE_IN' and order.table_number:
            try:
                table = RestaurantTable.objects.filter(opco=order.opco, number=order.table_number).first()
                if table:
                    table.status = 'cleaning'
                    table.active_order = None
                    table.current_guests = 0
                    table.save()
            except Exception as e:
                print("Error freeing table during checkout:", e)
        
        try:
            order.deduct_inventory()
            return Response({'success': True, 'order_ref': order.order_ref})
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=False, methods=['post'])
    def save_dine_in(self, request):
        """
        Save a Dine-In order as DRAFT (send to kitchen) without processing payment.
        Links the order to the table. The order stays open until the customer requests the bill.
        """
        from .models import POSOrderLine
        data = request.data
        opco_id = data.get('opco')
        
        # Enforce inventory freeze
        if opco_id:
            try:
                opco = OpCo.objects.filter(id=opco_id).first()
                if opco and opco.is_inventory_active:
                    is_arabic = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
                    err_msg = "لا يمكن إتمام العملية حالياً لوجود عملية جرد مخزني نشطة." if is_arabic else "Cannot perform operation. Inventory count is currently active and stock movements are frozen."
                    return Response({'error': err_msg}, status=status.HTTP_400_BAD_REQUEST)
            except:
                pass
        session_id = data.get('session')
        table_number = data.get('table_number')
        guest_count = data.get('guest_count', 1)
        lines_data = data.get('lines', [])
        existing_order_id = data.get('existing_order_id')  # If updating an existing draft

        if not opco_id or not session_id:
            return Response({'error': 'opco and session are required'}, status=status.HTTP_400_BAD_REQUEST)

        # Helper to compute Dine-In grand total (subtotal + line VAT + 12% service charge) (ERP-112)
        from decimal import Decimal
        from apps.item_master.models import Material
        def _compute_dine_in_total(order_obj):
            sub = Decimal('0.00')
            vat = Decimal('0.00')
            for ln in order_obj.lines.select_related('material').all():
                s = Decimal(str(ln.subtotal or 0))
                rate = Decimal(str(getattr(ln.material, 'tax_rate', 14) or 0))
                sub += s
                vat += (s * rate / Decimal('100')).quantize(Decimal('0.01'))
            sc = (sub * Decimal('0.12')).quantize(Decimal('0.01'))
            return (sub + vat + sc).quantize(Decimal('0.01'))

        # If an existing draft order, update it
        if existing_order_id:
            try:
                order = POSOrder.objects.get(id=existing_order_id, status__in=['draft', 'inprogress', 'done'])
                # Delete old lines and replace
                order.lines.all().delete()
                for line_data in lines_data:
                    subtotal = Decimal(str(line_data.get('subtotal', 0)))
                    POSOrderLine.objects.create(
                        order=order,
                        material_id=line_data['material'],
                        qty=line_data['qty'],
                        unit_price=line_data['unit_price'],
                        subtotal=subtotal,
                        kitchen_notes=line_data.get('kitchen_notes', '')
                    )
                order.total_amount = _compute_dine_in_total(order)
                order.guest_count = guest_count
                order.save()
                serializer = POSOrderSerializer(order)
                return Response(serializer.data)
            except POSOrder.DoesNotExist:
                pass  # Fall through to create new

        # Create a new draft order
        order = POSOrder.objects.create(
            opco_id=opco_id,
            session_id=session_id,
            order_type='DINE_IN',
            table_number=table_number,
            guest_count=guest_count,
            total_amount=Decimal('0.00'),
            payment_method='cash',  # Default, will be set on checkout
            status='draft'
        )
        for line_data in lines_data:
            POSOrderLine.objects.create(
                order=order,
                material_id=line_data['material'],
                qty=line_data['qty'],
                unit_price=line_data['unit_price'],
                subtotal=Decimal(str(line_data.get('subtotal', 0))),
                kitchen_notes=line_data.get('kitchen_notes', '')
            )
        order.total_amount = _compute_dine_in_total(order)
        order.save(update_fields=['total_amount'])

        # Link order to table
        if table_number:
            try:
                table = RestaurantTable.objects.filter(opco_id=opco_id, number=table_number).first()
                if table:
                    table.active_order = order
                    table.status = 'occupied'
                    table.current_guests = guest_count
                    table.save()
            except Exception as e:
                print("Error linking order to table:", e)

        serializer = POSOrderSerializer(order)
        return Response(serializer.data)

    @action(detail=False, methods=['get'])
    def kds_orders(self, request):
        """جلب طلبات المطبخ الخاصة بمجموعة الطعام (Food)"""
        opco_id = request.query_params.get('opco')
        if not opco_id or opco_id in ['null', 'undefined']:
            return Response([])
        try:
            opco_id = int(opco_id)
        except (ValueError, TypeError):
            return Response([])
        
        # ERP-164: Only show active orders from open shifts or last 24h (exclude stale orders from old closed shifts) and put newest on top
        from django.db.models import Q
        from django.utils import timezone
        import datetime
        now = timezone.now()
        two_hours_ago = now - datetime.timedelta(hours=2)
        day_ago = now - datetime.timedelta(hours=24)

        queryset = POSOrder.objects.filter(
            (
                (Q(status__in=['paid', 'inprogress']) | Q(status='draft', order_type='DINE_IN'))
                & (Q(session__is_closed=False) | Q(created_at__gte=day_ago))
            )
            | Q(status='done', kitchen_done_at__gte=two_hours_ago),
            opco_id=opco_id
        ).prefetch_related('lines', 'lines__material', 'lines__material__sale_group').order_by('-created_at')
        
        data = []
        for order in queryset:
            # ERP-114: Show all active order lines on KDS (do not hide items whose sale_group isn't literally named 'Food')
            order_lines = list(order.lines.all())
            if order_lines:
                lines = []
                for line in order_lines:
                    lines.append({
                        'id': line.id,
                        'name': line.material.name,
                        'qty': line.qty,
                        'notes': line.kitchen_notes,
                        'group': line.material.sale_group.name if line.material.sale_group else 'Kitchen'
                    })
                
                data.append({
                    'id': order.id,
                    'order_ref': order.order_ref,
                    'status': order.status,
                    'order_type': order.order_type,
                    'table': order.table_number,
                    'created_at': order.created_at,
                    'received_at': order.kitchen_received_at,
                    'started_at': order.kitchen_started_at,
                    'lines': lines
                })
        return Response(data)

    @action(detail=True, methods=['post'])
    def update_kitchen_status(self, request, pk=None):
        order = self.get_object()
        new_status = request.data.get('status')
        
        if new_status not in ['inprogress', 'done', 'cancelled']:
            return Response({'error': 'Invalid status'}, status=400)
            
        order.status = new_status
        if new_status == 'inprogress':
            order.kitchen_started_at = timezone.now()
        elif new_status == 'done':
            order.kitchen_done_at = timezone.now()
        elif new_status == 'cancelled':
            order.kitchen_cancelled_at = timezone.now()
            
        order.save()
        return Response({'success': True})

    @action(detail=False, methods=['post'])
    def add_transaction(self, request):
        """تسجيل حركة نقدية (مصروفات / توريد)"""
        opco_id = request.data.get('opco')
        terminal_id = request.data.get('terminal')
        session_qs = POSSession.objects.filter(opco_id=opco_id, is_closed=False)
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            session_qs = session_qs.filter(terminal_id=terminal_id)
            
        # Enforce terminal access permission check
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            err_msg = check_terminal_permission(request.user, terminal_id, request.LANGUAGE_CODE)
            if err_msg:
                return Response({'error': err_msg}, status=status.HTTP_403_FORBIDDEN)
                
        # Filter session_qs so non-superusers only see their own active sessions
        user = request.user
        if user and not user.is_superuser:
            from django.db.models import Q
            session_qs = session_qs.filter(
                Q(cashier_name=user.email) | Q(cashier_name=user.username)
            )

        session = session_qs.first()
        if not session:
            return Response({'error': 'No active session'}, status=status.HTTP_400_BAD_REQUEST)
            
        from .models import POSCashTransaction
        from decimal import Decimal
        
        try:
            amount = Decimal(str(request.data.get('amount', 0)))
        except Exception:
            return Response({'error': 'Invalid amount. / المبلغ غير صالح.'}, status=400)

        if amount <= 0:
            return Response({'error': 'Amount must be greater than zero. / يجب أن يكون المبلغ أكبر من صفر.'}, status=400)

        tx_type = (request.data.get('type') or 'OUT').upper()
        if tx_type == 'OUT':
            from django.db.models import Sum
            valid_statuses = ['paid', 'inprogress', 'done']
            cash_sales = POSOrder.objects.filter(
                session=session, status__in=valid_statuses, payment_method='cash'
            ).aggregate(Sum('total_amount'))['total_amount__sum'] or Decimal('0')
            cash_in = POSCashTransaction.objects.filter(
                session=session, type='IN'
            ).aggregate(Sum('amount'))['amount__sum'] or Decimal('0')
            available_cash = Decimal(str(session.opening_balance or 0)) + Decimal(str(cash_sales)) + Decimal(str(cash_in)) - Decimal(str(session.total_expenses or 0))
            if amount > available_cash:
                return Response({
                    'error': f'Insufficient cash in drawer! Available: {float(available_cash):.2f}, requested: {float(amount):.2f}. / الرصيد النقدي في الدرج غير كافٍ! المتاح: {float(available_cash):.2f}.'
                }, status=status.HTTP_400_BAD_REQUEST)

        trans = POSCashTransaction.objects.create(
            session=session,
            type=tx_type,  # 'IN' or 'OUT'
            amount=amount,
            reason=request.data.get('reason') or ''
        )
        
        if trans.type == 'OUT':
            session.total_expenses += trans.amount
        session.save()

        # 📒 ترحيل حركة الدرج النقدي إلى الأستاذ العام (ERP-89)
        try:
            from apps.accounting.models import Account, GLEntry
            cash_acc = (
                Account.objects.filter(opco=session.opco, account_number='1113', is_group=False).first()
                or Account.objects.filter(opco=session.opco, account_number='1111', is_group=False).first()
                or Account.objects.filter(opco=session.opco, account_type='CASH', is_group=False).first()
            )
            # ERP-89: Post Cash Out to Operating/Miscellaneous Expense (never COGS 5110)
            exp_acc = (
                Account.objects.filter(opco=session.opco, account_number__in=['5540', '5232', '5224'], is_group=False).first()
                or Account.objects.filter(opco=session.opco, root_type='EXPENSE', account_type='EXPENSE_ACCOUNT', is_group=False).first()
                or Account.objects.filter(opco=session.opco, root_type='EXPENSE', is_group=False).exclude(account_type='COST_OF_GOODS_SOLD').first()
                or Account.objects.filter(opco=session.opco, root_type='EXPENSE', is_group=False).first()
            )
            if cash_acc and exp_acc:
                v_no = f"POS-CASH-{trans.id}"
                posting_date = timezone.now().date()
                if trans.type == 'OUT':
                    GLEntry.objects.create(
                        opco=session.opco, posting_date=posting_date, account=exp_acc,
                        debit=amount, credit=Decimal('0'),
                        voucher_type='POSCashTransaction', voucher_no=v_no,
                        remarks=f"POS Cash Out: {trans.reason or 'Drawer Expense'}"
                    )
                    GLEntry.objects.create(
                        opco=session.opco, posting_date=posting_date, account=cash_acc,
                        debit=Decimal('0'), credit=amount,
                        voucher_type='POSCashTransaction', voucher_no=v_no,
                        remarks=f"POS Cash Out: {trans.reason or 'Drawer Expense'}"
                    )
                else:
                    other_acc = (
                        Account.objects.filter(opco=session.opco, account_number='1112', is_group=False).first()
                        or Account.objects.filter(opco=session.opco, account_number='1111', is_group=False).exclude(id=cash_acc.id).first()
                        or exp_acc
                    )
                    GLEntry.objects.create(
                        opco=session.opco, posting_date=posting_date, account=cash_acc,
                        debit=amount, credit=Decimal('0'),
                        voucher_type='POSCashTransaction', voucher_no=v_no,
                        remarks=f"POS Cash In: {trans.reason or 'Drawer Top-up'}"
                    )
                    GLEntry.objects.create(
                        opco=session.opco, posting_date=posting_date, account=other_acc,
                        debit=Decimal('0'), credit=amount,
                        voucher_type='POSCashTransaction', voucher_no=v_no,
                        remarks=f"POS Cash In: {trans.reason or 'Drawer Top-up'}"
                    )
        except Exception as gl_err:
            print(f"[POS Cash GL Warning] {gl_err}")

        return Response({'success': True})

    @action(detail=True, methods=['post'])
    def refund_order(self, request, pk=None):
        """ERP-110: Full POS refund — block unpaid orders, restore stock, post balanced GL reversal, and avoid double cash deduction."""
        from decimal import Decimal
        from django.db import transaction as db_transaction
        order = self.get_object()
        if order.is_refunded or order.status == 'refunded':
            return Response({'error': 'Order has already been refunded.'}, status=status.HTTP_400_BAD_REQUEST)
        if order.status not in ['paid', 'inprogress', 'done']:
            return Response(
                {'error': f"Cannot refund an unpaid order (current status: '{order.status}'). Only paid orders can be refunded."},
                status=status.HTTP_400_BAD_REQUEST
            )

        with db_transaction.atomic():
            order.status = 'refunded'
            order.is_refunded = True
            order.save(update_fields=['status', 'is_refunded'])

            # 1. Restore inventory (StockMove IN) for every storable item
            try:
                from apps.wms.models import StockMove, StorageBin
                dest_bin = None
                if order.session and order.session.terminal and getattr(order.session.terminal, 'storage_bin_id', None):
                    dest_bin = order.session.terminal.storage_bin
                if not dest_bin:
                    dest_bin = StorageBin.objects.filter(plant__opco=order.opco, is_active=True).first()
                if dest_bin:
                    for ln in order.lines.select_related('material').all():
                        if not getattr(ln.material, 'is_service', False) and Decimal(str(ln.qty or 0)) > 0:
                            StockMove.objects.create(
                                opco=order.opco,
                                material=ln.material,
                                quantity=Decimal(str(ln.qty)),
                                move_type='IN',
                                dest_bin=dest_bin,
                                unit_cost=Decimal(str(getattr(ln.material, 'standard_price', 0) or 0)),
                                reference=f"POS Refund: {order.order_ref or f'POS-{order.id}'}"
                            )
            except Exception as stock_err:
                print(f"[POS Refund Stock Warning] {stock_err}")

            # 2. Post balanced GL reversal of the original POSOrder GL entries (Revenue, VAT 2121, Cash/Bank/AR, COGS/Inventory)
            try:
                from apps.accounting.models import GLEntry
                voucher_no = order.order_ref or f"POS-{order.id}"
                rev_voucher_no = f"REF-{voucher_no}"
                if not GLEntry.objects.filter(opco=order.opco, voucher_type='POSOrderRefund', voucher_no=rev_voucher_no).exists():
                    orig_gls = list(GLEntry.objects.filter(
                        opco=order.opco,
                        voucher_type='POSOrder',
                        voucher_no=voucher_no,
                        is_cancelled=False
                    ).select_related('account'))
                    posting_date = timezone.now().date()
                    affected = set()
                    for gl in orig_gls:
                        GLEntry.objects.create(
                            opco=gl.opco,
                            posting_date=posting_date,
                            account=gl.account,
                            party_type=gl.party_type,
                            party_id=gl.party_id,
                            party_name=gl.party_name,
                            debit=gl.credit,
                            credit=gl.debit,
                            voucher_type='POSOrderRefund',
                            voucher_no=rev_voucher_no,
                            remarks=f"Refund Reversal for {voucher_no}"
                        )
                        affected.add(gl.account)
                    for acc in affected:
                        acc.recalculate_balance()
            except Exception as gl_err:
                print(f"[POS Refund GL Warning] {gl_err}")

            # 3. Adjust session total_sales cleanly without double-deducting expected_cash
            # (status='refunded' already excludes this order from cash_sales in session_preview & close_session)
            if order.session:
                order.session.total_sales = max(Decimal('0.00'), Decimal(str(order.session.total_sales or 0)) - Decimal(str(order.total_amount or 0)))
                order.session.save(update_fields=['total_sales'])

        return Response({'success': True, 'order_ref': order.order_ref, 'status': 'refunded'})

    @action(detail=False, methods=['get'])
    def dashboard_stats(self, request):
        opco_id = request.query_params.get('opco')
        date_from = request.query_params.get('from')
        date_to = request.query_params.get('to')
        
        default_stats = {
            'total_revenue': 0.0,
            'cash_sales': 0.0,
            'credit_sales': 0.0,
            'instapay_sales': 0.0,
            'total_expenses': 0.0,
            'total_inflows': 0.0,
            'total_purchases': 0.0,
            'total_cogs': 0.0,
            'opening_balance': 0.0,
            'gross_profit': 0.0,
            'net_income': 0.0,
            'net_profit': 0.0,
            'top_items': [],
            'ingredients': [],
            'cash_transactions': []
        }
        
        if not opco_id or opco_id in ['null', 'undefined']:
            return Response(default_stats)
        try:
            opco_id = int(opco_id)
        except (ValueError, TypeError):
            return Response(default_stats)
            
        from django.db.models import Sum, Count, Q, F
        from django.utils import timezone
        
        today = timezone.now().date()
        # Inclusion of all successful statuses to prevent sales disappearing from analytics
        valid_statuses = ['paid', 'inprogress', 'done']
        orders = POSOrder.objects.filter(opco_id=opco_id, status__in=valid_statuses)
        
        terminal_id = request.query_params.get('terminal')
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            try:
                orders = orders.filter(session__terminal_id=int(terminal_id))
            except (ValueError, TypeError):
                pass
        
        if date_from:
            orders = orders.filter(created_at__date__gte=date_from)
        if date_to:
            orders = orders.filter(created_at__date__lte=date_to)
        if not date_from and not date_to:
            orders = orders.filter(created_at__date=today)
        
        # 1. Financial Stats
        total_revenue = orders.aggregate(Sum('total_amount'))['total_amount__sum'] or 0
        cash_total = orders.filter(payment_method='cash').aggregate(Sum('total_amount'))['total_amount__sum'] or 0
        credit_total = orders.filter(payment_method='credit').aggregate(Sum('total_amount'))['total_amount__sum'] or 0
        instapay_total = orders.filter(payment_method='instapay').aggregate(Sum('total_amount'))['total_amount__sum'] or 0
        
        # 2. Top Items
        from .models import POSOrderLine
        top_items_raw = POSOrderLine.objects.filter(order__in=orders).values(
            'material__name', 
            'material__sale_group__name'
        ).annotate(
            total_qty=Sum('qty'),
            total_sales=Sum('subtotal'),
            total_cost=Sum(F('qty') * F('material__standard_price'))
        ).order_by('-total_qty')
        
        top_items = []
        max_qty = top_items_raw[0]['total_qty'] if top_items_raw else 1
        for i, item in enumerate(top_items_raw):
            top_items.append({
                'rank': i + 1,
                'name': item['material__name'],
                'category': item['material__sale_group__name'] or 'عام',
                'qty': item['total_qty'],
                'total_sales': float(item['total_sales'] or 0),
                'total_cost': float(item['total_cost'] or 0),
                'percentage': (item['total_qty'] / max_qty) * 100
            })

        # 3. Ingredient Consumption (BOM)
        from .models import RecipeItem
        consumption = {}
        for line in POSOrderLine.objects.filter(order__in=orders):
            recipe = None
            try:
                recipe = line.material.recipe
            except:
                recipe = None

            if recipe and recipe.ingredients.exists():
                for ing in recipe.ingredients.all():
                    name = ing.ingredient.name
                    if name not in consumption:
                        consumption[name] = {'name': name, 'total_qty': 0, 'uom': ing.uom}
                    consumption[name]['total_qty'] += float(ing.quantity) * float(line.qty)
            else:
                # المنتجات التي ليس لها وصفة (أو وصفة فارغة مثل بيبسي/مياه)
                if line.material.is_pos_item:
                    name = line.material.name
                    if name not in consumption:
                        consumption[name] = {'name': name, 'total_qty': 0, 'uom': line.material.base_uom}
                    consumption[name]['total_qty'] += float(line.qty)
        
        # 4. Expenses & Profitability Stats
        from .models import POSCashTransaction
        expenses_qs = POSCashTransaction.objects.filter(session__opco_id=opco_id, type='OUT')
        inflow_qs = POSCashTransaction.objects.filter(session__opco_id=opco_id, type='IN')
        trans_qs = POSCashTransaction.objects.filter(session__opco_id=opco_id)
        first_session = POSSession.objects.filter(opco_id=opco_id)
        
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            try:
                term_id = int(terminal_id)
                expenses_qs = expenses_qs.filter(session__terminal_id=term_id)
                inflow_qs = inflow_qs.filter(session__terminal_id=term_id)
                trans_qs = trans_qs.filter(session__terminal_id=term_id)
                first_session = first_session.filter(terminal_id=term_id)
            except (ValueError, TypeError):
                pass
                
        if date_from:
            expenses_qs = expenses_qs.filter(created_at__date__gte=date_from)
            inflow_qs = inflow_qs.filter(created_at__date__gte=date_from)
        if date_to:
            expenses_qs = expenses_qs.filter(created_at__date__lte=date_to)
            inflow_qs = inflow_qs.filter(created_at__date__lte=date_to)
        if not date_from and not date_to:
            expenses_qs = expenses_qs.filter(created_at__date=today)
            inflow_qs = inflow_qs.filter(created_at__date=today)

        total_expenses = expenses_qs.aggregate(Sum('amount'))['amount__sum'] or 0
        total_inflow = inflow_qs.aggregate(Sum('amount'))['amount__sum'] or 0
        
        # Detailed Cash transactions list
        if date_from:
            trans_qs = trans_qs.filter(created_at__date__gte=date_from)
        if date_to:
            trans_qs = trans_qs.filter(created_at__date__lte=date_to)
        if not date_from and not date_to:
            trans_qs = trans_qs.filter(created_at__date=today)
            
        cash_trans = [{
            'id': t.id,
            'type': t.type,
            'amount': float(t.amount),
            'reason': t.reason,
            'created_at': t.created_at.strftime('%Y-%m-%d %H:%M:%S'),
            'cashier': t.session.cashier_name
        } for t in trans_qs.order_by('-created_at')]
        
        # Get opening balance for the first session in the range
        if date_from:
            first_session = first_session.filter(start_time__date__gte=date_from)
        if date_to:
            first_session = first_session.filter(start_time__date__lte=date_to)
        if not date_from and not date_to:
            first_session = first_session.filter(start_time__date=today)
        
        opening_balance = first_session.order_by('start_time').first().opening_balance if first_session.exists() else 0
        
        from apps.wms.models import StockMove
        purchases_qs = StockMove.objects.filter(opco_id=opco_id, move_type='IN')
        if date_from:
            purchases_qs = purchases_qs.filter(created_at__date__gte=date_from)
        if date_to:
            purchases_qs = purchases_qs.filter(created_at__date__lte=date_to)
        if not date_from and not date_to:
            purchases_qs = purchases_qs.filter(created_at__date=today)
            
        total_purchases = purchases_qs.aggregate(
            total=Sum(F('quantity') * F('unit_cost'))
        )['total'] or 0

        total_cogs = POSOrderLine.objects.filter(order__in=orders).aggregate(
            total=Sum(F('qty') * F('material__standard_price'))
        )['total'] or 0

        # ERP-154: Include cash portion of split payments in dashboard cash_total
        split_cash_dash = 0
        split_orders_dash = list(orders.filter(payment_method='split').values_list('order_ref', 'id'))
        if split_orders_dash:
            from apps.accounting.models import GLEntry
            from django.db.models import Q
            vnos = [ref or f"POS-{oid}" for ref, oid in split_orders_dash]
            split_cash_dash = GLEntry.objects.filter(
                opco_id=opco_id, voucher_type='POSOrder', voucher_no__in=vnos, is_cancelled=False, debit__gt=0
            ).filter(
                Q(account__account_number__in=['1113', '1111']) | Q(account__account_type='CASH')
            ).aggregate(Sum('debit'))['debit__sum'] or 0
        effective_cash_total = float(cash_total) + float(split_cash_dash)

        return Response({
            'total_revenue': float(total_revenue),
            'cash_sales': effective_cash_total,
            'credit_sales': float(credit_total),
            'instapay_sales': float(instapay_total),
            'total_expenses': float(total_expenses),
            'total_inflows': float(total_inflow),
            'total_purchases': float(total_purchases),
            'total_cogs': float(total_cogs),
            'opening_balance': float(opening_balance),
            'gross_profit': float(total_revenue) - float(total_cogs),
            # ERP-163: Drawer cash is strictly opening + POS cash sales + cash inflows - POS cash outflows (NOT warehouse stock receipts)
            'net_income': float(opening_balance) + effective_cash_total + float(total_inflow) - float(total_expenses),
            'net_profit': float(total_revenue) - float(total_cogs) - float(total_expenses),
            'top_items': top_items,
            'ingredients': list(consumption.values()),
            'cash_transactions': cash_trans
        })

    @action(detail=False, methods=['get'])
    def cash_transactions(self, request):
        """جلب الحركات النقدية (المصروفات) للوردية الحالية أو لشركة معينة"""
        opco_id = request.query_params.get('opco')
        session_id = request.query_params.get('session')
        
        if not opco_id or opco_id in ['null', 'undefined']:
            return Response([])
        try:
            opco_id = int(opco_id)
        except (ValueError, TypeError):
            return Response([])
            
        from .models import POSCashTransaction
        queryset = POSCashTransaction.objects.filter(session__opco_id=opco_id)
        if session_id:
            queryset = queryset.filter(session_id=session_id)
        else:
            # افتراضياً نجلب حركات الوردية المفتوحة
            queryset = queryset.filter(session__is_closed=False)
            
        data = [{
            'id': t.id,
            'type': t.type,
            'amount': float(t.amount),
            'reason': t.reason,
            'created_at': t.created_at,
            'cashier': t.session.cashier_name,
            'is_transaction': True # علم لتمييزها في الواجهة
        } for t in queryset.order_by('-created_at')]
        
        return Response(data)

    @action(detail=False, methods=['get'])
    def last_session_balance(self, request):
        opco_id = request.query_params.get('opco')
        terminal_id = request.query_params.get('terminal')  # الـ terminal المحدد
        if not opco_id or opco_id in ['null', 'undefined']:
            return Response({'last_balance': 0.0})
        try:
            opco_id = int(opco_id)
        except (ValueError, TypeError):
            return Response({'last_balance': 0.0})

        from .models import POSSession
        qs = POSSession.objects.filter(opco_id=opco_id, is_closed=True)

        # فلترة بالـ terminal لو اتبعت — كل POS يشوف وردياته هو بس
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            try:
                qs = qs.filter(terminal_id=int(terminal_id))
            except (ValueError, TypeError):
                pass

        last_session = qs.order_by('-end_time').first()
        balance = float(last_session.actual_closing_balance) if last_session else 0.0
        return Response({'last_balance': balance})

    @action(detail=False, methods=['get'])
    def session_preview(self, request):
        opco_id = request.query_params.get('opco')
        if not opco_id or opco_id in ['null', 'undefined']:
            return Response({'error': 'No active session'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            opco_id = int(opco_id)
        except (ValueError, TypeError):
            return Response({'error': 'No active session'}, status=status.HTTP_400_BAD_REQUEST)
            
        terminal_id = request.query_params.get('terminal')
        
        # Enforce terminal access permission check
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            err_msg = check_terminal_permission(request.user, terminal_id, request.LANGUAGE_CODE)
            if err_msg:
                return Response({'error': err_msg}, status=status.HTTP_403_FORBIDDEN)

        session_qs = POSSession.objects.filter(opco_id=opco_id, is_closed=False)
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            session_qs = session_qs.filter(terminal_id=terminal_id)
            
        # Filter session_qs so non-superusers only see their own active sessions
        user = request.user
        if user and not user.is_superuser:
            from django.db.models import Q
            session_qs = session_qs.filter(
                Q(cashier_name=user.email) | Q(cashier_name=user.username)
            )

        session = session_qs.first()
        if not session:
            return Response({'error': 'No active session'}, status=status.HTTP_400_BAD_REQUEST)
        
        from .models import POSOrder
        from django.db.models import Sum, Q
        valid_statuses = ['paid', 'inprogress', 'done']
        orders = POSOrder.objects.filter(session=session, status__in=valid_statuses)
        total_sales = orders.aggregate(Sum('total_amount'))['total_amount__sum'] or 0
        cash_sales = float(orders.filter(payment_method='cash').aggregate(Sum('total_amount'))['total_amount__sum'] or 0)
        # ERP-154: Add cash portion of SPLIT payments to cash_sales & expected_cash
        split_orders = list(orders.filter(payment_method='split').values_list('order_ref', 'id'))
        if split_orders:
            from apps.accounting.models import GLEntry
            vnos = [ref or f"POS-{oid}" for ref, oid in split_orders]
            split_cash = GLEntry.objects.filter(
                opco_id=session.opco_id, voucher_type='POSOrder', voucher_no__in=vnos, is_cancelled=False, debit__gt=0
            ).filter(
                Q(account__account_number__in=['1113', '1111']) | Q(account__account_type='CASH')
            ).aggregate(Sum('debit'))['debit__sum'] or 0
            cash_sales += float(split_cash)
        instapay_sales = orders.filter(payment_method='instapay').aggregate(Sum('total_amount'))['total_amount__sum'] or 0
        credit_sales = orders.filter(payment_method='credit').aggregate(Sum('total_amount'))['total_amount__sum'] or 0
        # ERP-124: Include Cash In transactions in expected_cash preview
        cash_in = POSCashTransaction.objects.filter(session=session, type='IN').aggregate(Sum('amount'))['amount__sum'] or 0
        
        return Response({
            'opening_balance': session.opening_balance,
            'total_sales': total_sales,
            'cash_sales': cash_sales,
            'cash_in': cash_in,
            'instapay_sales': instapay_sales,
            'credit_sales': credit_sales,
            'total_expenses': session.total_expenses,
            'expected_cash': float(session.opening_balance) + float(cash_sales) + float(cash_in) - float(session.total_expenses),
            'cashier': session.cashier_name
        })

    @action(detail=False, methods=['post'])
    def close_session(self, request):
        opco_id = request.data.get('opco')
        if not opco_id or opco_id in ['null', 'undefined']:
            return Response({'error': 'No active session found'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            opco_id = int(opco_id)
        except (ValueError, TypeError):
            return Response({'error': 'No active session found'}, status=status.HTTP_400_BAD_REQUEST)
            
        actual_balance = float(request.data.get('actual_balance', 0))
        terminal_id = request.data.get('terminal')
        
        # Enforce terminal access permission check
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            err_msg = check_terminal_permission(request.user, terminal_id, request.LANGUAGE_CODE)
            if err_msg:
                return Response({'error': err_msg}, status=status.HTTP_403_FORBIDDEN)

        session_qs = POSSession.objects.filter(opco_id=opco_id, is_closed=False)
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            session_qs = session_qs.filter(terminal_id=terminal_id)
            
        # Filter session_qs so non-superusers only see their own active sessions
        user = request.user
        if user and not user.is_superuser:
            from django.db.models import Q
            session_qs = session_qs.filter(
                Q(cashier_name=user.email) | Q(cashier_name=user.username)
            )

        session = session_qs.first()
        
        if not session:
            return Response({'error': 'No active session found'}, status=status.HTTP_400_BAD_REQUEST)

        from django.db.models import Sum

        # ✋ منع إغلاق الوردية إذا كان هناك أوردر مفتوح (مسودة أو قيد التحضير) (ERP-139 bilingual)
        open_orders = POSOrder.objects.filter(session=session, status__in=['draft', 'inprogress'])
        if open_orders.exists():
            open_count = open_orders.count()
            return Response(
                {'error': f'Cannot close shift: there are {open_count} open order(s) not yet settled. Please complete or cancel them first. / لا يمكن إغلاق الوردية! يوجد {open_count} طلب مفتوح لم يتم تسويته بعد.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        valid_statuses = ['paid', 'inprogress', 'done']
        orders = POSOrder.objects.filter(session=session, status__in=valid_statuses)
        cash_sales = float(orders.filter(payment_method='cash').aggregate(Sum('total_amount'))['total_amount__sum'] or 0)
        # ERP-154: Include cash portion of SPLIT payments in close_session expected cash
        split_orders = list(orders.filter(payment_method='split').values_list('order_ref', 'id'))
        if split_orders:
            from apps.accounting.models import GLEntry
            from django.db.models import Q
            vnos = [ref or f"POS-{oid}" for ref, oid in split_orders]
            split_cash = GLEntry.objects.filter(
                opco_id=session.opco_id, voucher_type='POSOrder', voucher_no__in=vnos, is_cancelled=False, debit__gt=0
            ).filter(
                Q(account__account_number__in=['1113', '1111']) | Q(account__account_type='CASH')
            ).aggregate(Sum('debit'))['debit__sum'] or 0
            cash_sales += float(split_cash)
        total_sales = orders.aggregate(Sum('total_amount'))['total_amount__sum'] or 0
        cash_in = POSCashTransaction.objects.filter(session=session, type='IN').aggregate(Sum('amount'))['amount__sum'] or 0
        variance_reason = (request.data.get('variance_reason') or '').strip()

        session.actual_closing_balance = actual_balance
        session.total_sales = total_sales
        session.expected_closing_balance = float(session.opening_balance) + float(cash_sales) + float(cash_in) - float(session.total_expenses)

        session.is_closed = True
        session.end_time = timezone.now()
        session.save()

        # 📒 ERP-90: Post shift cash over/short variance to General Ledger
        difference = round(float(session.actual_closing_balance) - float(session.expected_closing_balance), 2)
        try:
            from decimal import Decimal
            from apps.accounting.models import Account, GLEntry
            variance_dec = Decimal(str(difference)).quantize(Decimal('0.01'))
            v_no = f"POS-SHIFT-{session.id}"
            if variance_dec != 0 and not GLEntry.objects.filter(opco=session.opco, voucher_type='POSSession', voucher_no=v_no).exists():
                cash_acc = (
                    Account.objects.filter(opco=session.opco, account_number='1113', is_group=False).first()
                    or Account.objects.filter(opco=session.opco, account_number='1111', is_group=False).first()
                    or Account.objects.filter(opco=session.opco, account_type='CASH', is_group=False).first()
                )
                posting_date = timezone.now().date()
                reason_suffix = f" ({variance_reason})" if variance_reason else ""
                if variance_dec < 0:
                    abs_var = abs(variance_dec)
                    shortage_acc = (
                        Account.objects.filter(opco=session.opco, account_number='5540', is_group=False).first()
                        or Account.objects.filter(opco=session.opco, root_type='EXPENSE', account_type='EXPENSE_ACCOUNT', is_group=False).first()
                        or Account.objects.filter(opco=session.opco, root_type='EXPENSE', is_group=False).first()
                    )
                    if cash_acc and shortage_acc:
                        GLEntry.objects.create(
                            opco=session.opco, posting_date=posting_date, account=shortage_acc,
                            debit=abs_var, credit=Decimal('0'),
                            voucher_type='POSSession', voucher_no=v_no,
                            remarks=f"POS Shift Cash Shortage {v_no}{reason_suffix}"
                        )
                        GLEntry.objects.create(
                            opco=session.opco, posting_date=posting_date, account=cash_acc,
                            debit=Decimal('0'), credit=abs_var,
                            voucher_type='POSSession', voucher_no=v_no,
                            remarks=f"POS Shift Cash Shortage {v_no}{reason_suffix}"
                        )
                else:
                    overage_acc = (
                        Account.objects.filter(opco=session.opco, account_number='4240', is_group=False).first()
                        or Account.objects.filter(opco=session.opco, root_type='INCOME', is_group=False).first()
                    )
                    if cash_acc and overage_acc:
                        GLEntry.objects.create(
                            opco=session.opco, posting_date=posting_date, account=cash_acc,
                            debit=variance_dec, credit=Decimal('0'),
                            voucher_type='POSSession', voucher_no=v_no,
                            remarks=f"POS Shift Cash Overage {v_no}{reason_suffix}"
                        )
                        GLEntry.objects.create(
                            opco=session.opco, posting_date=posting_date, account=overage_acc,
                            debit=Decimal('0'), credit=variance_dec,
                            voucher_type='POSSession', voucher_no=v_no,
                            remarks=f"POS Shift Cash Overage {v_no}{reason_suffix}"
                        )
        except Exception as var_err:
            print(f"[POS Shift Variance GL Warning] {var_err}")

        # 📒 ERP-133: Transfer counted closing cash from POS Till (1113) back to Main Cashbox (1111)
        try:
            from decimal import Decimal
            from apps.accounting.models import Account, GLEntry
            close_amt = Decimal(str(session.actual_closing_balance or 0)).quantize(Decimal('0.01'))
            close_v_no = f"POS-CLOSE-{session.id}"
            if close_amt > 0 and not GLEntry.objects.filter(opco=session.opco, voucher_type='POSSessionClose', voucher_no=close_v_no).exists():
                till_acc = Account.objects.filter(opco=session.opco, account_number='1113', is_group=False).first()
                main_cash = Account.objects.filter(opco=session.opco, account_number='1111', is_group=False).first()
                if till_acc and main_cash and till_acc.id != main_cash.id:
                    posting_date = timezone.now().date()
                    GLEntry.objects.create(
                        opco=session.opco, posting_date=posting_date, account=main_cash,
                        debit=close_amt, credit=Decimal('0'),
                        voucher_type='POSSessionClose', voucher_no=close_v_no,
                        remarks=f"POS Shift #{session.id} Closing Cash Handover to Safe"
                    )
                    GLEntry.objects.create(
                        opco=session.opco, posting_date=posting_date, account=till_acc,
                        debit=Decimal('0'), credit=close_amt,
                        voucher_type='POSSessionClose', voucher_no=close_v_no,
                        remarks=f"POS Shift #{session.id} Closing Cash Handover from Till"
                    )
                    main_cash.recalculate_balance()
                    till_acc.recalculate_balance()
        except Exception as close_gl_err:
            print(f"[POS Shift Close Cash Transfer GL Warning] {close_gl_err}")

        return Response({
            'success': True,
            'session_id': session.id,
            'opening_balance': session.opening_balance,
            'total_sales': total_sales,
            'cash_sales': cash_sales,
            'total_expenses': session.total_expenses,
            'expected_balance': session.expected_closing_balance,
            'actual_balance': session.actual_closing_balance,
            'difference': difference,
            'variance_reason': variance_reason,
            'cashier': session.cashier_name
        })


class RestaurantFloorViewSet(viewsets.ModelViewSet):
    queryset = RestaurantFloor.objects.all()
    serializer_class = RestaurantFloorSerializer

    def get_queryset(self):
        from apps.core.mixins import get_request_opco_id
        opco_id = get_request_opco_id(self.request)
        if not opco_id or opco_id == -1:
            return self.queryset.none()
        return self.queryset.filter(opco_id=opco_id).order_by('number')


class RestaurantTableViewSet(viewsets.ModelViewSet):
    queryset = RestaurantTable.objects.all()
    serializer_class = RestaurantTableSerializer

    def get_queryset(self):
        from apps.core.mixins import get_request_opco_id
        opco_id = get_request_opco_id(self.request)
        if not opco_id or opco_id == -1:
            return self.queryset.none()
        return self.queryset.filter(opco_id=opco_id).order_by('number')

    @action(detail=True, methods=['post'])
    def assign_order(self, request, pk=None):
        table = self.get_object()
        order_id = request.data.get('order_id')
        try:
            current_guests = int(request.data.get('current_guests', 1) or 1)
        except (ValueError, TypeError):
            return Response({'error': 'Invalid guest count.'}, status=status.HTTP_400_BAD_REQUEST)
        # ERP-137: Enforce table capacity (seats_limit) on server
        if current_guests <= 0:
            return Response({'error': 'Guest count must be at least 1.'}, status=status.HTTP_400_BAD_REQUEST)
        if table.seats_limit and current_guests > table.seats_limit:
            return Response({'error': f'Guest count ({current_guests}) exceeds table capacity ({table.seats_limit}).'}, status=status.HTTP_400_BAD_REQUEST)
        table.status = 'occupied'
        if order_id:
            table.active_order_id = int(order_id)
        table.current_guests = current_guests
        table.save()
        return Response({'success': True})

    @action(detail=True, methods=['post'])
    def release_table(self, request, pk=None):
        table = self.get_object()
        table.status = 'available'
        table.active_order = None
        table.current_guests = 0
        table.save()
        return Response({'success': True})


class POSTerminalViewSet(viewsets.ModelViewSet):
    queryset = POSTerminal.objects.all()
    serializer_class = POSTerminalSerializer

    def get_queryset(self):
        from apps.core.mixins import get_request_opco_id
        opco_id = get_request_opco_id(self.request)
        if not opco_id or opco_id == -1:
            return POSTerminal.objects.none()

        queryset = POSTerminal.objects.filter(opco_id=opco_id)
        if self.action in ['retrieve', 'update', 'partial_update', 'destroy'] or getattr(self, 'detail', False):
            return queryset

        if not queryset.exists():
            # Auto-create a default terminal matching company type (ERP-45)
            from apps.core.models import OpCo
            opco = OpCo.objects.filter(id=opco_id).first()
            if opco:
                ind_l = (getattr(opco, 'industry', '') or '').lower()
                name_l = (opco.name or '').lower()
                combined = f"{ind_l} {name_l}"
                is_retail = any(k in combined for k in ('retail', 'supermarket', 'grocery', 'store', 'shop', 'trading', 'تجارة', 'تجزئة', 'سوبرماركت'))
                is_restaurant = (not is_retail) and any(k in combined for k in ('restaurant', 'cafe', 'coffee', 'kitchen', 'f&b', 'fnb', 'bakery', 'مطعم', 'كافيه', 'مقهى', 'مخبز'))
                default_type = "RESTAURANT" if is_restaurant else "DIRECT"
                POSTerminal.objects.create(
                    opco=opco,
                    name="Main Terminal",
                    code="POS-01",
                    terminal_type=default_type
                )
                queryset = POSTerminal.objects.filter(opco_id=opco_id)
        return queryset.order_by('code')


class PromoCodeViewSet(viewsets.ModelViewSet):
    """
    إدارة أكواد العروض
    """
    queryset = PromoCode.objects.all()
    serializer_class = PromoCodeSerializer

    def get_queryset(self):
        opco_id = self.request.query_params.get('opco')
        if not opco_id or opco_id in ['null', 'undefined']:
            return PromoCode.objects.none()
        try:
            opco_id = int(opco_id)
        except (ValueError, TypeError):
            return PromoCode.objects.none()
        return PromoCode.objects.filter(opco_id=opco_id).order_by('code')

    @action(detail=False, methods=['post'])
    def validate_code(self, request):
        """
        التحقق من صحة كود العرض وإرجاع بيانات الخصم
        """
        from django.utils import timezone as tz
        opco_id = request.data.get('opco')
        code_text = (request.data.get('code') or '').strip().upper()
        order_total = float(request.data.get('order_total', 0))

        if not opco_id or not code_text:
            return Response({'error': 'بيانات ناقصة'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            promo = PromoCode.objects.get(opco_id=opco_id, code__iexact=code_text, is_active=True)
        except PromoCode.DoesNotExist:
            return Response({'error': 'كود العرض غير صحيح أو غير نشط.'}, status=status.HTTP_400_BAD_REQUEST)

        # التحقق من تاريخ انتهاء العرض
        if promo.expires_at and promo.expires_at < tz.now():
            return Response({'error': 'كود العرض منتهي الصلاحية.'}, status=status.HTTP_400_BAD_REQUEST)

        # التحقق من عدد الاستخدامات
        if promo.max_uses > 0 and promo.used_count >= promo.max_uses:
            return Response({'error': 'تم استخدام كود العرض بالكامل.'}, status=status.HTTP_400_BAD_REQUEST)

        # التحقق من الحد الأدنى للطلب
        if order_total < float(promo.min_order_amount):
            return Response({
                'error': f'الحد الأدنى لتطبيق هذا الكود هو {promo.min_order_amount} جنيه.'
            }, status=status.HTTP_400_BAD_REQUEST)

        # حساب مبلغ الخصم
        if promo.discount_type == 'percentage':
            discount_amount = round(order_total * float(promo.discount_value) / 100, 2)
        else:
            discount_amount = float(promo.discount_value)
        discount_amount = min(discount_amount, order_total)  # لا يتجاوز الإجمالي

        return Response({
            'valid': True,
            'promo_id': promo.id,
            'code': promo.code,
            'description': promo.description or promo.code,
            'discount_type': promo.discount_type,
            'discount_value': float(promo.discount_value),
            'discount_amount': discount_amount,
        })
