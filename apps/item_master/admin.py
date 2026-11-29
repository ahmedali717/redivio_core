from django.contrib import admin
from .models import Material, Category, MaterialComponent

@admin.register(Material)
class MaterialAdmin(admin.ModelAdmin):
    list_display = ('sku', 'name', 'opco', 'has_bom', 'alternative_bom_no', 'is_component', 'standard_price', 'sales_price', 'tax_rate')

@admin.register(MaterialComponent)
class MaterialComponentAdmin(admin.ModelAdmin):
    list_display = ('component_material', 'header_material', 'bom_qty', 'alternative_header_bom_no')

@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ('code', 'name')

# قمنا بإيقاف هذا الجزء مؤقتاً حتى لا يسبب خطأ
# @admin.register(FieldDefinition)
# class FieldDefinitionAdmin(admin.ModelAdmin):
#     list_display = ('name', 'target_model', 'field_type')