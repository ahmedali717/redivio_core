// Redivio E-Commerce & Omnichannel Module (State + Methods)

export function ecommerceState() {
    return {
        ecommerceTab: (() => {
            try { return localStorage.getItem('redivio_ecommerce_tab') || 'overview'; } catch (e) { return 'overview'; }
        })(),
        ecommerceChannels: [],
        ecommerceMappings: [],
        ecommerceOrders: [],
        ecommerceLogs: [],
        ecommerceStats: {},
        ecommerceOrderStatusFilter: 'ALL',
        ecommerceOrderChannelFilter: '',
        ecommerceSyncingId: null,
        showEcommerceChannelModal: false,
        showEcommerceMappingModal: false,
        showEcommerceOrderModal: false,
        ecommerceChannelForm: {
            id: null,
            name: '',
            platform: 'SHOPIFY',
            store_url: '',
            currency: 'EGP',
            commission_percent: 0,
            default_plant: null,
            auto_sync_inventory: true,
            auto_create_sales_order: true,
            credentials: {}
        },
        ecommerceMappingForm: {
            channel: null,
            material: null,
            external_sku: '',
            external_product_id: '',
            external_variant_id: '',
            channel_price: '',
            stock_buffer: 0
        },
        ecommerceOrderForm: {
            channel: null,
            payment_method: 'COD',
            customer_name: '',
            customer_phone: '',
            shipping_address: '',
            material_id: null,
            qty: 1
        },
        ecommercePlatformCatalog: [
            { code: 'AMAZON', badge: 'AMZ', protocol: 'SP-API', bg: 'rgba(245,158,11,0.14)', fg: '#D97706', nameEn: 'Amazon', nameAr: 'أمازون', descEn: 'Seller Central SP-API (Egypt, KSA, UAE, Global)', descAr: 'ربط مباشر مع Amazon Seller Central (مصر، السعودية، الإمارات)' },
            { code: 'NOON', badge: 'NOON', protocol: 'Partners API', bg: 'rgba(234,179,8,0.16)', fg: '#CA8A04', nameEn: 'Noon Partners', nameAr: 'نون بارتنرز', descEn: 'FBN & FBP stock and order sync for MENA', descAr: 'مزامنة الطلبات والمخزون مع منصة نون' },
            { code: 'SHOPIFY', badge: 'SHP', protocol: 'Admin REST', bg: 'rgba(16,185,129,0.14)', fg: '#059669', nameEn: 'Shopify', nameAr: 'شوبيفاي', descEn: 'Real-time orders, webhooks & inventory push', descAr: 'ربط فوري للطلبات والمخزون عبر Shopify Admin API' },
            { code: 'WOOCOMMERCE', badge: 'WOO', protocol: 'REST v3', bg: 'rgba(139,92,246,0.14)', fg: '#7C3AED', nameEn: 'WooCommerce', nameAr: 'ووكومرس', descEn: 'WordPress stores with Consumer Key/Secret', descAr: 'ربط متاجر ووردبريس ووكومرس بسهولة' },
            { code: 'SALLA', badge: 'SAL', protocol: 'OAuth API', bg: 'rgba(6,182,212,0.14)', fg: '#0891B2', nameEn: 'Salla', nameAr: 'سلة', descEn: 'Direct GCC store integration via Salla API', descAr: 'ربط مباشر مع متاجر منصة سلة' },
            { code: 'ZID', badge: 'ZID', protocol: 'Partner API', bg: 'rgba(99,102,241,0.14)', fg: '#4F46E5', nameEn: 'Zid', nameAr: 'زد', descEn: 'Sync catalog and orders with Zid stores', descAr: 'مزامنة المنتجات والطلبات مع منصة زد' },
            { code: 'JUMIA', badge: 'JUM', protocol: 'Vendor API', bg: 'rgba(249,115,22,0.14)', fg: '#EA580C', nameEn: 'Jumia', nameAr: 'جوميا', descEn: 'Jumia Seller Center Egypt & Africa', descAr: 'ربط مباشر مع مركز بائعي جوميا' },
            { code: 'REDIVIO_STORE', badge: 'RED', protocol: 'Native', bg: 'rgba(51,96,188,0.14)', fg: '#3360BC', nameEn: 'Redivio Store', nameAr: 'متجر Redivio', descEn: 'Built-in storefront directly linked to RIMS', descAr: 'متجر إلكتروني مدمج متصل مباشرة بالمخزون والمحاسبة' }
        ]
    };
}

export const ecommerceMethods = {
    async fetchEcommerceData() {
        const q = this.activeOpcoId ? `?opco=${this.activeOpcoId}` : '';
        try {
            const [chRes, mapRes, ordRes, logRes, stRes] = await Promise.all([
                fetch(`/api/ecommerce/channels/${q}`),
                fetch(`/api/ecommerce/mappings/${q}`),
                fetch(`/api/ecommerce/orders/${q}`),
                fetch(`/api/ecommerce/logs/${q}`),
                fetch(`/api/ecommerce/stats/${q}`)
            ]);
            if (chRes.ok) this.ecommerceChannels = await chRes.json();
            if (mapRes.ok) this.ecommerceMappings = await mapRes.json();
            if (ordRes.ok) this.ecommerceOrders = await ordRes.json();
            if (logRes.ok) this.ecommerceLogs = await logRes.json();
            if (stRes.ok) this.ecommerceStats = await stRes.json();
        } catch (e) {
            console.error('Error fetching e-commerce data:', e);
        }
    },

    async fetchEcommerceOrders() {
        const params = new URLSearchParams();
        if (this.activeOpcoId) params.set('opco', this.activeOpcoId);
        if (this.ecommerceOrderChannelFilter) params.set('channel', this.ecommerceOrderChannelFilter);
        if (this.ecommerceOrderStatusFilter && this.ecommerceOrderStatusFilter !== 'ALL') {
            params.set('status', this.ecommerceOrderStatusFilter);
        }
        try {
            const res = await fetch(`/api/ecommerce/orders/?${params.toString()}`);
            if (res.ok) this.ecommerceOrders = await res.json();
        } catch (e) {
            console.error('Error fetching e-commerce orders:', e);
        }
    },

    openEcommerceChannelModal(platformOrChannel = null) {
        if (platformOrChannel && typeof platformOrChannel === 'object') {
            this.ecommerceChannelForm = {
                id: platformOrChannel.id,
                name: platformOrChannel.name || '',
                platform: platformOrChannel.platform || 'SHOPIFY',
                store_url: platformOrChannel.store_url || '',
                currency: platformOrChannel.currency || 'EGP',
                commission_percent: Number(platformOrChannel.commission_rate || 0),
                default_plant: platformOrChannel.default_plant || null,
                auto_sync_inventory: platformOrChannel.auto_sync_inventory !== false,
                auto_create_sales_order: platformOrChannel.auto_create_so !== false,
                credentials: {}
            };
        } else {
            const plat = typeof platformOrChannel === 'string' ? platformOrChannel : 'SHOPIFY';
            this.ecommerceChannelForm = {
                id: null,
                name: '',
                platform: plat,
                store_url: '',
                currency: this.defaultCurrency || 'EGP',
                commission_percent: plat === 'AMAZON' ? 12 : (plat === 'NOON' ? 10 : 0),
                default_plant: (this.plants && this.plants[0]) ? this.plants[0].id : null,
                auto_sync_inventory: true,
                auto_create_sales_order: true,
                credentials: {}
            };
        }
        this.showEcommerceChannelModal = true;
    },

    async saveEcommerceChannel() {
        if (!this.ecommerceChannelForm.name) {
            this.showToast(this.isArabic ? 'يرجى إدخال اسم القناة' : 'Please enter a channel name', 'error');
            return;
        }
        const isEdit = !!this.ecommerceChannelForm.id;
        const url = isEdit
            ? `/api/ecommerce/channels/${this.ecommerceChannelForm.id}/`
            : '/api/ecommerce/channels/';
        const payload = {
            opco: this.activeOpcoId || (this.opcos[0] && this.opcos[0].id),
            name: this.ecommerceChannelForm.name,
            platform: this.ecommerceChannelForm.platform,
            store_url: this.ecommerceChannelForm.store_url,
            currency: this.ecommerceChannelForm.currency,
            commission_rate: this.ecommerceChannelForm.commission_percent || 0,
            default_plant: this.ecommerceChannelForm.default_plant || null,
            auto_sync_inventory: this.ecommerceChannelForm.auto_sync_inventory,
            auto_create_so: this.ecommerceChannelForm.auto_create_sales_order
        };
        if (this.ecommerceChannelForm.credentials && Object.keys(this.ecommerceChannelForm.credentials).length > 0) {
            payload.credentials = this.ecommerceChannelForm.credentials;
        }
        try {
            const res = await this.apiFetch(url, { method: isEdit ? 'PATCH' : 'POST', json: payload });
            if (res.ok) {
                this.showEcommerceChannelModal = false;
                this.showToast(this.isArabic ? 'تم حفظ قناة البيع بنجاح' : 'Sales channel saved successfully', 'success');
                await this.fetchEcommerceData();
            } else {
                const err = await res.json().catch(() => ({}));
                this.showToast(this.formatApiError(err, this.isArabic ? 'تعذر حفظ القناة' : 'Failed to save channel'), 'error');
            }
        } catch (e) {
            this.showToast(this.isArabic ? 'تعذر حفظ القناة' : 'Failed to save channel', 'error');
        }
    },

    async deleteEcommerceChannel(id) {
        if (!confirm(this.isArabic ? 'هل أنت متأكد من حذف هذه القناة؟' : 'Are you sure you want to delete this channel?')) return;
        try {
            const res = await this.apiFetch(`/api/ecommerce/channels/${id}/`, { method: 'DELETE' });
            if (res.ok) {
                this.showToast(this.isArabic ? 'تم حذف القناة' : 'Channel deleted', 'success');
                await this.fetchEcommerceData();
            }
        } catch (e) {}
    },

    async testEcommerceChannel(ch) {
        this.ecommerceSyncingId = ch.id;
        try {
            const res = await this.apiFetch(`/api/ecommerce/channels/${ch.id}/test-connection/`, { method: 'POST' });
            const data = await res.json();
            this.showToast(data.message || (data.ok ? 'Connected' : 'Connection failed'), data.ok ? 'success' : 'error');
            await this.fetchEcommerceData();
        } catch (e) {
            this.showToast(this.isArabic ? 'فشل اختبار الاتصال' : 'Connection test failed', 'error');
        } finally {
            this.ecommerceSyncingId = null;
        }
    },

    async syncEcommerceOrders(ch) {
        this.ecommerceSyncingId = ch.id;
        try {
            const res = await this.apiFetch(`/api/ecommerce/channels/${ch.id}/sync-orders/`, { method: 'POST' });
            const data = await res.json();
            this.showToast(data.message || 'Orders synced', data.ok ? 'success' : 'error');
            await this.fetchEcommerceData();
        } catch (e) {
            this.showToast(this.isArabic ? 'فشل سحب الطلبات' : 'Order sync failed', 'error');
        } finally {
            this.ecommerceSyncingId = null;
        }
    },

    async pushEcommerceInventory(ch) {
        this.ecommerceSyncingId = ch.id;
        try {
            const res = await this.apiFetch(`/api/ecommerce/channels/${ch.id}/push-inventory/`, { method: 'POST' });
            const data = await res.json();
            this.showToast(data.message || 'Inventory pushed', data.ok ? 'success' : 'error');
            await this.fetchEcommerceData();
        } catch (e) {
            this.showToast(this.isArabic ? 'فشل تحديث المخزون' : 'Inventory push failed', 'error');
        } finally {
            this.ecommerceSyncingId = null;
        }
    },

    openEcommerceMappingModal() {
        if (!this.ecommerceChannels.length) {
            this.showToast(this.isArabic ? 'قم بربط قناة بيع أولاً' : 'Please connect a sales channel first', 'error');
            return;
        }
        this.ecommerceMappingForm = {
            channel: this.ecommerceChannels[0].id,
            material: (this.materials_list && this.materials_list[0]) ? this.materials_list[0].id : null,
            external_sku: '',
            external_product_id: '',
            external_variant_id: '',
            channel_price: '',
            stock_buffer: 0
        };
        this.showEcommerceMappingModal = true;
    },

    async saveEcommerceMapping() {
        if (!this.ecommerceMappingForm.channel || !this.ecommerceMappingForm.material || !this.ecommerceMappingForm.external_sku) {
            this.showToast(this.isArabic ? 'يرجى استكمال القناة والصنف والكود الخارجي' : 'Please fill channel, material, and external SKU', 'error');
            return;
        }
        const payload = {
            channel: this.ecommerceMappingForm.channel,
            material: this.ecommerceMappingForm.material,
            external_sku: this.ecommerceMappingForm.external_sku,
            external_product_id: this.ecommerceMappingForm.external_product_id || '',
            external_variant_id: this.ecommerceMappingForm.external_variant_id || '',
            channel_price: this.ecommerceMappingForm.channel_price === '' ? null : this.ecommerceMappingForm.channel_price,
            stock_buffer: this.ecommerceMappingForm.stock_buffer || 0
        };
        try {
            const res = await this.apiFetch('/api/ecommerce/mappings/', { method: 'POST', json: payload });
            if (res.ok) {
                this.showEcommerceMappingModal = false;
                this.showToast(this.isArabic ? 'تم حفظ ربط الصنف بنجاح' : 'Product mapping saved', 'success');
                await this.fetchEcommerceData();
            } else {
                const err = await res.json().catch(() => ({}));
                this.showToast(this.formatApiError(err, this.isArabic ? 'تعذر حفظ ربط الصنف' : 'Failed to save product mapping'), 'error');
            }
        } catch (e) {}
    },

    async deleteEcommerceMapping(id) {
        if (!confirm(this.isArabic ? 'حذف ربط هذا الصنف؟' : 'Delete this SKU mapping?')) return;
        try {
            const res = await this.apiFetch(`/api/ecommerce/mappings/${id}/`, { method: 'DELETE' });
            if (res.ok) {
                this.showToast(this.isArabic ? 'تم حذف الربط' : 'Mapping removed', 'success');
                await this.fetchEcommerceData();
            }
        } catch (e) {}
    },

    openEcommerceOrderModal() {
        if (!this.ecommerceChannels.length) {
            this.showToast(this.isArabic ? 'قم بربط قناة بيع أولاً' : 'Please connect a sales channel first', 'error');
            return;
        }
        this.ecommerceOrderForm = {
            channel: this.ecommerceChannels[0].id,
            payment_method: 'COD',
            customer_name: '',
            customer_phone: '',
            shipping_address: '',
            material_id: (this.materials_list && this.materials_list[0]) ? this.materials_list[0].id : null,
            qty: 1
        };
        this.showEcommerceOrderModal = true;
    },

    async saveEcommerceManualOrder() {
        if (!this.ecommerceOrderForm.channel || !this.ecommerceOrderForm.customer_name) {
            this.showToast(this.isArabic ? 'يرجى إدخال اسم العميل والقناة' : 'Please select a channel and enter customer name', 'error');
            return;
        }
        const mat = (this.materials_list || []).find(m => m.id === this.ecommerceOrderForm.material_id);
        const unitPrice = mat ? Number(mat.sales_price || mat.standard_cost || 0) : 0;
        const qty = Number(this.ecommerceOrderForm.qty || 1);
        const taxRate = mat ? Number(mat.tax_rate != null ? mat.tax_rate : 14) : 0;
        const subtotal = Number((unitPrice * qty).toFixed(2));
        const taxAmount = Number((subtotal * taxRate / 100).toFixed(2));
        const grandTotal = Number((subtotal + taxAmount).toFixed(2));
        const extId = `WEB-${Date.now().toString().slice(-6)}`;
        const payload = {
            opco: this.activeOpcoId || (this.opcos[0] && this.opcos[0].id),
            channel: this.ecommerceOrderForm.channel,
            external_order_id: extId,
            external_order_number: extId,
            customer_name: this.ecommerceOrderForm.customer_name,
            customer_phone: this.ecommerceOrderForm.customer_phone,
            shipping_address: this.ecommerceOrderForm.shipping_address,
            payment_method: this.ecommerceOrderForm.payment_method,
            fulfillment_status: 'PENDING',
            subtotal: subtotal,
            tax_amount: taxAmount,
            grand_total: grandTotal,
            lines: mat ? [{
                material: mat.id,
                external_sku: mat.sku || mat.code || '',
                product_name: mat.name,
                quantity: qty,
                unit_price: unitPrice,
                tax_rate: taxRate,
                line_total: subtotal
            }] : []
        };
        try {
            const res = await this.apiFetch('/api/ecommerce/orders/', { method: 'POST', json: payload });
            if (res.ok) {
                this.showEcommerceOrderModal = false;
                this.showToast(this.isArabic ? 'تم تسجيل الطلب الإلكتروني' : 'E-Commerce order created', 'success');
                await this.fetchEcommerceData();
            } else {
                const err = await res.json().catch(() => ({}));
                this.showToast(this.formatApiError(err, this.isArabic ? 'تعذر تسجيل الطلب الإلكتروني' : 'Failed to create E-Commerce order'), 'error');
            }
        } catch (e) {
            this.showToast(this.isArabic ? 'تعذر الاتصال بالسيرفر لتسجيل الطلب' : 'Network error creating order', 'error');
        }
    },

    async convertEcommerceOrderToSO(ord) {
        try {
            const res = await this.apiFetch(`/api/ecommerce/orders/${ord.id}/convert-to-so/`, { method: 'POST' });
            const data = await res.json();
            if (res.ok) {
                const soNum = data.so_number || data.sales_order_number || '';
                this.showToast(
                    this.isArabic ? `تم تحويل الطلب إلى أمر البيع ${soNum}` : `Converted to Sales Order ${soNum}`,
                    'success'
                );
                await this.fetchEcommerceData();
                if (typeof this.fetchSalesOrders === 'function') this.fetchSalesOrders();
            } else {
                this.showToast(data.error || 'Conversion failed', 'error');
            }
        } catch (e) {
            this.showToast(this.isArabic ? 'فشل تحويل الطلب' : 'Failed to convert order', 'error');
        }
    },

    copyWebhookUrl(relativeUrl) {
        const fullUrl = String(relativeUrl || '').startsWith('http')
            ? relativeUrl
            : `${window.location.origin}${relativeUrl}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(fullUrl).then(() => {
                this.showToast(this.isArabic ? 'تم نسخ رابط Webhook' : 'Webhook URL copied', 'success');
            });
        } else {
            prompt('Webhook URL:', fullUrl);
        }
    }
};
