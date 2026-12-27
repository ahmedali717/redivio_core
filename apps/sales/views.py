from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django.shortcuts import render, get_object_or_404
from django.db import transaction
from redivio_project.utils.pdf import render_to_pdf
import decimal

# Models & Serializers
from .models import Customer, SalesOrder, SalesOrderLine, SalesInvoice, CustomerPayment, StockDelivery
from .serializers import (
    CustomerSerializer, SalesOrderSerializer, SalesOrderLineSerializer,
    SalesInvoiceSerializer, CustomerPaymentSerializer, StockDeliverySerializer
)

# from apps.wms.models import StorageBin # ❌ إزالة لـمنع الـ Circular Import

# =========================================================
#  1. Helper Mixin
# =========================================================
class OpcoAwareMixin:
    def _get_opco_id(self):
        # 1. Check Query Params
        # 2. Check Request Data (JSON/FormData)
        # 3. Check Session
        return (self.request.query_params.get('opco') or 
                self.request.data.get('opco') or 
                self.request.session.get('active_opco_id'))

    def get_queryset(self):
        # 1. بنجيب الـ queryset الأصلية المعرفة في الـ ViewSet
        queryset = super().get_queryset()
        opco_id = self._get_opco_id()
        
        # 2. لو فيه opco_id، بنعمل فلترة
        if opco_id:
            try:
                queryset = queryset.filter(opco_id=int(opco_id))
            except (ValueError, TypeError):
                pass
        
        # 3. دعم الفلترة بالحالة (status)
        status = self.request.query_params.get('status')
        if status:
            queryset = queryset.filter(status=status)
            
        return queryset

    def perform_create(self, serializer):
        opco_id = self._get_opco_id()
        if opco_id:
            # بنحفظ الـ opco_id مع الكائن الجديد
            serializer.save(opco_id=int(opco_id))
        else:
            serializer.save()

# =========================================================
#  2. Sales ViewSets
# =========================================================

class CustomerViewSet(OpcoAwareMixin, viewsets.ModelViewSet):
    queryset = Customer.objects.all().order_by('name')
    serializer_class = CustomerSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        phone = self.request.query_params.get('phone')
        if phone:
            queryset = queryset.filter(phone__icontains=phone)
            
        search = self.request.query_params.get('search')
        if search:
            from django.db.models import Q
            queryset = queryset.filter(
                Q(name__icontains=search) | 
                Q(phone__icontains=search)
            )
        return queryset

    def destroy(self, request, *args, **kwargs):
        customer = self.get_object()
        # ERP-135: Query all referencing models directly (avoid AttributeError on reverse names) & return HTTP 400
        from .models import SalesReturn
        reasons = []
        if SalesOrder.objects.filter(customer=customer).exists():
            reasons.append("sales orders")
        if SalesInvoice.objects.filter(customer=customer).exists():
            reasons.append("sales invoices")
        if SalesReturn.objects.filter(customer=customer).exists():
            reasons.append("sales returns")
        if CustomerPayment.objects.filter(customer=customer).exists():
            reasons.append("customer payments")
        try:
            from apps.accounting.models import PaymentEntry
            if PaymentEntry.objects.filter(party_type='CUSTOMER', party_id=customer.id).exists():
                reasons.append("payment entries")
        except Exception:
            pass
        try:
            from apps.restaurant_pos.models import POSOrder
            if POSOrder.objects.filter(sales_customer=customer).exists():
                reasons.append("POS orders")
        except Exception:
            pass
        try:
            from apps.wms.models import StockMove
            if StockMove.objects.filter(customer=customer).exists():
                reasons.append("stock movements")
        except Exception:
            pass

        if reasons:
            return Response(
                {
                    'error': f"Cannot delete customer '{customer.name}' because they are linked to existing {', '.join(reasons)}.",
                    'detail': f"لا يمكن حذف العميل '{customer.name}' لارتباطه بسجلات قائمة ({', '.join(reasons)})."
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        return super().destroy(request, *args, **kwargs)

class SalesOrderViewSet(OpcoAwareMixin, viewsets.ModelViewSet):
    queryset = SalesOrder.objects.select_related('customer', 'opco').prefetch_related('lines__material', 'invoices', 'deliveries').order_by('-created_at')
    serializer_class = SalesOrderSerializer

    def create(self, request, *args, **kwargs):
        """Create SO with lines atomically."""
        # 🔒 تأمين جلب البيانات لمنع انهيار الـ Database
        data = request.data.copy() if hasattr(request.data, 'copy') else dict(request.data)
        
        # استخراج الخطوط بدون حذفها من الداتا الأصلية في البداية
        lines_raw = data.get('lines', [])
        
        # التأكد التام من وجود OpCo و Customer كأرقام صحيحة
        opco_val = self._get_opco_id() or data.get('opco')
        customer_val = data.get('customer')
        
        try:
            if opco_val: data['opco'] = int(float(str(opco_val)))
            if customer_val: data['customer'] = int(float(str(customer_val)))
        except (ValueError, TypeError):
            pass

        with transaction.atomic():
            serializer = self.get_serializer(data=data)
            serializer.is_valid(raise_exception=True)
            so = serializer.save()

            # التأكد من حفظ البنود وحساب الإجماليات بدقة تامة
            if lines_raw and not so.lines.exists():
                for item in lines_raw:
                    material_id = item.get('material')
                    if isinstance(material_id, dict):
                        material_id = material_id.get('id')
                    if not material_id:
                        continue
                    try:
                        material_id = int(material_id)
                    except (ValueError, TypeError):
                        continue

                    raw_q = item.get('quantity', 0)
                    raw_p = item.get('unit_price', item.get('price', 0))
                    raw_disc_rate = item.get('discount_rate', 0)
                    raw_tax_rate = item.get('tax_rate', 14)
                    uom_val = item.get('uom') or 'Unit'

                    q = decimal.Decimal(str(raw_q)) if raw_q not in [None, ''] else decimal.Decimal('0.00')
                    p = decimal.Decimal(str(raw_p)) if raw_p not in [None, ''] else decimal.Decimal('0.00')
                    disc_rate = decimal.Decimal(str(raw_disc_rate)) if raw_disc_rate not in [None, ''] else decimal.Decimal('0.00')
                    tax_rate = decimal.Decimal(str(raw_tax_rate)) if raw_tax_rate not in [None, ''] else decimal.Decimal('14.00')

                    SalesOrderLine.objects.create(
                        so=so,
                        material_id=material_id,
                        uom=uom_val,
                        quantity=q,
                        unit_price=p,
                        discount_rate=disc_rate,
                        tax_rate=tax_rate
                    )
                so.calculate_totals()

        return Response(SalesOrderSerializer(so).data, status=status.HTTP_201_CREATED)

    def update(self, request, *args, **kwargs):
        """Update SO with lines atomically."""
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        data = request.data.copy() if hasattr(request.data, 'copy') else dict(request.data)
        lines_raw = data.get('lines', None)

        with transaction.atomic():
            serializer = self.get_serializer(instance, data=data, partial=partial)
            serializer.is_valid(raise_exception=True)
            so = serializer.save()

            if lines_raw is not None and so.status in ['DRAFT', 'draft']:
                so.lines.all().delete()
                for item in lines_raw:
                    material_id = item.get('material')
                    if isinstance(material_id, dict):
                        material_id = material_id.get('id')
                    if not material_id:
                        continue
                    try:
                        material_id = int(material_id)
                    except (ValueError, TypeError):
                        continue

                    raw_q = item.get('quantity', 0)
                    raw_p = item.get('unit_price', item.get('price', 0))
                    raw_disc_rate = item.get('discount_rate', 0)
                    raw_tax_rate = item.get('tax_rate', 14)
                    uom_val = item.get('uom') or 'Unit'

                    q = decimal.Decimal(str(raw_q)) if raw_q not in [None, ''] else decimal.Decimal('0.00')
                    p = decimal.Decimal(str(raw_p)) if raw_p not in [None, ''] else decimal.Decimal('0.00')
                    disc_rate = decimal.Decimal(str(raw_disc_rate)) if raw_disc_rate not in [None, ''] else decimal.Decimal('0.00')
                    tax_rate = decimal.Decimal(str(raw_tax_rate)) if raw_tax_rate not in [None, ''] else decimal.Decimal('14.00')

                    SalesOrderLine.objects.create(
                        so=so,
                        material_id=material_id,
                        uom=uom_val,
                        quantity=q,
                        unit_price=p,
                        discount_rate=disc_rate,
                        tax_rate=tax_rate
                    )
                so.calculate_totals()

        return Response(SalesOrderSerializer(so).data)

    @action(detail=True, methods=['post'])
    def deliver(self, request, pk=None):
        so = self.get_object()
        bin_id = request.data.get('bin_id')
        if not bin_id:
            return Response({'error': 'Source Bin ID is required for delivery.'}, status=400)
        
        try:
            from django.apps import apps
            StorageBin = apps.get_model('wms', 'StorageBin')
            source_bin = StorageBin.objects.get(id=bin_id)
            
            # Use the atomic method in the model
            so.deliver_items(source_bin)
            
            return Response({
                'status': 'Delivered', 
                'so_number': so.so_number,
                'message': 'Stock moves created and invoice generated.'
            })
        except StorageBin.DoesNotExist:
            return Response({'error': 'Invalid Source Bin ID'}, status=404)
        except Exception as e:
            return Response({'error': str(e)}, status=400)

    @action(detail=True, methods=['post'])
    def convert_to_order(self, request, pk=None):
        """Phase 3: Convert a Draft Customer Quotation into a Confirmed Sales Order in 1 click."""
        so = self.get_object()
        if so.status not in ('DRAFT', 'draft'):
            return Response(
                {'error': f"Only Draft quotations can be converted (current status: '{so.status}')."},
                status=status.HTTP_400_BAD_REQUEST
            )
        if not so.lines.exists():
            return Response(
                {'error': 'Cannot convert an empty quotation with no items.'},
                status=status.HTTP_400_BAD_REQUEST
            )
        so.status = 'CONFIRMED'
        extra = dict(so.extra_data or {}) if isinstance(so.extra_data, dict) else {}
        extra['converted_from_quotation'] = True
        so.extra_data = extra
        so.save(update_fields=['status', 'extra_data'])
        return Response({
            'status': 'CONFIRMED',
            'so_number': so.so_number,
            'id': so.id,
            'message': f'Quotation {so.so_number} converted to a confirmed Sales Order.'
        })

    @action(detail=True, methods=['post'])
    def generate_invoice(self, request, pk=None):
        """ إصدار فاتورة يدوياً بناءً على ما تم صرفه مخزنياً أو بناءً على الكميات المطلوبة (طريقة Odoo) """
        so = self.get_object()
        policy = request.data.get('policy', 'AUTO')
        try:
            inv = so.create_invoice(policy=policy)
            return Response({
                'status': 'success',
                'invoice_id': inv.id if inv else None,
                'invoice_number': inv.invoice_number if inv else None,
                'message': f'تم إصدار الفاتورة {inv.invoice_number if inv else ""} بنجاح متوافقة مع دورة عمل Redivio.'
            })
        except Exception as e:
            return Response({'error': str(e)}, status=400)

class SalesOrderLineViewSet(viewsets.ModelViewSet):
    queryset = SalesOrderLine.objects.all()
    serializer_class = SalesOrderLineSerializer

class SalesInvoiceViewSet(OpcoAwareMixin, viewsets.ModelViewSet):
    queryset = SalesInvoice.objects.all().order_by('-date')
    serializer_class = SalesInvoiceSerializer

    @action(detail=True, methods=['post'], url_path='post-gl')
    def post_gl(self, request, pk=None):
        """اعتماد وترحيل فاتورة المبيعات آلياً إلى دفتر الأستاذ العام وتوليد قيود اليومية"""
        invoice = self.get_object()
        try:
            from apps.accounting.models import Account, GLEntry
            
            with transaction.atomic():
                # التحقق إذا كانت مرحلة مسبقاً
                existing_gl = GLEntry.objects.filter(
                    opco=invoice.opco,
                    voucher_no=invoice.invoice_number,
                    is_cancelled=False
                ).exists()
                if existing_gl:
                    if not invoice.extra_data:
                        invoice.extra_data = {}
                    invoice.extra_data['is_posted'] = True
                    invoice.save(update_fields=['extra_data'])
                    return Response({"message": f"الفاتورة {invoice.invoice_number} مرحلة بالفعل إلى دفتر الأستاذ العام.", "is_posted": True})

                # 1. Accounts Receivable (المدين: حساب العملاء)
                ar_acc = Account.objects.filter(opco=invoice.opco, account_type='RECEIVABLE').first()
                if not ar_acc:
                    ar_acc = Account.objects.filter(opco=invoice.opco, root_type='ASSET', is_group=False).first()

                # 2. Sales Revenue (الدائن: حساب إيرادات المبيعات)
                sales_acc = Account.objects.filter(opco=invoice.opco, account_type__in=['INCOME', 'DIRECT_INCOME', 'SALES']).first()
                if not sales_acc:
                    sales_acc = Account.objects.filter(opco=invoice.opco, root_type='INCOME', is_group=False).first()

                # 3. Output Tax Account (الدائن: حساب أمانات ضريبة القيمة المضافة للمبيعات - التزام)
                tax_acc = Account.objects.filter(opco=invoice.opco, root_type='LIABILITY', account_type='TAX').first()
                if not tax_acc:
                    tax_acc = Account.objects.filter(opco=invoice.opco, root_type='LIABILITY', code__in=['2121', '2161', '2120']).first()
                if not tax_acc:
                    tax_acc = Account.objects.filter(opco=invoice.opco, root_type='LIABILITY', name__icontains='مخرجات').first()
                if not tax_acc:
                    tax_acc = Account.objects.filter(opco=invoice.opco, root_type='LIABILITY', name__icontains='ضريبة').first()
                if not tax_acc:
                    # تأمين عدم الترحيل لحساب أصول ضريبية (1161) بل إنشاء حساب الالتزام المخصص
                    parent_liab = Account.objects.filter(opco=invoice.opco, code='2120').first() or \
                                  Account.objects.filter(opco=invoice.opco, code='2100').first() or \
                                  Account.objects.filter(opco=invoice.opco, root_type='LIABILITY', is_group=True).first()
                    tax_acc = Account.objects.create(
                        opco=invoice.opco,
                        code='2121',
                        name='أمانات ضريبة القيمة المضافة للمبيعات (VAT Output Tax)',
                        root_type='LIABILITY',
                        account_type='TAX',
                        parent=parent_liab,
                        is_group=False
                    )

                if not ar_acc or not sales_acc:
                    return Response({
                        "error": "يرجى تهيئة شجرة الحسابات (حساب العملاء وحساب الإيرادات) أولاً لإتمام الترحيل الآلي."
                    }, status=status.HTTP_400_BAD_REQUEST)

                # 1. قيد المدين (حساب العملاء بإجمالي الفاتورة)
                GLEntry.objects.create(
                    opco=invoice.opco,
                    posting_date=invoice.date,
                    account=ar_acc,
                    party_type='CUSTOMER',
                    party_id=invoice.customer.id,
                    party_name=invoice.customer.name,
                    debit=invoice.total_amount,
                    credit=0,
                    voucher_type='Sales Invoice',
                    voucher_no=invoice.invoice_number,
                    remarks=invoice.notes or f"فاتورة مبيعات {invoice.invoice_number} - {invoice.customer.name}"
                )
                ar_acc.recalculate_balance()

                # 2. قيد الضريبة (إن وجدت)
                tax_amount = invoice.tax_amount or decimal.Decimal(0)
                if tax_amount > 0 and tax_acc:
                    GLEntry.objects.create(
                        opco=invoice.opco,
                        posting_date=invoice.date,
                        account=tax_acc,
                        party_type='CUSTOMER',
                        party_id=invoice.customer.id,
                        party_name=invoice.customer.name,
                        debit=0,
                        credit=tax_amount,
                        voucher_type='Sales Invoice',
                        voucher_no=invoice.invoice_number,
                        remarks=f"ضريبة القيمة المضافة - فاتورة {invoice.invoice_number}"
                    )
                    tax_acc.recalculate_balance()
                    net_revenue = invoice.total_amount - tax_amount
                else:
                    net_revenue = invoice.total_amount

                # 3. قيد الدائن (حساب إيرادات المبيعات)
                GLEntry.objects.create(
                    opco=invoice.opco,
                    posting_date=invoice.date,
                    account=sales_acc,
                    party_type='CUSTOMER',
                    party_id=invoice.customer.id,
                    party_name=invoice.customer.name,
                    debit=0,
                    credit=net_revenue,
                    voucher_type='Sales Invoice',
                    voucher_no=invoice.invoice_number,
                    remarks=f"إيراد مبيعات - فاتورة {invoice.invoice_number}"
                )
                sales_acc.recalculate_balance()

                # تحديث حالة الفاتورة وبياناتها
                if not invoice.extra_data:
                    invoice.extra_data = {}
                invoice.extra_data['is_posted'] = True
                invoice.save(update_fields=['extra_data'])

            return Response({
                "message": f"تم اعتماد وترحيل الفاتورة {invoice.invoice_number} بنجاح إلى دفتر الأستاذ العام وتوليد قيود اليومية.",
                "invoice_number": invoice.invoice_number,
                "is_posted": True
            })
        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_400_BAD_REQUEST)


class CustomerPaymentViewSet(OpcoAwareMixin, viewsets.ModelViewSet):
    queryset = CustomerPayment.objects.all().order_by('-date')
    serializer_class = CustomerPaymentSerializer

class StockDeliveryViewSet(OpcoAwareMixin, viewsets.ModelViewSet):
    queryset = StockDelivery.objects.all().order_by('-date')
    serializer_class = StockDeliverySerializer

    def create(self, request, *args, **kwargs):
        response = super().create(request, *args, **kwargs)
        return response


class SalesReturnViewSet(OpcoAwareMixin, viewsets.ModelViewSet):
    """ مرتجعات مبيعات العملاء (RFC) """
    from .models import SalesReturn
    from .serializers import SalesReturnSerializer
    from apps.wms.models import StorageBin

    queryset = SalesReturn.objects.all().order_by('-id')
    serializer_class = SalesReturnSerializer

    def perform_create(self, serializer):
        serializer.save(created_by=self.request.user if self.request.user.is_authenticated else None)

    def perform_update(self, serializer):
        old_status = self.get_object().status
        new_status = serializer.validated_data.get('status', old_status)
        if old_status != 'COMPLETED' and new_status == 'COMPLETED':
            instance = serializer.save(status=old_status)
            from apps.wms.models import StorageBin
            default_bin = StorageBin.objects.filter(plant__opco=instance.opco, is_active=True).first()
            if default_bin:
                instance.process_return(default_bin)
        else:
            serializer.save()

    @action(detail=True, methods=['post'])
    def process_return(self, request, pk=None):
        rfc = self.get_object()
        bin_id = request.data.get('bin_id')
        if not bin_id:
            return Response({'error': 'معرف الرف الهدف مطلوب لاستلام المرتجع'}, status=400)

        try:
            from apps.wms.models import StorageBin
            target_bin = StorageBin.objects.get(id=bin_id)
            rfc.process_return(target_bin)
            return Response({
                'status': 'Completed',
                'return_number': rfc.return_number,
                'total_amount': float(rfc.total_amount)
            })
        except Exception as e:
            return Response({'error': str(e)}, status=400)


# =========================================================
#  3. Print Views
# =========================================================

from django.http import HttpResponse

def print_so_pdf(request, pk):
    """ دالة عرض صفحة طباعة أمر البيع (SO) """
    so = get_object_or_404(SalesOrder, pk=pk)
    lines = so.lines.all() if hasattr(so, 'lines') else so.salesorderline_set.all()
    
    context = {
        'so': so,
        'lines': lines,
        'company': so.opco,
    }
    return render_to_pdf('sales/sales_order_print.html', context)

def print_delivery_pdf(request, pk):
    """ دالة عرض صفحة طباعة إذن الصرف (Delivery Note) """
    delivery = get_object_or_404(StockDelivery, pk=pk)
    from apps.wms.models import StockMove
    moves = StockMove.objects.filter(reference=delivery.delivery_number)
    
    context = {
        'delivery': delivery,
        'moves': moves,
    }
    return render_to_pdf('sales/print_delivery.html', context)

def print_invoice_pdf(request, pk):
    """ دالة عرض صفحة طباعة الفاتورة (Invoice) """
    invoice = get_object_or_404(SalesInvoice, pk=pk)
    
    lines = []
    if invoice.sales_order:
        lines = invoice.sales_order.lines.all()
    
    context = {
        'invoice': invoice,
        'lines': lines,
        'company': invoice.opco,
        'qr_data': f"Seller: {invoice.opco.name}\nVAT: {invoice.opco.tax_id or '310123456700003'}\nTotal: {invoice.total_amount}\nDate: {invoice.date}"
    }
    return render_to_pdf('sales/print_invoice.html', context)