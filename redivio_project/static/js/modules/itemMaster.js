/**
 * 🚀 موديول رئيس الأصناف (Item Master Module) - النسخة الاحترافية المحدثة
 * متوافق مع نظام تعدد الشركات و Putaway Rules
 */
export const itemMasterModule = {
    state: {
        isAdvancedMode: false,
        materialTab: 'general',
        materials_list: [],
        imagePreview: null,
        selectedFile: null,
        materialViewMode: 'cards', // 🚀 Item 16: List vs Cards
        forms: {
            material: { 
                id: null, 
                sku: '', 
                name: '', 
                item_type: 'GOODS',
                description: '',
                is_active: true,
                extra_images: [],
                is_ecommerce_item: false,
                ecommerce_price: '',
                category: '', 
                base_uom: 'PCS', 
                alternate_uom: '',
                uom_conversion_factor: 1.0,
                barcode: '', 
                // 🚀 الهيكل الجديد والموحد
                company_assignments: [
                    { opco_id: null, bins: [], primary_bin: null }
                ],
                tracking: 'none',
                weight: 0,
                volume: 0,
                reorder_level: 0,
                max_level: 0,
                standard_price: 0,
                sales_price: 0,
                tax_rate: 15,
                plant_prices: [],
                // 🚀 POS & Recipe extensions
                is_pos_item: false,
                is_combo: false,
                sale_group: '',
                expiry_date: null,
                recipe_lines: [],
                combo_lines: [],
                allowed_terminals: [],
                // 👕 Product Variants
                has_variants: false,
                variants: [],
                // 🛒 المشتريات والمورد الافتراضي (دمج Odoo & ERPNext)
                default_vendor: null,
                vendor_part_number: '',
                lead_time_days: 1
            }
        }
    },

    methods: {
        addRecipeLine(instance) {
            const self = (instance && instance.forms) ? instance : this;
            if (!self.forms.material.recipe_lines) {
                self.forms.material.recipe_lines = [];
            }
            self.forms.material.recipe_lines.push({
                ingredient_id: '',
                quantity: 1,
                uom: 'KG'
            });
        },

        addComboLine(instance) {
            const self = (instance && instance.forms) ? instance : this;
            if (!self.forms.material.combo_lines) {
                self.forms.material.combo_lines = [];
            }
            self.forms.material.combo_lines.push({
                item_id: '',
                quantity: 1,
                extra_price: 0
            });
        },

        addVariantLine(instance) {
            const self = (instance && instance.forms) ? instance : this;
            if (!self.forms.material.variants) {
                self.forms.material.variants = [];
            }
            const count = self.forms.material.variants.length + 1;
            self.forms.material.variants.push({
                sku: `${self.forms.material.sku}-V${count}`,
                variant_name: '',
                sales_price: self.forms.material.sales_price,
                barcode: ''
            });
        },

        handleImageUpload(event, instance) {
            const file = event.target.files[0];
            if (file) {
                if (file.size > 2 * 1024 * 1024) { 
                    instance.showToast(instance.isArabic ? "حجم الصورة كبير جداً (الأقصى 2MB)!" : "File too large!", 'error');
                    return;
                }
                instance.selectedFile = file;
                instance.imagePreview = URL.createObjectURL(file); 
            }
        },

        /**
         * ⭐️ تعيين الرف كـ Primary داخل سطر شركة محدد
         */
        setPrimaryBinInRow(rowIndex, binId, instance) {
            const row = instance.forms.material.company_assignments[rowIndex];
            row.primary_bin = binId;
            // ضمان إضافة الرف للقائمة المختارة داخل هذا السطر
            if (!row.bins.includes(binId)) {
                row.bins.push(binId);
            }
            instance.showToast(instance.isArabic ? "تم تحديد الرف كوجهة افتراضية" : "Primary bin set", 'success');
        },

        /**
         * ✅ تبديل اختيار الرف داخل سطر شركة محدد
         */
        toggleBinInRow(rowIndex, binId, instance) {
            const row = instance.forms.material.company_assignments[rowIndex];
            const index = row.bins.indexOf(binId);
            if (index > -1) {
                if (row.primary_bin === binId) row.primary_bin = null;
                row.bins.splice(index, 1);
            } else {
                row.bins.push(binId);
            }
        },

        /**
         * 📝 تحضير بيانات الصنف للتعديل (التحول الجوهري)
         * نستخدم هنا البيانات الموحدة القادمة من السيريالايزر الجديد
         */
        editMaterial(material, instance) {
            if (!instance) return;

            instance.isEditing = true;
            instance.modalType = 'material';
            instance.materialTab = 'general';
            instance.showModal = true;
            
            // تحويل البيانات القادمة من السيرفر للهيكل الجديد
            instance.forms.material = {
                id: material.id,
                sku: material.sku,
                name: material.name,
                item_type: material.item_type || 'GOODS',
                description: material.description || '',
                is_active: material.is_active !== undefined ? material.is_active : true,
                extra_images: Array.isArray(material.extra_images) ? [...material.extra_images] : [],
                is_ecommerce_item: material.is_ecommerce_item || false,
                ecommerce_price: material.ecommerce_price !== null && material.ecommerce_price !== undefined ? material.ecommerce_price : '',
                category: material.category,
                base_uom: material.base_uom,
                alternate_uom: material.alternate_uom || '',
                uom_conversion_factor: material.uom_conversion_factor || 1.0,
                barcode: material.barcode || '',
                
                // 🚀 سحب مصفوفة الربط المجهزة من السيريالايزر (get_company_assignments)
                company_assignments: material.company_assignments && material.company_assignments.length > 0 
                    ? JSON.parse(JSON.stringify(material.company_assignments))
                    : [{ opco_id: material.opco, bins: material.plants_ids || [], primary_bin: material.current_primary_bin || null }],
                
                tracking: material.tracking || 'none',
                standard_price: material.standard_price || 0,
                sales_price: material.sales_price || 0,
                tax_rate: material.tax_rate || 15,
                plant_prices: material.plant_prices || [],
                weight: material.weight || 0,
                volume: material.volume || 0,
                reorder_level: material.reorder_level || 0,
                max_level: material.max_level || 0,

                // 🚀 POS & Recipe & Combo
                is_pos_item: material.is_pos_item || false,
                is_combo: material.is_combo || false,
                sale_group: material.sale_group || '',
                expiry_date: material.expiry_date || null,
                recipe_lines: material.recipe_lines || [],
                combo_lines: material.combo_lines || [],
                allowed_terminals: material.allowed_terminals ? [...material.allowed_terminals] : [],
                
                // 👕 Product Variants
                has_variants: material.has_variants || false,
                variants: material.variants ? JSON.parse(JSON.stringify(material.variants)) : [],
                
                // 🛒 المشتريات والمورد الافتراضي (دمج Odoo & ERPNext)
                default_vendor: material.default_vendor || null,
                vendor_part_number: material.vendor_part_number || '',
                lead_time_days: material.lead_time_days !== undefined ? material.lead_time_days : 1,

                // 🏗️ BOM & Component Integration
                has_bom: material.has_bom || false,
                alternative_bom_no: material.alternative_bom_no || 1,
                is_component: material.is_component || false,
                component_definitions: material.component_definitions ? JSON.parse(JSON.stringify(material.component_definitions)) : [],
                bom_definitions: material.bom_definitions ? JSON.parse(JSON.stringify(material.bom_definitions)) : [],

                // 🚀 البيانات الجديدة لعرض الأرصدة (Odoo 19 Modal)
                on_hand: material.on_hand || 0,
                stock_details: material.stock_details || []
            };
            
            if (typeof instance.fetchHeaderMaterials === 'function') {
                instance.fetchHeaderMaterials();
            }

            instance.imagePreview = instance.fixImagePath(material.image); 
            instance.selectedFile = null;
        }
    }
};