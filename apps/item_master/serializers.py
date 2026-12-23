import json
from decimal import Decimal
from django.apps import apps
from rest_framework import serializers
from .models import Material, Category, MaterialLocation, SaleGroup, ComboItem, MaterialComponent

class CategorySerializer(serializers.ModelSerializer):
    parent_name = serializers.CharField(source='parent.name', read_only=True)
    items_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ['id', 'code', 'name', 'parent', 'parent_name', 'default_putaway_strategy', 'items_count']

    def get_items_count(self, obj):
        try:
            return obj.material_set.count()
        except Exception:
            return 0

class SaleGroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = SaleGroup
        fields = '__all__'

class MaterialSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    sale_group_name = serializers.CharField(source='sale_group.name', read_only=True)
    default_vendor_name = serializers.CharField(source='default_vendor.name', read_only=True)
    default_vendor_code = serializers.CharField(source='default_vendor.code', read_only=True)
    standard_price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False)
    sales_price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False)
    tax_rate = serializers.DecimalField(max_digits=5, decimal_places=2, min_value=0, max_value=100, required=False)
    reorder_level = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0, required=False)
    max_level = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0, required=False)
    company_assignments = serializers.SerializerMethodField()
    on_hand = serializers.SerializerMethodField()
    recipe_lines = serializers.SerializerMethodField()
    combo_lines = serializers.SerializerMethodField()
    stock_details = serializers.SerializerMethodField()
    allowed_terminals = serializers.SerializerMethodField()
    plant_prices = serializers.SerializerMethodField()
    variants = serializers.SerializerMethodField()
    has_bom = serializers.BooleanField(required=False, default=False)
    alternative_bom_no = serializers.IntegerField(required=False, allow_null=True)
    is_component = serializers.BooleanField(required=False, default=False)
    is_ecommerce_item = serializers.BooleanField(required=False, default=False)
    ecommerce_price = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False, allow_null=True)
    component_definitions = serializers.SerializerMethodField()
    bom_definitions = serializers.SerializerMethodField()
    
    category = serializers.PrimaryKeyRelatedField(queryset=Category.objects.all(), required=False, allow_null=True)
    sale_group = serializers.PrimaryKeyRelatedField(queryset=SaleGroup.objects.all(), required=False, allow_null=True)
    parent_template = serializers.PrimaryKeyRelatedField(queryset=Material.objects.all(), required=False, allow_null=True)
    default_vendor = serializers.PrimaryKeyRelatedField(
        queryset=apps.get_model('procurement', 'Vendor').objects.all() if apps.is_installed('apps.procurement') else None,
        required=False,
        allow_null=True
    )

    class Meta:
        model = Material
        fields = [
            'id', 'sku', 'name', 'item_type', 'description', 'category', 'category_name', 'sale_group', 'sale_group_name',
            'base_uom', 'alternate_uom', 'uom_conversion_factor', 'is_active', 'barcode', 'company_assignments',
            'standard_price', 'sales_price', 'tax_rate', 'plant_prices',
            'default_vendor', 'default_vendor_name', 'default_vendor_code', 'vendor_part_number', 'lead_time_days',
            'image', 'extra_images', 'tracking', 'reorder_level', 'max_level', 'on_hand', 'stock_details',
            'is_pos_item', 'is_combo', 'expiry_date', 'recipe_lines', 'combo_lines', 'allowed_terminals',
            'is_ecommerce_item', 'ecommerce_price',
            'has_variants', 'parent_template', 'variant_name', 'variants',
            'has_bom', 'alternative_bom_no', 'is_component', 'component_definitions', 'bom_definitions'
        ]

    def validate(self, data):
        std_price = data.get('standard_price', 0)
        sales_price = data.get('sales_price', 0)
        reorder = data.get('reorder_level', 0)
        max_lvl = data.get('max_level', 0)

        if std_price is not None and std_price < 0:
            raise serializers.ValidationError({"standard_price": "Item cost cannot be negative."})
        if sales_price is not None and sales_price < 0:
            raise serializers.ValidationError({"sales_price": "Item sales price cannot be negative."})
        if max_lvl and reorder and float(max_lvl) > 0 and float(reorder) > float(max_lvl):
            raise serializers.ValidationError({"reorder_level": "Minimum reorder level cannot exceed maximum stock level."})
            
        has_bom = data.get('has_bom', getattr(self.instance, 'has_bom', False))
        alt_bom = data.get('alternative_bom_no', getattr(self.instance, 'alternative_bom_no', None))
        if has_bom and (alt_bom is None or alt_bom <= 0):
            raise serializers.ValidationError({"alternative_bom_no": "Alternative BOM No. is required when Has BOM is enabled."})
            
        return data

    def to_internal_value(self, data):
        raw_data = {}
        if hasattr(data, 'dict'):
            raw_data = data.dict()
        elif isinstance(data, dict):
            raw_data = data.copy()
        else:
            raw_data = dict(data)

        # 🌐 تحويل القيمة الفارغة لسعر التجارة الإلكترونية إلى None لتجنب خطأ DecimalField مع FormData
        if raw_data.get('ecommerce_price') in ('', 'null', 'undefined'):
            raw_data['ecommerce_price'] = None

        # 🚀 معالجة معرض الصور الإضافية extra_images
        extra_imgs = raw_data.get('extra_images')
        if isinstance(extra_imgs, str):
            try:
                raw_data['extra_images'] = json.loads(extra_imgs)
            except Exception:
                raw_data['extra_images'] = []

        # 🚀 استبعاد القوائم المخصصة المعالجة يدوياً من الفحص التلقائي لـ DRF
        for custom_field in ['company_assignments', 'recipe_lines', 'combo_lines', 'allowed_terminals', 'variants', 'plant_prices', 'stock_details', 'on_hand', 'bom_definitions', 'component_definitions']:
            raw_data.pop(custom_field, None)

        # 🚀 تنظيف الحقول المرتبطة (Foreign Keys) — فقط الحقول المرسلة فعلياً في الطلب (يمنع مسحها في PATCH الجزئي)
        for fk_field in ['category', 'sale_group', 'parent_template', 'default_vendor']:
            if fk_field not in raw_data:
                continue
            val = raw_data.get(fk_field)
            if isinstance(val, list):
                val = val[0] if len(val) > 0 else None
            if val in ['', 'null', 'undefined', 'None', None]:
                raw_data[fk_field] = None

        # 🚀 تنظيف حقل التواريخ
        for date_field in ['expiry_date']:
            if date_field not in raw_data:
                continue
            val = raw_data.get(date_field)
            if isinstance(val, list):
                val = val[0] if len(val) > 0 else None
            if val in ['', 'null', 'undefined', 'None', None]:
                raw_data[date_field] = None

        # 🚀 تنظيف حقول الأرقام والمبالغ — فقط الحقول المرسلة فعلياً حتى لا تُصفّر الأسعار والضريبة عند PATCH جزئي
        for num_field in ['reorder_level', 'max_level', 'standard_price', 'sales_price', 'tax_rate', 'weight', 'volume', 'uom_conversion_factor']:
            if num_field not in raw_data:
                continue
            val = raw_data.get(num_field)
            if isinstance(val, list):
                val = val[0] if len(val) > 0 else None
            if val in ['', 'null', 'undefined', 'None', None]:
                raw_data[num_field] = 0

        # تنظيف حقل alternative_bom_no
        if 'alternative_bom_no' in raw_data:
            alt_bom = raw_data.get('alternative_bom_no')
            if isinstance(alt_bom, list):
                alt_bom = alt_bom[0] if len(alt_bom) > 0 else None
            if alt_bom in ['', 'null', 'undefined', 'None', None]:
                raw_data['alternative_bom_no'] = None

        # تنظيف الحقول المنطقية (Booleans)
        for bool_field in ['has_bom', 'is_component', 'is_active', 'is_pos_item', 'is_ecommerce_item', 'is_combo', 'has_variants']:
            if bool_field in raw_data:
                bval = raw_data[bool_field]
                if isinstance(bval, list):
                    bval = bval[0] if len(bval) > 0 else False
                if isinstance(bval, str):
                    raw_data[bool_field] = bval.lower() in ['true', '1', 'yes', 'on']

        return super().to_internal_value(raw_data)

    def get_component_definitions(self, obj):
        return [{
            'id': comp.id,
            'header_material_id': comp.header_material_id,
            'header_material_sku': comp.header_material.sku,
            'header_material_name': comp.header_material.name,
            'bom_qty': float(comp.bom_qty),
            'alternative_header_bom_no': comp.alternative_header_bom_no,
        } for comp in obj.as_components.select_related('header_material').all()]

    def get_bom_definitions(self, obj):
        """Return all Alternative BOMs where this Material is the Header Material."""
        grouped = {}
        for comp in obj.bom_components.select_related('component_material').order_by('alternative_header_bom_no', 'id'):
            bom_no = int(comp.alternative_header_bom_no or 1)
            if bom_no not in grouped:
                grouped[bom_no] = []
            cm = comp.component_material
            grouped[bom_no].append({
                'id': comp.id,
                'component_material_id': comp.component_material_id,
                'component_material_sku': cm.sku if cm else '',
                'component_material_name': cm.name if cm else '',
                'base_uom': cm.base_uom if cm else 'PCS',
                'unit_cost': float(cm.standard_price or 0) if cm else 0.0,
                'bom_qty': float(comp.bom_qty),
            })
        return [
            {'bom_no': bom_no, 'components': items}
            for bom_no, items in sorted(grouped.items())
        ]

    def get_plant_prices(self, obj):
        return [{
            'plant_id': p.plant_id,
            'plant_name': p.plant.name,
            'standard_price': float(p.standard_price),
            'sales_price': float(p.sales_price)
        } for p in obj.plant_prices.all()]

    def get_variants(self, obj):
        if obj.has_variants:
            return MaterialSerializer(obj.variants.all(), many=True, context=self.context).data
        return []

    def get_on_hand(self, obj):
        details = self.get_stock_details(obj)
        return sum(item['quantity'] for item in details)

    def get_recipe_lines(self, obj):
        try:
            recipe = obj.recipe # OneToOneField related_name='recipe'
            return [{
                'ingredient_id': item.ingredient_id,
                'ingredient_name': item.ingredient.name,
                'quantity': item.quantity,
                'uom': item.uom,
                'on_hand': item.ingredient.total_on_hand
            } for item in recipe.ingredients.all()]
        except:
            return []

    def get_combo_lines(self, obj):
        return [{
            'item_id': item.item_id,
            'quantity': item.quantity,
            'extra_price': item.extra_price
        } for item in obj.combo_items.all()]

    def get_stock_details(self, obj):
        """إرجاع الأرصدة مقسمة بالأرفف للأودو 19 موديول"""
        from apps.wms.models import StockQuant
        request = self.context.get('request')
        terminal_id = request.query_params.get('terminal') if request else None
        
        quants = StockQuant.objects.filter(material=obj, opco=obj.opco)
        
        if terminal_id and terminal_id not in ['null', 'undefined', '']:
            try:
                from apps.restaurant_pos.models import POSTerminal
                term = POSTerminal.objects.filter(id=int(terminal_id)).first()
                if term and term.plant:
                    quants = quants.filter(storage_bin__plant=term.plant)
            except (ValueError, TypeError):
                pass
                
        return [{
            'bin_id': q.storage_bin.id,
            'bin': q.storage_bin.code,
            'location': "-",
            'plant': q.storage_bin.plant.name,
            'quantity': q.quantity
        } for q in quants]

    def get_allowed_terminals(self, obj):
        return list(obj.allowed_terminals.values_list('id', flat=True))

    def get_company_assignments(self, obj):
        assignments = []
        related_materials = Material.objects.filter(sku=obj.sku)
        for mat in related_materials:
            assignments.append({
                'opco_id': mat.opco_id,
                'bins': list(mat.material_bins.values_list('storage_bin_id', flat=True)),
                'primary_bin': mat.material_bins.filter(is_primary=True).values_list('storage_bin_id', flat=True).first()
            })
        return assignments

    def to_representation(self, instance):
        # Clean read-only representation (no DB writes during GET requests)
        return super().to_representation(instance)

    def _save_components(self, material_instance):
        request = self.context.get('request')
        if not request:
            return
        components_data = request.data.get('component_definitions') or request.data.get('components')
        if components_data is None:
            return
        if isinstance(components_data, str):
            try:
                components_data = json.loads(components_data)
            except Exception:
                components_data = []
        if not isinstance(components_data, (list, tuple)):
            components_data = [components_data]

        material_instance.as_components.all().delete()
        if material_instance.is_component:
            for c in components_data:
                header_id = c.get('header_material_id') or c.get('header_material')
                if header_id:
                    try:
                        bom_qty = Decimal(str(c.get('bom_qty', 1.0)))
                        alt_no = int(c.get('alternative_header_bom_no', 1) or 1)
                        MaterialComponent.objects.create(
                            component_material=material_instance,
                            header_material_id=header_id,
                            bom_qty=bom_qty,
                            alternative_header_bom_no=alt_no
                        )
                    except Exception as e:
                        print(f"Error creating MaterialComponent: {e}")

    def _save_bom_definitions(self, material_instance):
        """Save all Alternative BOMs (Header -> Components) defined on this material."""
        request = self.context.get('request')
        if not request:
            return
        bom_data = request.data.get('bom_definitions')
        if bom_data is None:
            return
        if isinstance(bom_data, str):
            try:
                bom_data = json.loads(bom_data)
            except Exception:
                bom_data = []
        if not isinstance(bom_data, (list, tuple)):
            return

        material_instance.bom_components.all().delete()
        if not material_instance.has_bom:
            return

        used_component_ids = set()
        for bom in bom_data:
            if not isinstance(bom, dict):
                continue
            try:
                bom_no = int(bom.get('bom_no') or 1)
                if bom_no < 1:
                    bom_no = 1
            except (ValueError, TypeError):
                bom_no = 1

            components = bom.get('components') or []
            for row in components:
                if not isinstance(row, dict):
                    continue
                comp_id = row.get('component_material_id') or row.get('component_material')
                if not comp_id:
                    continue
                try:
                    comp_id_int = int(comp_id)
                except (ValueError, TypeError):
                    continue
                # Prevent circular self-reference
                if comp_id_int == material_instance.id:
                    continue
                try:
                    qty = Decimal(str(row.get('bom_qty', 1) or 1))
                    if qty <= 0:
                        qty = Decimal('1.0000')
                    MaterialComponent.objects.update_or_create(
                        header_material=material_instance,
                        component_material_id=comp_id_int,
                        alternative_header_bom_no=bom_no,
                        defaults={'bom_qty': qty},
                    )
                    used_component_ids.add(comp_id_int)
                except Exception as e:
                    print(f"Error creating BOM MaterialComponent: {e}")

        if used_component_ids:
            Material.objects.filter(id__in=used_component_ids, is_component=False).update(is_component=True)

    def create(self, validated_data):
        request = self.context.get('request')
        assignments_data = request.data.get('company_assignments', [])

        # تحويل النص لـ JSON لو جاي من FormData
        if isinstance(assignments_data, str):
            try:
                assignments = json.loads(assignments_data)
            except:
                assignments = []
        else:
            assignments = assignments_data

        sku_clean = (validated_data.get('sku') or '').strip()
        if not sku_clean:
            raise serializers.ValidationError({'sku': 'SKU is required.'})

        # ERP-119: Reject duplicate SKU (case-insensitive) instead of silently overwriting
        opco_ids_to_check = [a.get('opco_id') for a in assignments if a.get('opco_id')]
        if not opco_ids_to_check and request:
            req_opco = request.data.get('opco') or request.query_params.get('opco') or request.session.get('active_opco_id')
            if req_opco:
                opco_ids_to_check = [req_opco]
                assignments = [{'opco_id': req_opco, 'bins': [], 'primary_bin': None}]
        for chk_opco_id in opco_ids_to_check:
            if Material.objects.filter(opco_id=chk_opco_id, sku__iexact=sku_clean).exists():
                raise serializers.ValidationError({
                    'sku': f"An item with SKU '{sku_clean}' already exists in this company. / يوجد صنف آخر بنفس الكود '{sku_clean}' في هذه الشركة."
                })

        material_instance = None
        for assign in assignments:
            opco_id = assign.get('opco_id')
            if not opco_id: continue
            
            mat = Material.objects.create(
                sku=sku_clean,
                opco_id=opco_id,
                name=validated_data.get('name'),
                item_type=validated_data.get('item_type', 'GOODS'),
                description=validated_data.get('description', ''),
                category=validated_data.get('category'),
                sale_group=validated_data.get('sale_group'),
                base_uom=validated_data.get('base_uom', 'PCS'),
                barcode=validated_data.get('barcode'),
                tracking=validated_data.get('tracking', 'none'),
                image=validated_data.get('image'),
                extra_images=validated_data.get('extra_images', []),
                is_pos_item=validated_data.get('is_pos_item', False),
                is_ecommerce_item=validated_data.get('is_ecommerce_item', False),
                ecommerce_price=validated_data.get('ecommerce_price'),
                is_combo=validated_data.get('is_combo', False),
                expiry_date=validated_data.get('expiry_date'),
                standard_price=validated_data.get('standard_price', 0),
                sales_price=validated_data.get('sales_price', 0),
                tax_rate=validated_data.get('tax_rate', 14),
                reorder_level=validated_data.get('reorder_level', 0),
                max_level=validated_data.get('max_level', 0),
                has_variants=validated_data.get('has_variants', False),
                has_bom=validated_data.get('has_bom', False),
                alternative_bom_no=validated_data.get('alternative_bom_no'),
                is_component=validated_data.get('is_component', False),
            )
            
            # Handle variants
            if mat.has_variants:
                variants_data = request.data.get('variants', [])
                if isinstance(variants_data, str):
                    try: variants_data = json.loads(variants_data)
                    except: variants_data = []
                
                # We need to create/update each variant
                for v_data in variants_data:
                    Material.objects.update_or_create(
                        sku=v_data.get('sku'),
                        opco_id=opco_id,
                        defaults={
                            'name': mat.name,
                            'parent_template': mat,
                            'variant_name': v_data.get('variant_name'),
                            'category': mat.category,
                            'sale_group': mat.sale_group,
                            'base_uom': mat.base_uom,
                            'barcode': v_data.get('barcode', ''),
                            'sales_price': v_data.get('sales_price', mat.sales_price),
                            'standard_price': mat.standard_price,
                            'tax_rate': mat.tax_rate,
                            'is_pos_item': mat.is_pos_item,
                            'has_variants': False
                        }
                    )
            
            # Save Recipe if provided
            recipe_data = request.data.get('recipe_lines')
            if recipe_data is not None:
                if isinstance(recipe_data, str):
                    try: recipe_data = json.loads(recipe_data)
                    except: recipe_data = []
                
                if not isinstance(recipe_data, (list, tuple, set)):
                    recipe_data = []

                if recipe_data:
                    from apps.restaurant_pos.models import Recipe, RecipeItem
                    recipe, _ = Recipe.objects.update_or_create(
                        opco=mat.opco, finished_good=mat,
                        defaults={'name': f"Recipe for {mat.name}"}
                    )
                    recipe.ingredients.all().delete()
                    for r_line in recipe_data:
                        if isinstance(r_line, dict) and r_line.get('ingredient_id'):
                            RecipeItem.objects.create(
                                recipe=recipe,
                                ingredient_id=r_line.get('ingredient_id'),
                                quantity=r_line.get('quantity', 0),
                                uom=r_line.get('uom', 'KG')
                            )

            # Save Combo Lines if provided
            combo_data = request.data.get('combo_lines')
            if combo_data is not None:
                if isinstance(combo_data, str):
                    try: combo_data = json.loads(combo_data)
                    except: combo_data = []
                
                if not isinstance(combo_data, (list, tuple, set)):
                    combo_data = []

                mat.combo_items.all().delete()
                for c_line in combo_data:
                    if c_line.get('item_id'):
                        ComboItem.objects.create(
                            parent_material=mat,
                            item_id=c_line.get('item_id'),
                            quantity=c_line.get('quantity', 1),
                            extra_price=c_line.get('extra_price', 0)
                        )

            # Save Allowed Terminals if provided
            allowed_terminals_data = request.data.get('allowed_terminals')
            if allowed_terminals_data is not None:
                if isinstance(allowed_terminals_data, str):
                    try: allowed_terminals = json.loads(allowed_terminals_data)
                    except: allowed_terminals = []
                else:
                    allowed_terminals = allowed_terminals_data
                
                if not isinstance(allowed_terminals, (list, tuple, set)):
                    if allowed_terminals and not isinstance(allowed_terminals, bool):
                        allowed_terminals = [allowed_terminals]
                    else:
                        allowed_terminals = []

                from apps.restaurant_pos.models import POSTerminal
                valid_terminals = POSTerminal.objects.filter(id__in=allowed_terminals, opco_id=mat.opco_id)
                mat.allowed_terminals.set(valid_terminals)

            bins = assign.get('bins', [])
            primary = assign.get('primary_bin')
            mat.material_bins.all().delete()
            for bin_id in bins:
                MaterialLocation.objects.create(
                    material=mat,
                    storage_bin_id=bin_id,
                    is_primary=(str(bin_id) == str(primary))
                )
            material_instance = mat

        if material_instance is None:
            material_instance = super().create(validated_data)
            allowed_terminals_data = request.data.get('allowed_terminals')
            if allowed_terminals_data is not None:
                if isinstance(allowed_terminals_data, str):
                    try: allowed_terminals = json.loads(allowed_terminals_data)
                    except: allowed_terminals = []
                else:
                    allowed_terminals = allowed_terminals_data
                
                if not isinstance(allowed_terminals, (list, tuple, set)):
                    if allowed_terminals and not isinstance(allowed_terminals, bool):
                        allowed_terminals = [allowed_terminals]
                    else:
                        allowed_terminals = []

                from apps.restaurant_pos.models import POSTerminal
                valid_terminals = POSTerminal.objects.filter(id__in=allowed_terminals, opco_id=material_instance.opco_id)
                material_instance.allowed_terminals.set(valid_terminals)

        self._save_components(material_instance)
        self._save_bom_definitions(material_instance)
        return material_instance

    def update(self, instance, validated_data):
        request = self.context.get('request')
        assignments_data = request.data.get('company_assignments', [])

        if isinstance(assignments_data, str):
            try:
                assignments = json.loads(assignments_data)
            except:
                assignments = []
        else:
            assignments = assignments_data

        instance = super().update(instance, validated_data)

        if assignments:
            for assign in assignments:
                opco_id = assign.get('opco_id')
                if not opco_id: continue
                
                mat, _ = Material.objects.update_or_create(
                    sku=instance.sku,
                    opco_id=opco_id,
                    defaults={
                        'name': instance.name,
                        'item_type': instance.item_type,
                        'category': instance.category,
                        'sale_group': instance.sale_group,
                        'base_uom': instance.base_uom,
                        'barcode': instance.barcode,
                        'image': instance.image,
                        'is_pos_item': instance.is_pos_item,
                        'is_ecommerce_item': instance.is_ecommerce_item,
                        'ecommerce_price': instance.ecommerce_price,
                        'is_combo': instance.is_combo,
                        'expiry_date': instance.expiry_date,
                        'standard_price': instance.standard_price,
                        'sales_price': instance.sales_price,
                        'tax_rate': instance.tax_rate,
                        'reorder_level': instance.reorder_level,
                        'max_level': instance.max_level,
                        'has_variants': instance.has_variants
                    }
                )

                # Handle variants in update
                if mat.has_variants:
                    variants_data = request.data.get('variants', [])
                    if isinstance(variants_data, str):
                        try: variants_data = json.loads(variants_data)
                        except: variants_data = []
                    
                    for v_data in variants_data:
                        v_sku = v_data.get('sku')
                        if v_sku:
                            Material.objects.update_or_create(
                                sku=v_sku,
                                opco_id=opco_id,
                                defaults={
                                    'name': mat.name,
                                    'parent_template': mat,
                                    'variant_name': v_data.get('variant_name'),
                                    'category': mat.category,
                                    'sale_group': mat.sale_group,
                                    'base_uom': mat.base_uom,
                                    'barcode': v_data.get('barcode', ''),
                                    'sales_price': v_data.get('sales_price', mat.sales_price),
                                    'standard_price': mat.standard_price,
                                    'tax_rate': mat.tax_rate,
                                    'is_pos_item': mat.is_pos_item,
                                    'has_variants': False
                                }
                            )

                # Save Recipe
                recipe_data = request.data.get('recipe_lines')
                if recipe_data is not None:
                    if isinstance(recipe_data, str):
                        try: recipe_data = json.loads(recipe_data)
                        except: recipe_data = []
                    
                    if not isinstance(recipe_data, (list, tuple, set)):
                        recipe_data = []

                    if recipe_data:
                        from apps.restaurant_pos.models import Recipe, RecipeItem
                        recipe, _ = Recipe.objects.update_or_create(
                            opco=mat.opco, finished_good=mat,
                            defaults={'name': f"Recipe for {mat.name}"}
                        )
                        recipe.ingredients.all().delete()
                        for r_line in recipe_data:
                            if isinstance(r_line, dict) and r_line.get('ingredient_id'):
                                RecipeItem.objects.create(
                                    recipe=recipe,
                                    ingredient_id=r_line.get('ingredient_id'),
                                    quantity=r_line.get('quantity', 0),
                                    uom=r_line.get('uom', 'KG')
                                )
                
                # Save Combo Lines
                combo_data = request.data.get('combo_lines')
                if combo_data is not None:
                    if isinstance(combo_data, str):
                        try: combo_data = json.loads(combo_data)
                        except: combo_data = []
                    
                    if not isinstance(combo_data, (list, tuple, set)):
                        combo_data = []

                    mat.combo_items.all().delete()
                    for c_line in combo_data:
                        if c_line.get('item_id'):
                            ComboItem.objects.create(
                                parent_material=mat,
                                item_id=c_line.get('item_id'),
                                quantity=c_line.get('quantity', 1),
                                extra_price=c_line.get('extra_price', 0)
                            )
                
                # Save Allowed Terminals
                allowed_terminals_data = request.data.get('allowed_terminals')
                if allowed_terminals_data is not None:
                    if isinstance(allowed_terminals_data, str):
                        try: allowed_terminals = json.loads(allowed_terminals_data)
                        except: allowed_terminals = []
                    else:
                        allowed_terminals = allowed_terminals_data
                    
                    if not isinstance(allowed_terminals, (list, tuple, set)):
                        if allowed_terminals and not isinstance(allowed_terminals, bool):
                            allowed_terminals = [allowed_terminals]
                        else:
                            allowed_terminals = []

                    from apps.restaurant_pos.models import POSTerminal
                    valid_terminals = POSTerminal.objects.filter(id__in=allowed_terminals, opco_id=mat.opco_id)
                    mat.allowed_terminals.set(valid_terminals)

                bins = assign.get('bins', [])
                primary = assign.get('primary_bin')
                mat.material_bins.all().delete()
                for bin_id in bins:
                    if not bin_id:
                        continue
                    try:
                        MaterialLocation.objects.create(
                            material=mat,
                            storage_bin_id=bin_id,
                            is_primary=(str(bin_id) == str(primary))
                        )
                    except Exception:
                        pass

        # Update allowed terminals on primary instance as well
        allowed_terminals_data = request.data.get('allowed_terminals')
        if allowed_terminals_data is not None:
            if isinstance(allowed_terminals_data, str):
                try: allowed_terminals = json.loads(allowed_terminals_data)
                except: allowed_terminals = []
            else:
                allowed_terminals = allowed_terminals_data
            
            if not isinstance(allowed_terminals, (list, tuple, set)):
                if allowed_terminals and not isinstance(allowed_terminals, bool):
                    allowed_terminals = [allowed_terminals]
                else:
                    allowed_terminals = []

            from apps.restaurant_pos.models import POSTerminal
            valid_terminals = POSTerminal.objects.filter(id__in=allowed_terminals, opco_id=instance.opco_id)
            instance.allowed_terminals.set(valid_terminals)

        self._save_components(instance)
        self._save_bom_definitions(instance)
        return instance