from django.contrib import admin
from django.urls import path, include, re_path
from django.conf import settings
from django.conf.urls.static import static
from django.views.static import serve
from rest_framework.routers import DefaultRouter

# 1. استيراد الـ ViewSets
from apps.core.views import (
    OpCoViewSet,
    PlantViewSet,
    LocationViewSet,
    StorageBinViewSet,
    DashboardDataViewSet,
    logout_view,
    CompanyUserViewSet,
    ChatterMessageViewSet,
    ActivityScheduleViewSet
)
# 👈 مسحنا FieldDefinitionViewSet من السطر ده
from apps.item_master.views import MaterialViewSet, CategoryViewSet, SaleGroupViewSet
from apps.wms.views import StockQuantViewSet, StockMoveViewSet
# عدل السطر ده ليتضمن الدالة الجديدة
from apps.procurement.views import (
    VendorViewSet, PurchaseOrderViewSet, PurchaseOrderLineViewSet, StockReceiptViewSet,
    PurchaseRequisitionViewSet, RequestForQuotationViewSet, SupplierQuotationViewSet,
    QuotationComparisonViewSet, PurchaseReturnViewSet, print_po_pdf, print_grn_pdf,
    public_rfq_portal
)
from apps.sales.views import (
    CustomerViewSet, SalesOrderViewSet, SalesOrderLineViewSet, SalesInvoiceViewSet,
    CustomerPaymentViewSet, StockDeliveryViewSet, SalesReturnViewSet, print_so_pdf, print_delivery_pdf, print_invoice_pdf
)
from apps.wms.views import StockQuantViewSet, StockMoveViewSet, WarehouseTransferViewSet, StockScrapViewSet

# 2. إعداد الراوتر
router = DefaultRouter()

router.register(r'dashboard-data', DashboardDataViewSet, basename='dashboard-data')
router.register(r'opcos', OpCoViewSet, basename='opco')
router.register(r'plants', PlantViewSet, basename='plant')
router.register(r'locations', LocationViewSet, basename='location')
router.register(r'bins', StorageBinViewSet, basename='bin')
router.register(r'company-users', CompanyUserViewSet, basename='companyuser')
router.register(r'chatter', ChatterMessageViewSet, basename='chatter')
router.register(r'activities', ActivityScheduleViewSet, basename='activity')

router.register(r'materials', MaterialViewSet, basename='material')
router.register(r'categories', CategoryViewSet, basename='category')
router.register(r'sale-groups', SaleGroupViewSet, basename='salegroup')

router.register(r'inventory', StockQuantViewSet, basename='stockquant')
router.register(r'moves', StockMoveViewSet, basename='stockmove')
router.register(r'transfers', WarehouseTransferViewSet, basename='warehousetransfer')
router.register(r'scraps', StockScrapViewSet, basename='stockscrap')

router.register(r'vendors', VendorViewSet, basename='vendor')
router.register(r'purchase-requisitions', PurchaseRequisitionViewSet, basename='purchaserequisition')
router.register(r'rfqs', RequestForQuotationViewSet, basename='requestforquotation')
router.register(r'supplier-quotations', SupplierQuotationViewSet, basename='supplierquotation')
router.register(r'quotation-comparisons', QuotationComparisonViewSet, basename='quotationcomparison')
router.register(r'stock-receipts', StockReceiptViewSet, basename='stockreceipt')
router.register(r'orders', PurchaseOrderViewSet, basename='purchaseorder')
router.register(r'order-lines', PurchaseOrderLineViewSet, basename='purchaseorderline')
router.register(r'purchase-returns', PurchaseReturnViewSet, basename='purchasereturn')

router.register(r'customers', CustomerViewSet, basename='customer')
router.register(r'sales-orders', SalesOrderViewSet, basename='salesorder')
router.register(r'sales-lines', SalesOrderLineViewSet, basename='salesorderline')
router.register(r'sales-invoices', SalesInvoiceViewSet, basename='salesinvoice')
router.register(r'customer-payments', CustomerPaymentViewSet, basename='customerpayment')
router.register(r'stock-deliveries', StockDeliveryViewSet, basename='stockdelivery')
router.register(r'sales-returns', SalesReturnViewSet, basename='salesreturn')


# 3. الروابط
urlpatterns = [
    path('admin/', admin.site.urls),
    path('i18n/', include('django.conf.urls.i18n')), # ✅ رابط تغيير اللغة
    path('api/', include(router.urls)),
    path('api/pos/', include('apps.restaurant_pos.urls')),
    path('api/wms/', include('apps.wms.urls')),
    path('api/accounting/', include('apps.accounting.urls')),
    path('api/contracting/', include('apps.contracting.urls')),
    path('api/ecommerce/', include('apps.ecommerce.urls')),
    path('ai/', include('apps.ai_assistant.urls')),
    path('api/print/po/<int:pk>/', print_po_pdf, name='print_po_pdf'),
    path('api/print/grn/<int:pk>/', print_grn_pdf, name='print_grn'),
    path('api/print/so/<int:pk>/', print_so_pdf, name='print_so_pdf'),
    path('api/print/delivery/<int:pk>/', print_delivery_pdf, name='print_delivery_pdf'),
    path('api/print/invoice/<int:pk>/', print_invoice_pdf, name='print_invoice_pdf'),
    path('print/po/<int:pk>/', print_po_pdf, name='print_po_direct'),
    path('print/grn/<int:pk>/', print_grn_pdf, name='print_grn_direct'),
    path('print/so/<int:pk>/', print_so_pdf, name='print_so_direct'),
    path('print/delivery/<int:pk>/', print_delivery_pdf, name='print_delivery_direct'),
    path('print/invoice/<int:pk>/', print_invoice_pdf, name='print_invoice_direct'),
    path('portal/rfq/<str:token>/', public_rfq_portal, name='public_rfq_portal'),
    path('portal/rfq/<int:pk>/', public_rfq_portal, name='public_rfq_portal_id'),
    path('logout/', logout_view, name='logout'), # ✅ رابط الخروج
    path('', include('apps.core.urls')),
]

# Always serve uploaded media files (even when DEBUG=False on PythonAnywhere)
urlpatterns += [
    re_path(r'^media/(?P<path>.*)$', serve, {'document_root': settings.MEDIA_ROOT}),
]

if settings.DEBUG:
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)