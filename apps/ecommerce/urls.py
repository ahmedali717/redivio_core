from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    SalesChannelViewSet,
    ChannelProductMappingViewSet,
    EcommerceOrderViewSet,
    SyncLogViewSet,
    ecommerce_stats,
    webhook_receiver,
)

router = DefaultRouter()
router.register(r'channels', SalesChannelViewSet, basename='ecommerce-channel')
router.register(r'mappings', ChannelProductMappingViewSet, basename='ecommerce-mapping')
router.register(r'orders', EcommerceOrderViewSet, basename='ecommerce-order')
router.register(r'logs', SyncLogViewSet, basename='ecommerce-log')

urlpatterns = [
    path('stats/', ecommerce_stats, name='ecommerce-stats'),
    path('webhooks/<str:platform>/<str:token>/', webhook_receiver, name='ecommerce-webhook'),
    path('', include(router.urls)),
]
