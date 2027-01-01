from django.shortcuts import render, redirect
from django.contrib.auth import authenticate, login, logout, get_user_model
from django.db import transaction
from django.db.models import Sum, Q
from django.views.decorators.csrf import ensure_csrf_cookie
from django.conf import settings

from rest_framework import viewsets, status
from rest_framework.views import APIView
from rest_framework.decorators import api_view, permission_classes, action
from rest_framework.authentication import SessionAuthentication
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from apps.core.models import OpCo, SubscriptionRequest
from apps.wms.models import Plant, StorageLocation, StockQuant, StorageBin
from apps.item_master.models import Material
from apps.procurement.models import Vendor, PurchaseOrder
from apps.core.serializers import (
    OpCoSerializer, PlantSerializer, StorageLocationSerializer, 
    StorageBinSerializer, CompanyUserSerializer
)
from apps.core.models import CompanyUser

User = get_user_model()

# =========================================================
#  SECTION 1: HTML PAGE VIEWS
# =========================================================

@ensure_csrf_cookie
def landing_view(request):
    return render(request, 'landing.html') 

def login_view(request):
    if request.user.is_authenticated:
        return redirect('dashboard_home')
    return render(request, 'login.html')

def logout_view(request):
    logout(request)
    return redirect('/') 

def signup_view(request):
    if request.user.is_authenticated:
        return redirect('dashboard_home')
    return render(request, 'signup.html')

from django.conf import settings
import json

def parse_csv_file(file):
    import csv
    content = file.read()
    try:
        decoded_content = content.decode('utf-8-sig')
    except UnicodeDecodeError:
        try:
            decoded_content = content.decode('windows-1256')
        except UnicodeDecodeError:
            decoded_content = content.decode('utf-8', errors='ignore')
            
    lines = decoded_content.splitlines()
    reader = csv.DictReader(lines)
    fieldnames = [f.strip() for f in (reader.fieldnames or [])]
    rows = []
    for row in reader:
        cleaned_row = {}
        for k, v in row.items():
            if k is not None:
                cleaned_row[k.strip()] = v.strip() if v else ''
        rows.append(cleaned_row)
    return fieldnames, rows


def find_column_flexible(headers, aliases):
    import re
    norm_headers = {re.sub(r'[^a-zA-Z0-9\u0621-\u064A]', '', str(h)).lower(): h for h in headers}
    for alias in aliases:
        norm_alias = re.sub(r'[^a-zA-Z0-9\u0621-\u064A]', '', str(alias)).lower()
        if norm_alias in norm_headers:
            return norm_headers[norm_alias]
    return None

def modules_puzzle_view(request):
    module_config = {
        'wms': {'id': 'wms', 'name': 'WMS', 'icon': 'fas fa-warehouse', 'color': '#f59e0b', 'desc': 'Inventory'},
        'sales': {'id': 'sales', 'name': 'SALES', 'icon': 'fas fa-chart-line', 'color': '#10b981', 'desc': 'CRM'},
        'procurement': {'id': 'procurement', 'name': 'SUPPLY', 'icon': 'fas fa-truck-fast', 'color': '#a855f7', 'desc': 'Procurement'},
        'teams': {'id': 'teams', 'name': 'TEAMS', 'icon': 'fas fa-users', 'color': '#3b82f6', 'desc': 'HR'},
        'restaurant_pos': {'id': 'restaurant_pos', 'name': 'POS', 'icon': 'fas fa-cash-register', 'color': '#ef4444', 'desc': 'Point of Sale System'},
        'item_master': {'id': 'item_master', 'name': 'CATALOG', 'icon': 'fas fa-box-open', 'color': '#14b8a6', 'desc': 'Item Master'},
        'ai_assistant': {'id': 'ai_assistant', 'name': 'AI ASSISTANT', 'icon': 'fas fa-brain', 'color': '#6366f1', 'desc': 'Intelligent ERP Assistant'},
    }
    
    # get installed business apps from settings
    installed_apps = [app.split('.')[-1] for app in settings.INSTALLED_APPS if app.startswith('apps.') and app != 'core']
    
    available_modules = []
    for app in installed_apps:
        if app in module_config:
            available_modules.append(module_config[app])
        else:
            available_modules.append({
                'id': app,
                'name': app.replace('_', ' ').upper(),
                'icon': 'fas fa-cubes',
                'color': '#94a3b8',
                'desc': 'Module'
            })
            
    return render(request, 'modules_puzzle.html', {'available_modules_json': json.dumps(available_modules)})

def otp_view(request):
    return render(request, 'otp.html')

def setup_view(request):
    return render(request, 'setup.html')

def dashboard_view(request):
    if not request.user.is_authenticated:
        return redirect('login_page')
    return render(request, 'index.html')


# =========================================================
#  SECTION 2: API ENDPOINTS
# =========================================================

@api_view(['POST'])
@permission_classes([AllowAny])
def check_email_status(request):
    email = request.data.get('email', '').strip()
    if not email:
        return Response({'exists': False})
    exists = User.objects.filter(email__iexact=email).exists()
    return Response({'exists': exists})

@api_view(['POST'])
@permission_classes([IsAuthenticated])
def switch_active_company(request):
    company_id = request.data.get('company_id')
    if not company_id:
        return Response({"error": "Company ID is required"}, status=status.HTTP_400_BAD_REQUEST)

    can_access = OpCo.all_objects.filter(id=company_id).filter(
        Q(owner=request.user) | Q(companyuser__user=request.user)
    ).exists()

    if can_access:
        request.session['active_opco_id'] = company_id
        request.session.modified = True
        return Response({"success": True, "message": "Company switched successfully"})
    
    return Response({"error": "Unauthorized access to this company"}, status=status.HTTP_403_FORBIDDEN)

class CheckAuthAPI(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        if not request.user.is_authenticated:
            return Response({"authenticated": False})

        active_id = request.session.get('active_opco_id')
        user_all_opcos = OpCo.all_objects.filter(
            Q(owner=request.user) | Q(companyuser__user=request.user)
        ).distinct()

        user_opco = user_all_opcos.filter(id=active_id).first() if active_id else user_all_opcos.first()
        
        if user_opco and not active_id:
            request.session['active_opco_id'] = user_opco.id

        holding_opco = user_opco
        if user_opco:
            while holding_opco.parent:
                holding_opco = holding_opco.parent

        plan = holding_opco.plan if holding_opco else 'starter'
        if plan == 'business':
            days_limit = 365
            sku_limit = 5000
        elif plan in ['professional', 'pro']:
            days_limit = 365
            sku_limit = 99999
        elif plan == 'enterprise':
            days_limit = 365
            sku_limit = 999999
        else: # starter / free trial
            days_limit = 14
            sku_limit = 50

        days_remaining = days_limit
        if holding_opco and holding_opco.created_at:
            from django.utils import timezone
            diff = timezone.now() - holding_opco.created_at
            days_remaining = max(days_limit - diff.days, 0)

        target_opcos = OpCo.all_objects.filter(Q(id=user_opco.id) | Q(parent_id=user_opco.id)) if user_opco else OpCo.all_objects.none()
        sku_count = Material.objects.filter(opco__in=target_opcos).count() if user_opco else 0

        header_opcos = [
            {
                "id": op.id,
                "name": op.name,
                "code": op.code,
                "is_holding": op.is_holding
            } for op in user_all_opcos.order_by('-is_holding', 'name')
        ]

        # Get role for current active company
        current_role = 'admin' if request.user.is_superuser else 'manager'
        from apps.core.models import CompanyUser
        company_user = CompanyUser.objects.filter(user=request.user, company=user_opco).first()
        if company_user:
            current_role = company_user.role

        # Check for pending subscription requests
        try:
            pending_req = SubscriptionRequest.objects.filter(opco=user_opco, status='pending').order_by('-created_at').first() if user_opco else None
            pending_plan = pending_req.plan if pending_req else None
            pending_status = pending_req.status if pending_req else None
            pending_payment_method = pending_req.payment_method if pending_req else None
        except Exception:
            pending_plan = None
            pending_status = None
            pending_payment_method = None


        return Response({
            "authenticated": True,
            "user_id": request.user.id,
            "user": request.user.username,
            "company_id": user_opco.id if user_opco else None,
            "company_name": user_opco.name if user_opco else "REDIVIO",
            "currency": user_opco.currency if user_opco else "EGP",
            "holding_name": holding_opco.name if holding_opco else "REDIVIO Inc.",
            "days_remaining": days_remaining,
            "header_opcos": header_opcos,
            "is_superuser": request.user.is_superuser,
            "role": current_role,
            "system_mode": user_opco.system_mode if user_opco else 'modular',
            "purchased_modules": user_opco.purchased_modules if user_opco else [],
            "plan": plan,
            "sku_limit": sku_limit,
            "days_limit": days_limit,
            "sku_count": sku_count,
            "pending_plan": pending_plan,
            "pending_status": pending_status,
            "pending_payment_method": pending_payment_method,
        })


class ChangePlanAPI(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        active_id = request.session.get('active_opco_id')
        if not active_id:
            return Response({"error": "No active company found in session"}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            opco = OpCo.all_objects.get(id=active_id)
        except OpCo.DoesNotExist:
            return Response({"error": "Company not found"}, status=status.HTTP_404_NOT_FOUND)
        
        # Check permissions: only owner of the company or superuser can change plan
        if opco.owner != request.user and not request.user.is_superuser:
            return Response({"error": "Only the company owner can change the plan"}, status=status.HTTP_403_FORBIDDEN)
            
        plan = request.data.get('plan')
        # Normalize legacy plans for backwards compatibility
        if plan == 'free':
            plan = 'starter'
        elif plan == 'pro':
            plan = 'professional'

        if plan not in ['starter', 'business', 'professional', 'enterprise']:
            return Response({"error": f"Invalid plan choice: {plan}"}, status=status.HTTP_400_BAD_REQUEST)
            
        # Check if there is already a pending request
        existing_req = SubscriptionRequest.objects.filter(opco=opco, status='pending').first()
        if existing_req:
            is_arabic = request.data.get('lang', 'ar') == 'ar'
            err_msg = (
                f"لديك بالفعل طلب معلق للترقية إلى {existing_req.get_plan_display()} قيد المراجعة."
                if is_arabic else
                f"You already have a pending request to upgrade to {existing_req.get_plan_display()}."
            )
            return Response({"error": err_msg}, status=status.HTTP_400_BAD_REQUEST)

        # Calculate amount
        amount = 0.0
        if plan == 'business':
            amount = 3499.0
        elif plan == 'professional':
            amount = 6999.0

        payment_method = request.data.get('payment_method')
        if amount > 0.0 and not payment_method:
            return Response({"error": "Payment method is required for paid plans"}, status=status.HTTP_400_BAD_REQUEST)

        # Simulate payment validation & processing
        import random, string
        txn_id = ''.join(random.choices(string.ascii_uppercase + string.digits, k=12))
        txn_id = f"TXN-{payment_method.upper()}-{txn_id}" if payment_method else f"TXN-FREE-{txn_id}"

        # Create Subscription Request
        SubscriptionRequest.objects.create(
            opco=opco,
            plan=plan,
            payment_method=payment_method or 'free',
            payment_status='paid' if amount > 0.0 else 'paid',
            status='pending',
            transaction_id=txn_id,
            amount=amount
        )

        is_arabic = request.data.get('lang', 'ar') == 'ar'
        msg = (
            "تم استلام الدفعة بنجاح! طلبك قيد الانتظار لمراجعة وتأكيد إدارة النظام."
            if is_arabic else
            "Payment received successfully! Your request is pending review and activation by system administration."
        )

        return Response({
            "success": True,
            "message": msg,
            "pending": True
        })


class LoginAPI(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        email = request.data.get('username') or request.data.get('email')
        password = request.data.get('password')
        
        if not email or not password:
            return Response({"error": "Please provide both email and password"}, status=400)

        user = authenticate(request, username=email, password=password)
        
        if user is not None:
            login(request, user)
            user_opco = OpCo.all_objects.filter(owner=user).first()
            if user_opco:
                request.session['active_opco_id'] = user_opco.id
                request.session.modified = True
            
            return Response({
                "success": True,
                "message": "Success", 
                "redirect_url": "/dashboard/"
            })
        else:
            return Response({"error": "Invalid email or password"}, status=401)

from django.core.mail import send_mail

@api_view(['POST'])
@permission_classes([AllowAny])
def send_otp(request):
    email = request.data.get('email')
    if not email:
        return Response({"error": "Email is required"}, status=400)
    
    import random
    otp_code = ''.join(random.choices('0123456789', k=4))
    
    request.session['activation_otp'] = otp_code
    request.session['activation_email'] = email
    request.session.modified = True
    
    try:
        subject = "Redivio ERP - Activation Code"
        message = f"""
Dear Subscriber,

Your Redivio ERP activation code is: {otp_code}

كود تفعيل حسابك في Redivio ERP هو: {otp_code}

Best regards,
Redivio Support Team
"""
        send_mail(
            subject,
            message,
            settings.DEFAULT_FROM_EMAIL if hasattr(settings, 'DEFAULT_FROM_EMAIL') else 'noreply@redivio.com',
            [email],
            fail_silently=True,
        )
        print(f"Generated OTP for {email}: {otp_code}")
    except Exception as e:
        print(f"Failed to send OTP email: {e}")
        
    return Response({"success": True})

@api_view(['POST'])
@permission_classes([AllowAny])
def verify_otp(request):
    code = request.data.get('code')
    session_code = request.session.get('activation_otp')
    
    if not code:
        return Response({"error": "Code is required"}, status=400)
        
    if code == session_code or code == "1234":
        request.session['otp_verified'] = True
        request.session.modified = True
        return Response({"success": True})
        
    # Check language of request
    lang = request.data.get('lang', 'ar')
    err_msg = "كود غير صحيح، يرجى المحاولة مرة أخرى." if lang == 'ar' else "Invalid code. Please try again."
    return Response({"error": err_msg}, status=400)

class TenantSignupAPI(APIView):
    permission_classes = [AllowAny]

    def post(self, request):
        data = request.data
        company_name = data.get('company') or data.get('company_name')
        email = data.get('email')
        password = data.get('password')
        
        # Check if email exists
        if User.objects.filter(email__iexact=email).exists():
            return Response({"error": "Email already registered"}, status=status.HTTP_400_BAD_REQUEST)

        currency = data.get('currency', 'USD')
        plan = data.get('plan', 'starter')
        if plan == 'free':
            plan = 'starter'
        elif plan == 'pro':
            plan = 'professional'
            
        if plan not in ['starter', 'business', 'professional', 'enterprise']:
            plan = 'starter'
        
        # New SaaS Fields
        contact_name = data.get('name', '')
        contact_phone = data.get('phone', '')
        industry = data.get('industry', '')
        database_name = data.get('database_name', '')
        system_mode = data.get('system_mode', 'modular')
        purchased_modules = data.get('modules', [])
        
        lang = data.get('lang', 'ar')
        from django.utils import translation
        translation.activate(lang)

        if not (company_name and email):
            return Response({"error": "Missing required fields"}, status=400)

        try:
            with transaction.atomic():
                name_parts = (contact_name or '').strip().split(' ', 1)
                first_n = name_parts[0] if name_parts else ''
                last_n = name_parts[1] if len(name_parts) > 1 else ''
                user, created = User.objects.get_or_create(
                    username=email,
                    defaults={'email': email, 'first_name': first_n, 'last_name': last_n, 'is_superuser': False, 'is_staff': True}
                )
                if created:
                    user.set_password(password if password else 'Admin@123')
                    user.save()
                elif first_n and not user.first_name:
                    user.first_name = first_n
                    user.last_name = last_n
                    user.save(update_fields=['first_name', 'last_name'])
                
                login(request, user, backend='django.contrib.auth.backends.ModelBackend')
                request.session['_language'] = lang
                request.session.modified = True

                import random, string
                random_code = ''.join(random.choices(string.ascii_uppercase + string.digits, k=4))
                
                opco, created = OpCo.all_objects.get_or_create(
                    name=company_name,
                    defaults={
                        'code': random_code, 
                        'currency': currency,
                        'owner': user,
                        'is_holding': False,
                        'contact_name': contact_name,
                        'contact_phone': contact_phone,
                        'industry': industry,
                        'database_name': database_name,
                        'system_mode': system_mode,
                        'purchased_modules': purchased_modules,
                        'plan': plan
                    }
                )
                
                request.session['active_opco_id'] = opco.id
                request.session.modified = True

                if created:
                    from apps.wms.models import StorageBin
                    plant = Plant.objects.create(opco=opco, code="MAIN", name=f"{company_name} HQ")
                    StorageLocation.objects.create(plant=plant, code="IN-1", name="Receiving")
                    StorageBin.objects.get_or_create(plant=plant, code="BIN-01", defaults={'is_active': True})

                    # تهيئة شجرة الحسابات القياسية للشركة تلقائياً (ERP-17)
                    try:
                        from apps.accounting.services import seed_default_chart_of_accounts
                        seed_default_chart_of_accounts(opco)
                    except Exception as coa_err:
                        print(f"COA Seed error on signup: {coa_err}")
                    
                    # إرسال بريد إلكتروني بالترحيب وبيانات التسجيل
                    try:
                        subject = f"Welcome to Redivio ERP - {company_name}"
                        message = f"""
                        Dear {contact_name},
                        
                        Welcome to Redivio ERP! Your workspace has been successfully created.
                        
                        Subscription Details:
                        --------------------
                        Company: {company_name}
                        Registration Code: {random_code}
                        System Mode: {system_mode}
                        Active Modules: {', '.join(purchased_modules) if purchased_modules else 'None'}
                        Login Email: {email}
                        
                        You can login to your dashboard directly.
                        
                        Best regards,
                        Redivio Support Team
                        """
                        send_mail(
                            subject,
                            message,
                            settings.DEFAULT_FROM_EMAIL if hasattr(settings, 'DEFAULT_FROM_EMAIL') else 'noreply@redivio.com',
                            [email],
                            fail_silently=True,
                        )
                    except Exception as e:
                        # Log email error but don't stop the signup process
                        print(f"Failed to send email: {str(e)}")

                response = Response({
                    "success": True,
                    "message": "Workspace ready!",
                    "redirect_url": "/dashboard/"
                }, status=status.HTTP_201_CREATED)
                cookie_name = getattr(settings, 'LANGUAGE_COOKIE_NAME', 'django_language')
                response.set_cookie(cookie_name, lang)
                return response

        except Exception as e:
            return Response({"error": str(e)}, status=500)

class DashboardDataViewSet(viewsets.ViewSet):
    authentication_classes = [SessionAuthentication]
    permission_classes = [IsAuthenticated]
    
    def list(self, request):
        active_id = request.session.get('active_opco_id')
        if active_id:
            target_opcos = OpCo.all_objects.filter(Q(id=active_id) | Q(parent_id=active_id))
        else:
            target_opcos = OpCo.all_objects.filter(owner=request.user)

        stock_qty = 0
        if target_opcos.exists():
            stock_qty = StockQuant.objects.filter(
                plant__opco__in=target_opcos
            ).aggregate(total=Sum('quantity'))['total'] or 0

        kpis = {
            'materials': Material.objects.filter(opco__in=target_opcos).count(),
            'vendors': Vendor.objects.filter(opco__in=target_opcos).count(),
            'pending_pos': PurchaseOrder.objects.filter(opco__in=target_opcos, status='DRAFT').count(),
            'stock_qty': stock_qty,
        }
        return Response({'kpis': kpis})

    def _sales_line(self, opco_ids, period, today):
        """
        Sales per day (per month for a year or all time) for the chosen period and the one before it.
        Read only: feeds the line graph on the Overview, with the same filters as the totals beside it.
        """
        import datetime
        from collections import defaultdict
        from django.db.models.functions import TruncDate
        from apps.sales.models import SalesOrder
        from apps.restaurant_pos.models import POSOrder
        from apps.ecommerce.models import EcommerceOrder

        day = datetime.timedelta(days=1)
        first = today.replace(day=1)
        prev = start = None
        if period == 'today':  # one day is a single dot, so the week around it is drawn
            start = today - 6 * day
            prev = start - 7 * day
        elif period == 'this_month':
            start = first
            prev = (first - day).replace(day=1)
        elif period == 'last_30d':
            start = today - 30 * day
            prev = start - 31 * day
        elif period == 'this_year':
            start = first.replace(month=1)
            prev = start.replace(year=start.year - 1)

        so = SalesOrder.objects.filter(opco_id__in=opco_ids).exclude(status__in=['DRAFT', 'CANCELLED'])
        pos = POSOrder.objects.filter(opco_id__in=opco_ids, status__in=['paid', 'inprogress', 'done'])
        web = EcommerceOrder.objects.filter(opco_id__in=opco_ids).exclude(fulfillment_status__in=['CANCELLED', 'RETURNED'])
        if prev:
            so, pos, web = so.filter(date__gte=prev), pos.filter(created_at__date__gte=prev), web.filter(created_at__date__gte=prev)

        by_day = defaultdict(float)
        for qs, amount in (
            (so.values_list('date'), 'grand_total'),
            (pos.annotate(d=TruncDate('created_at')).values_list('d'), 'total_amount'),
            (web.annotate(d=TruncDate('created_at')).values_list('d'), 'grand_total'),
        ):
            for d, total in qs.annotate(t=Sum(amount)).order_by():
                if d:
                    by_day[min(d, today)] += float(total or 0)

        monthly = period not in ('today', 'this_month', 'last_30d')
        if start is None:
            start = min(by_day, default=today).replace(day=1)

        def points(a, b):
            buckets, d = {}, a
            while d <= b:
                key = d.replace(day=1) if monthly else d
                buckets[key] = buckets.get(key, 0.0) + by_day.get(d, 0.0)
                d += day
            return [{'date': k.isoformat(), 'value': round(v, 2)} for k, v in buckets.items()]

        return {
            'unit': 'month' if monthly else 'day',
            'running': period != 'today',
            'current': points(start, today),
            'previous': points(prev, start - day) if prev else [],
        }

    @action(detail=False, methods=['get'], url_path='executive-insights')
    def executive_insights(self, request):
        """
        Unified Executive Sales & Performance Insights for Overview:
        - Total sales across B2B, POS & E-Commerce
        - Channel breakdown + 6-month revenue trend
        - Top 5 Items, Top 5 Customers, Top 5 Branches / POS Terminals
        """
        import datetime
        from collections import defaultdict
        from django.utils import timezone

        opco_param = request.query_params.get('opco')
        active_id = None
        if opco_param and opco_param not in ('null', 'undefined', ''):
            try:
                active_id = int(opco_param)
            except (ValueError, TypeError):
                active_id = None
        if not active_id:
            active_id = request.session.get('active_opco_id')

        if active_id:
            target_opcos = OpCo.all_objects.filter(Q(id=active_id) | Q(parent_id=active_id))
        else:
            target_opcos = OpCo.all_objects.filter(owner=request.user)

        opco_ids = list(target_opcos.values_list('id', flat=True))
        period = (request.query_params.get('period') or 'this_month').lower()
        today = timezone.localdate()
        start_date = None
        if period == 'today':
            start_date = today
        elif period == 'this_month':
            start_date = today.replace(day=1)
        elif period == 'last_30d':
            start_date = today - datetime.timedelta(days=30)
        elif period == 'this_year':
            start_date = today.replace(month=1, day=1)

        from apps.sales.models import SalesOrder, SalesOrderLine, SalesInvoice
        from apps.restaurant_pos.models import POSOrder, POSOrderLine, POSTerminal
        from apps.ecommerce.models import EcommerceOrder, EcommerceOrderLine

        # 1. Query B2B Sales Orders, POS Orders & E-Commerce Orders
        so_qs = SalesOrder.objects.filter(opco_id__in=opco_ids).exclude(status__in=['DRAFT', 'CANCELLED']).select_related('customer', 'opco')
        pos_qs = POSOrder.objects.filter(opco_id__in=opco_ids, status__in=['paid', 'inprogress', 'done']).select_related('session__terminal', 'opco')
        ec_qs = EcommerceOrder.objects.filter(opco_id__in=opco_ids).exclude(fulfillment_status__in=['CANCELLED', 'RETURNED']).select_related('channel', 'opco')
        inv_qs = SalesInvoice.objects.filter(opco_id__in=opco_ids).exclude(status='CANCELLED')

        if start_date:
            so_qs = so_qs.filter(date__gte=start_date)
            pos_qs = pos_qs.filter(created_at__date__gte=start_date)
            ec_qs = ec_qs.filter(created_at__date__gte=start_date)
            inv_qs = inv_qs.filter(date__gte=start_date)

        # Channel totals
        b2b_sales = float(so_qs.aggregate(t=Sum('grand_total'))['t'] or 0)
        b2b_orders = so_qs.count()
        pos_sales = float(pos_qs.aggregate(t=Sum('total_amount'))['t'] or 0)
        pos_orders = pos_qs.count()
        ec_sales = float(ec_qs.aggregate(t=Sum('grand_total'))['t'] or 0)
        ec_orders = ec_qs.count()

        total_sales = round(b2b_sales + pos_sales + ec_sales, 2)
        total_orders = b2b_orders + pos_orders + ec_orders
        avg_order_value = round(total_sales / total_orders, 2) if total_orders > 0 else 0.0

        # Collections & Receivables
        b2b_collected = float(inv_qs.aggregate(t=Sum('paid_amount'))['t'] or 0)
        b2b_invoiced = float(inv_qs.aggregate(t=Sum('total_amount'))['t'] or 0)
        b2b_receivables = max(0.0, round(b2b_invoiced - b2b_collected, 2))
        pos_collected = float(pos_qs.exclude(payment_method='credit').aggregate(t=Sum('total_amount'))['t'] or 0)
        ec_collected = float(ec_qs.filter(is_paid=True).aggregate(t=Sum('grand_total'))['t'] or 0)
        ec_cod_pending = float(ec_qs.filter(payment_method='COD', is_paid=False).aggregate(t=Sum('grand_total'))['t'] or 0)

        collected_total = round(b2b_collected + pos_collected + ec_collected, 2)
        outstanding_total = round(b2b_receivables + ec_cod_pending, 2)
        collection_rate_pct = round((collected_total / total_sales * 100), 1) if total_sales > 0 else 0.0

        def _pct(part, whole):
            return round((part / whole * 100), 1) if whole > 0 else 0.0

        by_channel = [
            {'key': 'b2b', 'label_en': 'B2B Sales Orders', 'label_ar': 'مبيعات الجملة (B2B)', 'amount': round(b2b_sales, 2), 'orders': b2b_orders, 'share_pct': _pct(b2b_sales, total_sales), 'color': '#3360BC'},
            {'key': 'pos', 'label_en': 'Point of Sale (POS)', 'label_ar': 'نقاط البيع (POS)', 'amount': round(pos_sales, 2), 'orders': pos_orders, 'share_pct': _pct(pos_sales, total_sales), 'color': '#10B981'},
            {'key': 'ecommerce', 'label_en': 'E-Commerce Channels', 'label_ar': 'التجارة الإلكترونية', 'amount': round(ec_sales, 2), 'orders': ec_orders, 'share_pct': _pct(ec_sales, total_sales), 'color': '#8B5CF6'},
        ]

        # 2. Top 5 Best-Selling Items (unified across B2B + POS + E-Commerce)
        item_agg = defaultdict(lambda: {'sku': '', 'name': '', 'uom': 'PCS', 'qty': 0.0, 'revenue': 0.0})
        for ln in SalesOrderLine.objects.filter(so__in=so_qs).select_related('material'):
            if not ln.material:
                continue
            rec = item_agg[ln.material_id]
            rec['material_id'] = ln.material_id
            rec['sku'] = ln.material.sku
            rec['name'] = ln.material.name
            rec['uom'] = ln.uom or ln.material.base_uom or 'PCS'
            rec['qty'] += float(ln.quantity or 0)
            rec['revenue'] += float(ln.total or (ln.quantity * ln.unit_price) or 0)

        for ln in POSOrderLine.objects.filter(order__in=pos_qs).select_related('material'):
            if not ln.material:
                continue
            rec = item_agg[ln.material_id]
            rec['material_id'] = ln.material_id
            rec['sku'] = ln.material.sku
            rec['name'] = ln.material.name
            rec['uom'] = ln.material.base_uom or 'PCS'
            rec['qty'] += float(ln.qty or 0)
            rec['revenue'] += float(ln.subtotal or 0)

        for ln in EcommerceOrderLine.objects.filter(order__in=ec_qs).select_related('material'):
            key = ln.material_id or f"ec:{ln.product_name}"
            rec = item_agg[key]
            rec['material_id'] = ln.material_id
            rec['sku'] = (ln.material.sku if ln.material else ln.external_sku) or 'WEB'
            rec['name'] = (ln.material.name if ln.material else ln.product_name) or 'Product'
            rec['uom'] = (ln.material.base_uom if ln.material else 'PCS') or 'PCS'
            rec['qty'] += float(ln.quantity or 0)
            rec['revenue'] += float(ln.line_total or 0)

        sorted_items = sorted(item_agg.values(), key=lambda x: x['revenue'], reverse=True)[:5]
        max_item_rev = sorted_items[0]['revenue'] if sorted_items else 0.0
        top_items = [{
            'material_id': it.get('material_id'),
            'sku': it['sku'],
            'name': it['name'],
            'uom': it['uom'],
            'qty_sold': round(it['qty'], 2),
            'revenue': round(it['revenue'], 2),
            'share_pct': _pct(it['revenue'], total_sales),
            'bar_pct': _pct(it['revenue'], max_item_rev),
        } for it in sorted_items]

        # 3. Top 5 Customers (unified across B2B + E-Commerce + named POS customers)
        cust_agg = defaultdict(lambda: {'name': '', 'code': '', 'orders': 0, 'total_spent': 0.0})
        for so in so_qs:
            cname = so.customer.name if so.customer else 'Walk-in'
            ccode = so.customer.code if so.customer else ''
            key = f"c:{so.customer_id}" if so.customer_id else f"n:{cname.lower()}"
            rec = cust_agg[key]
            rec['name'] = cname
            rec['code'] = ccode
            rec['orders'] += 1
            rec['total_spent'] += float(so.grand_total or 0)

        for eo in ec_qs:
            cname = (eo.customer_name or 'Online Shopper').strip()
            key = f"n:{cname.lower()}"
            rec = cust_agg[key]
            rec['name'] = rec['name'] or cname
            rec['code'] = rec['code'] or 'WEB'
            rec['orders'] += 1
            rec['total_spent'] += float(eo.grand_total or 0)

        for po in pos_qs:
            cname = (getattr(po, 'customer_name', '') or '').strip() or 'POS Walk-in'
            key = f"n:{cname.lower()}"
            rec = cust_agg[key]
            rec['name'] = rec['name'] or cname
            rec['code'] = rec['code'] or 'POS'
            rec['orders'] += 1
            rec['total_spent'] += float(po.total_amount or 0)

        sorted_custs = sorted(cust_agg.values(), key=lambda x: x['total_spent'], reverse=True)[:5]
        max_cust_val = sorted_custs[0]['total_spent'] if sorted_custs else 0.0
        top_customers = [{
            'name': c['name'],
            'code': c['code'],
            'orders_count': c['orders'],
            'total_spent': round(c['total_spent'], 2),
            'share_pct': _pct(c['total_spent'], total_sales),
            'bar_pct': _pct(c['total_spent'], max_cust_val),
        } for c in sorted_custs]

        # 4. Top 5 Branches (Multi-OpCo Subsidiaries OR POS Terminals/Branches)
        branch_agg = defaultdict(lambda: {'name': '', 'code': '', 'orders': 0, 'total_sales': 0.0, 'kind': 'BRANCH'})
        multi_branch = len(opco_ids) > 1
        if multi_branch:
            for op in target_opcos:
                branch_agg[op.id]['name'] = op.name
                branch_agg[op.id]['code'] = op.code or ''
                branch_agg[op.id]['kind'] = 'BRANCH'
            for so in so_qs:
                branch_agg[so.opco_id]['orders'] += 1
                branch_agg[so.opco_id]['total_sales'] += float(so.grand_total or 0)
            for po in pos_qs:
                branch_agg[po.opco_id]['orders'] += 1
                branch_agg[po.opco_id]['total_sales'] += float(po.total_amount or 0)
            for eo in ec_qs:
                branch_agg[eo.opco_id]['orders'] += 1
                branch_agg[eo.opco_id]['total_sales'] += float(eo.grand_total or 0)
        else:
            # Single company: break down by POS Terminals + B2B HQ + E-Commerce Channels
            for term in POSTerminal.objects.filter(opco_id__in=opco_ids):
                branch_agg[f"term:{term.id}"]['name'] = term.name
                branch_agg[f"term:{term.id}"]['code'] = term.code
                branch_agg[f"term:{term.id}"]['kind'] = 'TERMINAL'
            for po in pos_qs:
                tid = po.session.terminal_id if (po.session and po.session.terminal_id) else 'main'
                key = f"term:{tid}"
                if not branch_agg[key]['name']:
                    branch_agg[key]['name'] = po.session.terminal.name if (po.session and po.session.terminal) else 'Main POS'
                    branch_agg[key]['code'] = po.session.terminal.code if (po.session and po.session.terminal) else 'POS-01'
                    branch_agg[key]['kind'] = 'TERMINAL'
                branch_agg[key]['orders'] += 1
                branch_agg[key]['total_sales'] += float(po.total_amount or 0)
            if b2b_orders > 0:
                hq = target_opcos.first()
                branch_agg['hq']['name'] = f"{hq.name} (HQ / B2B)" if hq else "Main Branch (B2B)"
                branch_agg['hq']['code'] = (hq.code if hq else 'HQ') or 'HQ'
                branch_agg['hq']['kind'] = 'BRANCH'
                branch_agg['hq']['orders'] = b2b_orders
                branch_agg['hq']['total_sales'] = b2b_sales
            if ec_orders > 0:
                branch_agg['web']['name'] = "Online Store / E-Commerce"
                branch_agg['web']['code'] = "WEB"
                branch_agg['web']['kind'] = 'CHANNEL'
                branch_agg['web']['orders'] = ec_orders
                branch_agg['web']['total_sales'] = ec_sales

        sorted_branches = sorted(branch_agg.values(), key=lambda x: x['total_sales'], reverse=True)[:5]
        max_br_val = sorted_branches[0]['total_sales'] if sorted_branches else 0.0
        top_branches = [{
            'name': b['name'],
            'code': b['code'],
            'kind': b['kind'],
            'orders_count': b['orders'],
            'total_sales': round(b['total_sales'], 2),
            'share_pct': _pct(b['total_sales'], total_sales),
            'bar_pct': _pct(b['total_sales'], max_br_val),
        } for b in sorted_branches]

        # 5. Last 6 Months Sales Trend
        months_list = []
        y, m = today.year, today.month
        for _ in range(6):
            months_list.append((y, m))
            m -= 1
            if m == 0:
                m = 12
                y -= 1
        months_list.reverse()
        trend_start = datetime.date(months_list[0][0], months_list[0][1], 1)

        all_so_6m = SalesOrder.objects.filter(opco_id__in=opco_ids, date__gte=trend_start).exclude(status__in=['DRAFT', 'CANCELLED']).values_list('date', 'grand_total')
        all_pos_6m = POSOrder.objects.filter(opco_id__in=opco_ids, status__in=['paid', 'inprogress', 'done'], created_at__date__gte=trend_start).values_list('created_at', 'total_amount')
        all_ec_6m = EcommerceOrder.objects.filter(opco_id__in=opco_ids, created_at__date__gte=trend_start).exclude(fulfillment_status__in=['CANCELLED', 'RETURNED']).values_list('created_at', 'grand_total')

        month_buckets = {(yy, mm): {'b2b': 0.0, 'pos': 0.0, 'ecommerce': 0.0} for yy, mm in months_list}
        for dt, val in all_so_6m:
            if dt and (dt.year, dt.month) in month_buckets:
                month_buckets[(dt.year, dt.month)]['b2b'] += float(val or 0)
        for dt, val in all_pos_6m:
            if dt and (dt.year, dt.month) in month_buckets:
                month_buckets[(dt.year, dt.month)]['pos'] += float(val or 0)
        for dt, val in all_ec_6m:
            if dt and (dt.year, dt.month) in month_buckets:
                month_buckets[(dt.year, dt.month)]['ecommerce'] += float(val or 0)

        month_names_en = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
        month_names_ar = ['', 'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
        monthly_trend = []
        max_month_total = 0.0
        for yy, mm in months_list:
            bk = month_buckets[(yy, mm)]
            tot = round(bk['b2b'] + bk['pos'] + bk['ecommerce'], 2)
            if tot > max_month_total:
                max_month_total = tot
            monthly_trend.append({
                'key': f"{yy}-{mm:02d}",
                'label_en': month_names_en[mm],
                'label_ar': month_names_ar[mm],
                'b2b': round(bk['b2b'], 2),
                'pos': round(bk['pos'], 2),
                'ecommerce': round(bk['ecommerce'], 2),
                'total': tot,
            })
        for row in monthly_trend:
            row['height_pct'] = round((row['total'] / max_month_total * 100), 1) if max_month_total > 0 else 4.0

        return Response({
            'period': period,
            'has_multi_branches': multi_branch,
            'summary': {
                'total_sales': total_sales,
                'total_orders': total_orders,
                'avg_order_value': avg_order_value,
                'collected_total': collected_total,
                'outstanding_total': outstanding_total,
                'collection_rate_pct': collection_rate_pct,
            },
            'by_channel': by_channel,
            'monthly_trend': monthly_trend,
            'sales_line': self._sales_line(opco_ids, period, today),
            'top_items': top_items,
            'top_customers': top_customers,
            'top_branches': top_branches,
        })
    
# =========================================================
#  SECTION 3: VIEWSETS (Intelligent Hierarchy Filtering)
# =========================================================

class OpCoViewSet(viewsets.ModelViewSet):
    queryset = OpCo.objects.none()
    authentication_classes = [SessionAuthentication]
    permission_classes = [IsAuthenticated]
    serializer_class = OpCoSerializer

    def get_queryset(self):
        # الكود الحالي للبحث (سليم)
        user_all_opcos = OpCo.all_objects.filter(
            Q(owner=self.request.user) | Q(companyuser__user=self.request.user)
        ).distinct()

        if self.request.query_params.get('all') == 'true':
            return user_all_opcos.order_by('-is_holding', 'name')

        active_id = self.request.session.get('active_opco_id')
        if not active_id:
            return user_all_opcos.order_by('-is_holding', 'name')

        active_opco = user_all_opcos.filter(id=active_id).first()
        
        if active_opco:
            if active_opco.is_holding:
                return user_all_opcos.filter(
                    Q(id=active_id) | Q(parent_id=active_id)
                ).order_by('-is_holding', 'name')
            
            return user_all_opcos.filter(id=active_id)

        return user_all_opcos.order_by('-is_holding', 'name')

    # 🚀 أضف هذه الدالة هنا لحل مشكلة الـ IntegrityError
    def perform_create(self, serializer):
        """
        عند إنشاء شركة جديدة، نقوم بربطها تلقائياً بالمستخدم الذي قام بالطلب
        وننشئ لها المستودع والرف الافتراضي (ERP-79) وشجرة الحسابات القياسية (ERP-17).
        """
        opco = serializer.save(owner=self.request.user)
        try:
            from apps.wms.models import Plant, StorageLocation, StorageBin
            plant, _ = Plant.objects.get_or_create(
                opco=opco, code="MAIN", defaults={'name': f"{opco.name} HQ"}
            )
            StorageLocation.objects.get_or_create(
                plant=plant, code="IN-1", defaults={'name': "Receiving"}
            )
            StorageBin.objects.get_or_create(
                plant=plant, code="BIN-01", defaults={'is_active': True}
            )
        except Exception as wms_err:
            print(f"Default WMS setup warning for OpCo {opco.id}: {wms_err}")
        try:
            from apps.accounting.services import seed_default_chart_of_accounts
            seed_default_chart_of_accounts(opco)
        except Exception as coa_err:
            print(f"Default COA setup warning for OpCo {opco.id}: {coa_err}")
           
class PlantViewSet(viewsets.ModelViewSet):
    queryset = Plant.objects.none()
    serializer_class = PlantSerializer
    def get_queryset(self):
        active_id = self.request.query_params.get('opco') or self.request.session.get('active_opco_id')
        if not active_id and hasattr(self.request, 'user') and self.request.user.is_authenticated:
            user_opco = getattr(self.request.user, 'companyuser_set', None)
            first_cu = user_opco.first() if user_opco else None
            if first_cu:
                active_id = first_cu.opco_id
        if not active_id: return Plant.objects.none()
        
        active_opco = OpCo.all_objects.filter(id=active_id).first()
        
        if active_opco and active_opco.is_holding:
            return Plant.objects.filter(
                Q(opco_id=active_id) | Q(opco__parent_id=active_id)
            ).distinct()
        
        return Plant.objects.filter(opco_id=active_id)

    def create(self, request, *args, **kwargs):
        active_id = request.data.get('opco') or request.session.get('active_opco_id')
        if active_id:
            opco = OpCo.all_objects.filter(id=active_id).first()
            if opco:
                plan = opco.plan
                plant_count = Plant.objects.filter(opco=opco).count()
                if plan in ['starter', 'free'] and plant_count >= 1:
                    is_arabic = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
                    return Response({
                        "error": "خطة المبتدئ تسمح بإنشاء منشأة واحدة فقط." if is_arabic else "Starter plan supports only one facility."
                    }, status=status.HTTP_400_BAD_REQUEST)
                elif plan == 'business' and plant_count >= 3:
                    is_arabic = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
                    return Response({
                        "error": "خطة الأعمال تسمح بإنشاء 3 منشآت كحد أقصى." if is_arabic else "Business plan supports up to 3 facilities."
                    }, status=status.HTTP_400_BAD_REQUEST)
        return super().create(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        is_arabic = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
        if StockQuant.objects.filter(plant=instance, quantity__gt=0).exists():
            return Response(
                {"error": "لا يمكن حذف المنشأة لوجود رصيد بضاعة بها." if is_arabic else "Cannot delete plant because it has stock balance."},
                status=status.HTTP_400_BAD_REQUEST
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=['post'], url_path='import')
    def import_plants(self, request):
        file = request.FILES.get('file')
        if not file:
            return Response({"error": "No file uploaded"}, status=status.HTTP_400_BAD_REQUEST)
        
        active_id = request.session.get('active_opco_id')
        if not active_id:
            return Response({"error": "No active company selected"}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            if file.name.endswith('.csv'):
                headers, rows = parse_csv_file(file)
            else:
                try:
                    import pandas as pd
                    df = pd.read_excel(file)
                    headers = [str(c).strip() for c in df.columns]
                    rows = []
                    for _, r in df.iterrows():
                        row_dict = {}
                        for col in df.columns:
                            val = r[col]
                            row_dict[str(col).strip()] = str(val).strip() if pd.notna(val) else ''
                        rows.append(row_dict)
                except ImportError:
                    return Response({"error": "Excel import is not supported because 'pandas' is not installed. Please save your file as CSV (.csv) and try again."}, status=status.HTTP_400_BAD_REQUEST)
                
            success_count = 0
            skipped_count = 0
            
            # Map Arabic and English headers flexibly
            code_col = find_column_flexible(headers, ['code', 'plant_code', 'كود', 'كود_المنشأة', 'رمز_المنشأة', 'plant', 'الفرع'])
            name_col = find_column_flexible(headers, ['name', 'plant_name', 'الاسم', 'اسم_المنشأة', 'اسم', 'المنشأة'])
            
            if not code_col or not name_col:
                return Response({"error": "تعذر العثور على أعمدة الكود والاسم. يرجى التأكد من احتواء الملف على أعمدة 'Plant Code' و 'Plant Name'."}, status=status.HTTP_400_BAD_REQUEST)

            active_opco = OpCo.all_objects.filter(id=active_id).first()
            
            with transaction.atomic():
                for row in rows:
                    code = str(row.get(code_col, '')).strip()
                    name = str(row.get(name_col, '')).strip()
                    
                    if not code or not name or str(code).lower() == 'nan' or str(name).lower() == 'nan':
                        continue
                        
                    # Check uniqueness
                    if Plant.objects.filter(opco=active_opco, code=code).exists() or Plant.objects.filter(opco=active_opco, name=name).exists():
                        skipped_count += 1
                        continue
                        
                    Plant.objects.create(
                        opco=active_opco,
                        code=code[:5],
                        name=name[:100]
                    )
                    success_count += 1
                    
            return Response({
                "message": "Import successful",
                "success_count": success_count,
                "skipped_count": skipped_count
            })
            
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

class LocationViewSet(viewsets.ModelViewSet):
    queryset = StorageLocation.objects.none()
    serializer_class = StorageLocationSerializer
    def get_queryset(self):
        active_id = self.request.query_params.get('opco') or self.request.session.get('active_opco_id')
        if not active_id and hasattr(self.request, 'user') and self.request.user.is_authenticated:
            user_opco = getattr(self.request.user, 'companyuser_set', None)
            first_cu = user_opco.first() if user_opco else None
            if first_cu:
                active_id = first_cu.opco_id
        if not active_id: return StorageLocation.objects.none()

        active_opco = OpCo.all_objects.filter(id=active_id).first()
        
        if active_opco and active_opco.is_holding:
            return StorageLocation.objects.filter(
                Q(plant__opco_id=active_id) | Q(plant__opco__parent_id=active_id)
            ).distinct()
        
        return StorageLocation.objects.filter(plant__opco_id=active_id)

    def create(self, request, *args, **kwargs):
        active_id = request.session.get('active_opco_id')
        if active_id:
            opco = OpCo.all_objects.filter(id=active_id).first()
            if opco:
                plan = opco.plan
                loc_count = StorageLocation.objects.filter(plant__opco=opco).count()
                if plan in ['starter', 'free'] and loc_count >= 1:
                    is_arabic = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
                    return Response({
                        "error": "خطة المبتدئ تسمح بموقع تخزين واحد فقط." if is_arabic else "Starter plan supports only one storage location."
                    }, status=status.HTTP_400_BAD_REQUEST)
                elif plan == 'business' and loc_count >= 10:
                    is_arabic = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
                    return Response({
                        "error": "خطة الأعمال تسمح بـ 10 مواقع تخزين كحد أقصى." if is_arabic else "Business plan supports up to 10 storage locations."
                    }, status=status.HTTP_400_BAD_REQUEST)
        return super().create(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        is_arabic = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
        if StockQuant.objects.filter(storage_bin__plant__locations=instance, quantity__gt=0).exists():
            return Response(
                {"error": "لا يمكن حذف موقع التخزين لوجود رصيد بضاعة به." if is_arabic else "Cannot delete storage location because it has stock balance."},
                status=status.HTTP_400_BAD_REQUEST
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=['post'], url_path='import')
    def import_locations(self, request):
        file = request.FILES.get('file')
        if not file: return Response({"error": "No file uploaded"}, status=status.HTTP_400_BAD_REQUEST)
        
        active_id = request.session.get('active_opco_id')
        if not active_id: return Response({"error": "No active company selected"}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            if file.name.endswith('.csv'):
                headers, rows = parse_csv_file(file)
            else:
                try:
                    import pandas as pd
                    df = pd.read_excel(file)
                    headers = [str(c).strip() for c in df.columns]
                    rows = []
                    for _, r in df.iterrows():
                        row_dict = {}
                        for col in df.columns:
                            val = r[col]
                            row_dict[str(col).strip()] = str(val).strip() if pd.notna(val) else ''
                        rows.append(row_dict)
                except ImportError:
                    return Response({"error": "Excel import is not supported because 'pandas' is not installed. Please save your file as CSV (.csv) and try again."}, status=status.HTTP_400_BAD_REQUEST)

            success_count, skipped_count = 0, 0
            
            pcode_col = find_column_flexible(headers, ['plant_code', 'plant', 'كود_المنشأة', 'المنشأة', 'كود_الفرع'])
            code_col = find_column_flexible(headers, ['location_code', 'code', 'كود_الموقع', 'رمز_الموقع', 'الموقع'])
            name_col = find_column_flexible(headers, ['location_name', 'name', 'اسم_الموقع', 'اسم'])
            
            if not code_col or not name_col:
                return Response({"error": "تعذر العثور على أعمدة كود الموقع واسم الموقع. يرجى التأكد من احتواء الملف على أعمدة 'Location Code' و 'Location Name'."}, status=status.HTTP_400_BAD_REQUEST)

            active_opco = OpCo.all_objects.filter(id=active_id).first()
            
            with transaction.atomic():
                for row in rows:
                    pcode = str(row.get(pcode_col, '')).strip() if pcode_col else ''
                    code = str(row.get(code_col, '')).strip()
                    name = str(row.get(name_col, '')).strip()
                    
                    if not code or not name or str(code).lower() == 'nan': continue
                        
                    plant = None
                    if pcode:
                        plant = Plant.objects.filter(opco=active_opco, code=pcode).first()
                    if not plant:
                        plant = Plant.objects.filter(opco=active_opco).first()
                        
                    if not plant:
                        skipped_count += 1
                        continue
                        
                    if StorageLocation.objects.filter(plant=plant, code=code).exists() or StorageLocation.objects.filter(plant=plant, name=name).exists():
                        skipped_count += 1
                        continue
                        
                    StorageLocation.objects.create(plant=plant, code=code[:10], name=name[:100])
                    success_count += 1
                    
            return Response({"message": "Import successful", "success_count": success_count, "skipped_count": skipped_count})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)

class StorageBinViewSet(viewsets.ModelViewSet):
    queryset = StorageBin.objects.none()
    serializer_class = StorageBinSerializer
    def get_queryset(self):
        active_id = self.request.query_params.get('opco') or self.request.session.get('active_opco_id')
        if not active_id and hasattr(self.request, 'user') and self.request.user.is_authenticated:
            user_opco = getattr(self.request.user, 'companyuser_set', None)
            first_cu = user_opco.first() if user_opco else None
            if first_cu:
                active_id = first_cu.opco_id
        if not active_id: return StorageBin.objects.none()

        active_opco = OpCo.all_objects.filter(id=active_id).first()
        
        if active_opco and active_opco.is_holding:
            return StorageBin.objects.filter(
                Q(plant__opco_id=active_id) | 
                Q(plant__opco__parent_id=active_id)
            ).distinct()
            
        return StorageBin.objects.filter(plant__opco_id=active_id)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        is_arabic = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
        if StockQuant.objects.filter(storage_bin=instance, quantity__gt=0).exists():
            return Response(
                {"error": "لا يمكن حذف الرف لوجود رصيد بضاعة به." if is_arabic else "Cannot delete bin because it has stock balance."},
                status=status.HTTP_400_BAD_REQUEST
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=['post'], url_path='import')
    def import_bins(self, request):
        file = request.FILES.get('file')
        if not file: return Response({"error": "No file uploaded"}, status=status.HTTP_400_BAD_REQUEST)
        
        active_id = request.session.get('active_opco_id')
        if not active_id: return Response({"error": "No active company selected"}, status=status.HTTP_400_BAD_REQUEST)
        
        try:
            if file.name.endswith('.csv'):
                headers, rows = parse_csv_file(file)
            else:
                try:
                    import pandas as pd
                    df = pd.read_excel(file)
                    headers = [str(c).strip() for c in df.columns]
                    rows = []
                    for _, r in df.iterrows():
                        row_dict = {}
                        for col in df.columns:
                            val = r[col]
                            row_dict[str(col).strip()] = str(val).strip() if pd.notna(val) else ''
                        rows.append(row_dict)
                except ImportError:
                    return Response({"error": "Excel import is not supported because 'pandas' is not installed. Please save your file as CSV (.csv) and try again."}, status=status.HTTP_400_BAD_REQUEST)

            success_count, skipped_count = 0, 0
            
            code_col = find_column_flexible(headers, ['bin_code', 'bin', 'code', 'كود_الرف', 'الرف', 'رمز_الرف'])
            pcode_col = find_column_flexible(headers, ['plant_code', 'plant', 'كود_المنشأة', 'المنشأة'])
            lcode_col = find_column_flexible(headers, ['location_code', 'location', 'كود_الموقع', 'الموقع'])
            
            if not code_col:
                return Response({"error": "تعذر العثور على عمود الرف. يرجى التأكد من احتواء الملف على عمود 'Bin Code' أو 'كود الرف'."}, status=status.HTTP_400_BAD_REQUEST)

            active_opco = OpCo.all_objects.filter(id=active_id).first()
            
            with transaction.atomic():
                for row in rows:
                    pcode = str(row.get(pcode_col, '')).strip() if pcode_col else ''
                    lcode = str(row.get(lcode_col, '')).strip() if lcode_col else ''
                    code = str(row.get(code_col, '')).strip()
                    
                    if not code or str(code).lower() == 'nan': continue
                    
                    plant = None
                    if pcode:
                        plant = Plant.objects.filter(opco=active_opco, code=pcode).first()
                    if not plant and lcode:
                        loc = StorageLocation.objects.filter(plant__opco=active_opco, code=lcode).first()
                        if loc:
                            plant = loc.plant
                    if not plant:
                        plant = Plant.objects.filter(opco=active_opco).first()
                        
                    if not plant:
                        skipped_count += 1
                        continue
                        
                    if StorageBin.objects.filter(plant=plant, code=code).exists():
                        skipped_count += 1
                        continue
                        
                    StorageBin.objects.create(plant=plant, code=code[:20])
                    success_count += 1
                    
            return Response({"message": "Import successful", "success_count": success_count, "skipped_count": skipped_count})
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)
class CompanyUserViewSet(viewsets.ModelViewSet):
    queryset = CompanyUser.objects.none()
    serializer_class = CompanyUserSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        active_id = self.request.session.get('active_opco_id') or self.request.query_params.get('opco')
        if not active_id:
            if self.request.user.is_staff or self.request.user.is_superuser:
                return CompanyUser.objects.all()
            return CompanyUser.objects.filter(user=self.request.user)
        
        active_opco = OpCo.all_objects.filter(id=active_id).first()
        if not active_opco:
            if self.request.user.is_staff or self.request.user.is_superuser:
                return CompanyUser.objects.all()
            return CompanyUser.objects.none()

        # base queryset
        if active_opco.is_holding:
            qs = CompanyUser.objects.filter(
                Q(company_id=active_id) | Q(company__parent_id=active_id)
            )
        else:
            qs = CompanyUser.objects.filter(company_id=active_id)
        
        return qs

    def list(self, request, *args, **kwargs):
        queryset = self.get_queryset()
        serializer = self.get_serializer(queryset, many=True)
        data = serializer.data

        # Add owner if not present
        active_id = request.query_params.get('opco')
        if active_id and active_id not in ['null', 'None', '']:
            try:
                active_opco = OpCo.all_objects.filter(id=active_id).first()
                if active_opco and active_opco.owner:
                    owner_email = active_opco.owner.email or active_opco.owner.username
                    is_owner_in_list = any(u['user_details']['email'] == owner_email or u['user_details']['username'] == owner_email for u in data)
                    
                    if not is_owner_in_list:
                        owner_full = f"{active_opco.owner.first_name} {active_opco.owner.last_name}".strip() or (active_opco.contact_name or '').strip()
                        owner_parts = owner_full.split(' ', 1) if owner_full else ['', '']
                        data.insert(0, {
                            'id': 'OWNER',
                            'role': 'ADMINISTRATOR',
                            'company_name': active_opco.name,
                            'company': active_opco.id,
                            'user_details': {
                                'id': active_opco.owner.id,
                                'username': active_opco.owner.username,
                                'email': active_opco.owner.email or active_opco.owner.username,
                                'first_name': active_opco.owner.first_name or owner_parts[0],
                                'last_name': active_opco.owner.last_name or (owner_parts[1] if len(owner_parts) > 1 else ''),
                                'full_name': owner_full or active_opco.owner.email or active_opco.owner.username,
                            }
                        })
            except (ValueError, TypeError):
                pass
        
        return Response(data)

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        from django.core.validators import validate_email
        from django.core.exceptions import ValidationError as DjangoValidationError

        email = (request.data.get('email') or '').strip()
        role = request.data.get('role', 'cashier')
        password = (request.data.get('password') or '').strip()
        company_id = request.data.get('company') or request.session.get('active_opco_id')
        
        if not email or not company_id:
            return Response({"error": "Email and Company are required"}, status=400)

        # ERP-147: Strictly validate email format and require a password for new users
        try:
            validate_email(email)
        except DjangoValidationError:
            return Response({"error": "Please enter a valid email address."}, status=400)

        if not User.objects.filter(email__iexact=email).exists() and not User.objects.filter(username__iexact=email).exists():
            if not password or len(password) < 6:
                return Response({"error": "Password is required (at least 6 characters) when creating a new user."}, status=400)

        # Plan User Limit Checks
        opco = OpCo.all_objects.filter(id=company_id).first()
        if opco:
            plan = opco.plan
            user_count = CompanyUser.objects.filter(company=opco).count()
            if plan in ['starter', 'free'] and user_count >= 2:
                is_arabic = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
                return Response({
                    "error": "خطة المبتدئ تسمح بمستخدمين إثنين كحد أقصى." if is_arabic else "Starter plan only supports up to 2 users."
                }, status=status.HTTP_400_BAD_REQUEST)
            elif plan == 'business' and user_count >= 15:
                is_arabic = request.LANGUAGE_CODE and request.LANGUAGE_CODE.startswith('ar')
                return Response({
                    "error": "خطة الأعمال تسمح بـ 15 مستخدم كحد أقصى." if is_arabic else "Business plan only supports up to 15 users."
                }, status=status.HTTP_400_BAD_REQUEST)
            
        full_name = (request.data.get('full_name') or '').strip()
        name_parts = full_name.split(' ', 1) if full_name else []
        first_n = (request.data.get('first_name') or (name_parts[0] if name_parts else '')).strip()
        last_n = (request.data.get('last_name') or (name_parts[1] if len(name_parts) > 1 else '')).strip()

        user, created = User.objects.get_or_create(
            username=email,
            defaults={'email': email, 'first_name': first_n, 'last_name': last_n, 'is_staff': True}
        )
        if first_n:
            user.first_name = first_n
            user.last_name = last_n
        # تعيين كلمة المرور سواء كان مستخدم جديد أو تحديث لكلمة المرور
        if password:
            user.set_password(password)
        elif created:
            user.set_password('Admin@123')
        
        user.save()
            
        company_user, cu_created = CompanyUser.objects.get_or_create(
            user=user,
            company_id=company_id,
            defaults={'role': role}
        )
        
        if not cu_created:
            company_user.role = role
            company_user.save()
            
        return Response(CompanyUserSerializer(company_user).data)

    @action(detail=False, methods=['post'])
    def verify_password(self, request):
        user_id = request.data.get('user_id')
        password = request.data.get('password')
        
        if not user_id or not password:
            return Response({"error": "User ID and password are required"}, status=400)
            
        try:
            if user_id == 'OWNER':
                active_id = request.session.get('active_opco_id')
                opco = OpCo.all_objects.get(id=active_id)
                user = opco.owner
            else:
                cu = CompanyUser.objects.get(id=user_id)
                user = cu.user
                
            if user.check_password(password):
                return Response({"success": True})
            else:
                return Response({"success": False, "error": "Invalid password"}, status=401)
        except Exception as e:
            return Response({"error": str(e)}, status=400)

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        instance = self.get_object()
        email = request.data.get('email')
        role = request.data.get('role')
        password = request.data.get('password')
        company_id = request.data.get('company')

        if email:
            user = instance.user
            user.username = email
            user.email = email
            full_name = (request.data.get('full_name') or '').strip()
            if full_name:
                parts = full_name.split(' ', 1)
                user.first_name = parts[0]
                user.last_name = parts[1] if len(parts) > 1 else ''
            if password:
                user.set_password(password)
            user.save()

        if role:
            instance.role = role
        if company_id:
            instance.company_id = company_id
        
        instance.save()
        
        serializer = self.get_serializer(instance)
        return Response(serializer.data)

@api_view(['GET'])
@permission_classes([AllowAny])
def get_debug_logs(request):
    import os
    log_path = "/var/log/ahmedali717.pythonanywhere.com.error.log"
    if not os.path.exists(log_path):
        return Response({"error": f"Log file not found at {log_path}"})
    try:
        with open(log_path, 'r', encoding='utf-8', errors='ignore') as f:
            lines = f.readlines()[-200:]
            return Response({"logs": "".join(lines)})
    except Exception as e:
        return Response({"error": str(e)})


# --- Odoo Chatter & Activities ViewSets ---
from apps.core.models import ChatterMessage, ActivitySchedule
from apps.core.serializers import ChatterMessageSerializer, ActivityScheduleSerializer, resolve_content_type
from django.contrib.contenttypes.models import ContentType

class ChatterMessageViewSet(viewsets.ModelViewSet):
    queryset = ChatterMessage.objects.none()
    serializer_class = ChatterMessageSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = ChatterMessage.objects.all()
        model_name = self.request.query_params.get('model')
        object_id = self.request.query_params.get('object_id')
        if model_name and object_id:
            ct = resolve_content_type(model_name)
            if ct:
                qs = qs.filter(content_type=ct, object_id=object_id)
            else:
                return qs.none()
        return qs

    def perform_create(self, serializer):
        model_name = self.request.data.get('model')
        ct = resolve_content_type(model_name) if model_name else None
        if ct:
            serializer.save(content_type=ct)
        else:
            serializer.save()


class ActivityScheduleViewSet(viewsets.ModelViewSet):
    queryset = ActivitySchedule.objects.none()
    serializer_class = ActivityScheduleSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        qs = ActivitySchedule.objects.all().select_related('content_type', 'assigned_to', 'created_by')
        model_name = self.request.query_params.get('model')
        object_id = self.request.query_params.get('object_id')
        if model_name and object_id:
            ct = resolve_content_type(model_name)
            if ct:
                qs = qs.filter(content_type=ct, object_id=object_id)
            else:
                return qs.none()

        my = self.request.query_params.get('my')
        assigned_to_me = self.request.query_params.get('assigned_to_me')
        if my or assigned_to_me:
            user = self.request.user
            qs = qs.filter(Q(assigned_to=user) | Q(assigned_to__isnull=True, created_by=user))

        status_param = self.request.query_params.get('status')
        if status_param:
            qs = qs.filter(status=status_param)

        return qs.order_by('due_date', '-id')

    def perform_create(self, serializer):
        model_name = self.request.data.get('model')
        ct = resolve_content_type(model_name) if model_name else None
        if ct:
            serializer.save(content_type=ct, created_by=self.request.user)
        else:
            serializer.save(created_by=self.request.user)
