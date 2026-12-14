import { utils } from './modules/utils.js';
import { inventoryModule } from './modules/inventory.js';
import { orgModule } from './modules/org_builder.js';
import { itemMasterModule } from './modules/itemMaster.js';

console.log("🚀 REDIVIO Core v1.0.5 Loaded");
console.log("🌍 Current Language Mode (isArabic):", window.is_arabic);

const { createApp } = Vue;

createApp({
    delimiters: ['[[', ']]'],
    data() {
        return {
            searchQuery: '',
            scannerInstance: null,
            isScanning: false, // لازم يتعرف هنا عشان الـ HTML يشوفه
            barcodeQuery: '',
            // 🚀 ضيف المتغير ده هنا في أول سطر
            activeOperation: null,
            showBrandDropdown: false,
            showActivityLog: false,
            showNotificationsDropdown: false,
            showOpcoDropdown: false,
            showUserMenu: false,
            globalSearchQuery: '',
            showGlobalSearchResults: false,
            brandSidebarCollapsed: (() => {
                try {
                    const saved = localStorage.getItem('redivio_brand_sidebar_collapsed');
                    if (saved !== null) return saved === 'true';
                } catch(e) {}
                return true;
            })(),
            brandSidebarHovered: false,

            // 🎨 UI Design Version ('brand' = New Redivio Brand UI, 'classic' = Classic Glass UI)
            uiVersion: (() => {
                try {
                    const saved = localStorage.getItem('redivio_ui_version');
                    if (saved === 'classic' || saved === 'brand') return saved;
                } catch(e) {}
                return 'brand';
            })(),

            // 🌓 Theme System (Dark / Light Mode — default Light for New Brand UI)
            theme: (() => {
                try {
                    const saved = localStorage.getItem('redivio_theme');
                    if (saved) return saved;
                    const uiVer = localStorage.getItem('redivio_ui_version') || 'brand';
                    return uiVer === 'brand' ? 'light' : 'dark';
                } catch(e) {}
                return 'light';
            })(),
            
            // Odoo Chatter & Collaboration System
            chatterMode: null,
            newChatterNote: '',
            chatterNotifyUserId: '',
            activeChatterModel: '',
            activeChatterId: null,
            activeChatterMessages: [],
            activeActivities: [],
            newActivity: { type: 'todo', due_date: '', summary: '', note: '', assigned_to: null },
            notifications: [],
            myPendingActivities: [],
            activeNotificationTab: 'tasks',

            // SaaS Configurations
            systemMode: 'modular',
            purchasedModules: [],

            // 🚀 التعديل الأول: ضيف السطرين دول هنا بالظبط
            showQtyModal: false,
            scannedItemData: {
                material_id: null,
                material_name: '',
                sku: '',
                ordered_qty: 0,
                scan_qty: 1
            },

            // 1. استعادة الشاشة النشطة من الرابط أو التخزين المحلي لمنع الرجوع للداش بورد عند الريفريش
            view: (() => {
                try {
                    const hash = window.location.hash ? window.location.hash.replace(/^#/, '').trim() : '';
                    if (hash) return hash;
                    const saved = localStorage.getItem('redivio_active_view');
                    if (saved) return saved;
                } catch(e) {}
                return 'dashboard';
            })(),
            vendorsListBackView: null,
            inventoryMoves: [],
            // 🚀 التبويبات مع استعادة الحالة النشطة
            inventoryTab: (() => {
                try { return localStorage.getItem('redivio_inventory_tab') || 'levels'; } catch(e) { return 'levels'; }
            })(),
            posTab: (() => {
                try { return localStorage.getItem('redivio_pos_tab') || 'cashier'; } catch(e) { return 'cashier'; }
            })(),
            posReportTab: 'detailed_sales',
            posMode: localStorage.getItem('pos_mode') || 'restaurant',
            activePOSSession: null,
            posTerminals: [],
            selectedTerminalId: localStorage.getItem('selected_terminal_id') || '',
            posOpeningBalance: 0.00,
            showTerminalFormModal: false,
            terminalForm: { id: null, code: '', name: '', terminal_type: 'DIRECT', is_active: true, allowed_users: [] },
            posCart: [],
            showPosVariantModal: false,
            selectedPosItemForVariants: null,
            showMassUploadMenu: false,
            expandedItemRows: [],
            materialViewMode: 'cards',
            showMasterVariantManagerModal: false,
            selectedMasterItemForVariants: null,
            showVariantFormPanel: false,
            isEditingVariant: false,
            savingVariant: false,
            variantForm: { id: null, variant_name: '', sku: '', barcode: '', sales_price: 0 },
            variantImagePreview: null,
            variantFileToUpload: null,
            showImageLightboxModal: false,
            lightboxImageUrl: '',
            lightboxTitle: '',
            // 🏷️ حقول الخصم الحالي على الفاتورة
            posDiscount: {
                type: 'none',       // 'none' | 'percentage' | 'fixed'
                value: 0,           // نسبة % أو مبلغ ثابت
                amount: 0,          // المبلغ الفعلي بعد الحساب
                promoCodeText: '',  // كود العرض المستخدم (إن وجد)
                approvedBy: '',     // اسم المدير الذي وافق
            },
            posSearch: '',
            posCategory: 'all',
            posPaymentMethod: 'cash',
            posStats: { total_revenue: 0, cash_total: 0, instapay_total: 0, credit_total: 0, top_items: [], ingredients: [] },
            posSelectedCartIndex: null,
            posShowNumpad: false,
            // 📅 فلاتر لوحة تحكم المطعم
            posDashboardFilters: {
                from: '',
                to: '',
                terminal: ''
            },
            posNumpadBuffer: '',
            posOrderType: 'DINE_IN',
            posTableNumber: '',
            posTableId: null,
            posExistingOrderId: null,
            posGuestCount: 1,
            // 🚚 بيانات عميل التوصيل
            posDeliveryCustomer: {
                name: '',
                phone: '',
                address: '',
                notes: ''
            },
            posFloors: [],
            posTables: [],
            activeFloorId: null,
            isLayoutEditMode: false,
            draggedTable: null,
            dragOffset: { x: 0, y: 0 },
            selectedLayoutTable: null,
            showTableActionModal: false,
            showTableModal: false,
            showFloorModal: false,
            tableForm: { id: null, number: '', seats_limit: 4, shape: 'square', current_guests: 1, position_x: 50, position_y: 50 },
            posActiveCashierId: null,
            posSessionsHistory: [],
            posSessionsFilters: {
                terminal: '',
                from: '',
                to: '',
                viewMode: 'grid'
            },
            selectedSession: null,
            posOrdersHistory: [],
            kdsOrders: [],
            kdsInterval: null,
            kdsCurrentTime: new Date(),
            draggedOrder: null,
            salesTab: (() => {
                try { return localStorage.getItem('redivio_sales_tab') || 'dashboard'; } catch(e) { return 'dashboard'; }
            })(),
            ecommerceTab: (() => {
                try { return localStorage.getItem('redivio_ecommerce_tab') || 'overview'; } catch(e) { return 'overview'; }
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
            ],
            soSearch: '',
            soViewMode: 'list',
            soStatusFilter: 'ALL',
            poViewMode: 'list',
            poSearch: '',
            accountingTab: (() => {
                try { return localStorage.getItem('redivio_accounting_tab') || 'dashboard'; } catch(e) { return 'dashboard'; }
            })(),
            accounts: [],
            accountsTree: [],
            costCenters: [],
            journalEntries: [],
            glEntries: [],
            purchaseInvoices: [],
            paymentEntries: [],
            accountingReports: {
                trialBalance: null,
                profitAndLoss: null,
                balanceSheet: null
            },
            glFilters: {
                account_id: '',
                from_date: '',
                to_date: '',
                voucher_no: '',
                party_type: '',
                party_id: ''
            },
            reportFilters: {
                from_date: '',
                to_date: '',
                as_of_date: ''
            },
            accountSearch: '',
            accountRootFilter: 'ALL',
            accountViewMode: 'tree',
            expandedAccountNodes: {},
            jvSearch: '',
            jvViewMode: 'list',
            jvStatusFilter: 'ALL',
            piSearch: '',
            piStatusFilter: 'ALL',
            selectedPurchaseInvoice: null,
            showInvoiceDetailsModal: false,
            invoiceDetailsTab: 'items',
            paySearch: '',
            payTypeFilter: 'ALL',
            activeReportTab: (() => {
                try { return localStorage.getItem('redivio_report_tab') || 'trial_balance'; } catch(e) { return 'trial_balance'; }
            })(),
            reportSearch: '',
            reportRootFilter: 'ALL',
            expandedReportNodes: {},
            reportViewMode: 'tree',
            reportHideZero: false,
            coaHideZero: false,
            vendorSearch: '',
            vendorTypeFilter: 'ALL',
            vendorViewMode: 'cards',
            expandedCategoryNodes: {},
            // 📦 المجموعات المخزنية والأصناف (دمج Odoo & ERPNext)
            categorySearch: '',
            categoryFilter: 'ALL',
            categoryViewMode: 'cards',
            materialFilter: 'ALL',
            selectedCategoryFilter: '',
            selectedVendorFilter: '',
            customers: [],
            salesOrders: [],
            salesInvoices: [],
            customerPayments: [],
            reportFilters: {
                material_id: '',
                location_id: '',
                date_from: '',
                date_to: ''
            },
            loading: false,
            sidebarCollapsed: true,
            isArabic: window.is_arabic,
            isEditing: false,
            isAdvancedMode: false,
            posOrdersState: {}, // { orderId: status },
            showStockAdjustModal: false,
            stockAdjustForm: {
                bin_id: '',
                bin_code: '',
                current_quantity: 0,
                new_quantity: 0,
                reason: '',
                is_new_bin: false
            },

            confirmModal: {
                show: false,
                onConfirm: null,
                onCancel: null
            },
            
            isInventoryCountActive: false,
            openingCountReviewItems: [],
            openingCountErrors: [],
            openingCountSearchQuery: '',
            openingCountSortKey: '',
            openingCountSortAsc: true,

            // 2. تحديث القائمة الجانبية لتكون "موديولات" بدلاً من شاشات
            sidebarGroups: {
                settings: [
                    { id: 'global_config', name: { ar: 'الإعدادات العامة', en: 'Global Config' }, icon: 'fas fa-cogs' },
                    { id: 'users', name: { ar: 'المستخدمين', en: 'Users' }, icon: 'fas fa-users' }
                ],
                operations: [
                    { id: 'org_builder', name: { ar: 'بناء الهيكل', en: 'Org Builder' }, icon: 'fas fa-sitemap' },
                    // موديول واحد شامل للمخزون
                    { id: 'inventory_module', name: { ar: 'RIMS (المخزون)', en: 'RIMS (Inventory)' }, icon: 'fas fa-archive' },
                    { id: 'procurement_module', name: { ar: 'RPMS (المشتريات)', en: 'RPMS (Procurement)' }, icon: 'fas fa-shopping-cart' },
                    { id: 'sales_module', name: { ar: 'إدارة المبيعات', en: 'Sales & CRM' }, icon: 'fas fa-cart-shopping' },
                    { id: 'accounting_module', name: { ar: 'المحاسبة والمالية', en: 'Accounting' }, icon: 'fas fa-file-invoice-dollar' },
                    { id: 'restaurant_pos_module', name: { ar: 'نقاط البيع (POS)', en: 'POS System' }, icon: 'fas fa-cash-register' },
                    { id: 'contracting_module', name: { ar: 'RCMS (المقاولات والمشاريع)', en: 'RCMS (Contracting)' }, icon: 'fas fa-hard-hat' }
                ]
            },


            ...(utils.state || {}),
            ...(inventoryModule.state || {}),
            ...(itemMasterModule.state || {}),
            categories: [],
            sale_groups: [],

            user: { name: '...', role: '...', is_superuser: false },

            config: {
                company_name: '',
                is_holding: false,
                tax_id: '',
                cr_number: '',
                created_at: null,
                logo: null
            },

            showSubscriptionModal: false,
            checkoutPlan: null,
            paymentScreen: false,
            paymentMethod: 'stripe',
            cardNum: '',
            cardName: '',
            cardExpiry: '',
            cardCvc: '',
            walletPhone: '',

            license: {
                daysRemaining: 15,
                companyName: '...',
                isExpired: false,
                plan: 'free',
                skuLimit: 50,
                daysLimit: 15,
                skuCount: 0,
                pendingPlan: null,
                pendingStatus: null,
                pendingPaymentMethod: null
            },
            topMaterials: [],

            activeUsers: [
                { id: 1, name: 'Ahmed Ali', role: 'Administrator', status: 'online', last_action: 'Dashboard View' },
                { id: 2, name: 'Sara Kamel', role: 'Sales Manager', status: 'online', last_action: 'Creating Invoice' },
                { id: 3, name: 'Omar Zaid', role: 'WMS Supervisor', status: 'away', last_action: 'Stock Count' }
            ],
            kpis: {
                inventory: { total_items: 0, stock_qty: 0, dead_stock: 0, critical_items: 0 },
                sales: { total: 0, delivered: 0, remaining_delivery: 0, invoiced: 0, remaining_invoice: 0 },
                procurement: { total: 0, received: 0, invoiced: 0, paid: 0 },
                finance: { invoices: 0, collected: 0, remaining: 0 },
                vendors: 0,
                customers_count: 0
            },
            companyUsers: [],
            userSearch: '',
            allOpcos: [],
            opcos: [],

            subsidiaries: [],
            plants: [],
            locations: [],
            bins: [],
            materials_list: [],
            sale_groups: [],
            inventoryList: [],
            wms_stats: {},
            selectedItemCard: null,
            vendors: [],
            selectedVendor: null,
            vendorLedger: null,
            purchase_orders: [],
            procTab: 'pos',
            purchase_requisitions: [],
            selectedPR: null,
            showPRModal: false,
            selectedRFQ: null,
            showRFQModal: false,
            rfqs: [],
            supplier_quotations: [],
            quotation_comparisons: [],
            purchase_returns: [],
            warehouse_transfers: [],
            stock_scraps: [],
            sales_returns: [],
            pending_pos: [],
            poSearchQuery: '',
            accountingPOSearchQuery: '',

            // --- 🏗️ RCMS Contracting & Construction Module State ---
            contractingTab: 'dashboard',
            projects: [],
            jobContracts: [],
            costSheets: [],
            fabricationOrders: [],
            manufacturingOrders: [],
            loadingNotes: [],
            contractAbstracts: [],
            checkTransactions: [],
            siteCustodies: [],
            paymentRequests: [],
            contractingStats: {
                active_projects_count: 0,
                total_contract_value: 0,
                total_actual_cost: 0,
                average_progress: 0,
                total_held_checks_amount: 0,
                active_custody_balance: 0,
                fabrication_orders_count: 0,
                manufacturing_orders_count: 0,
                loading_notes_count: 0,
                active_projects: []
            },
            projectSearch: '',
            projectFilter: 'ALL',
            projectListViewMode: 'cards',
            contractSearch: '',
            contractTypeFilter: 'ALL',
            contractViewMode: 'cards',
            costSheetSearch: '',
            fabricationSubTab: 'orders',
            fabricationSearch: '',
            fabricationStatusFilter: 'ALL',
            loadingNoteSearch: '',
            loadingNoteStatusFilter: 'ALL',
            abstractSearch: '',
            abstractTypeFilter: 'ALL',
            abstractViewMode: 'cards',
            checkSearch: '',
            checkStatusFilter: 'ALL',
            custodySearch: '',
            paymentRequestSearch: '',


            showModal: false,
            selectedDeliveryNote: null,
            selectedDeliveryNoteSO: null,
            showDeliveryNoteModal: false,
            deliveryActiveTab: 'operations',
            selectedSalesInvoice: null,
            selectedSalesInvoiceSO: null,
            showSalesInvoiceModal: false,
            invoiceActiveTab: 'lines',
            materialTab: 'general',
            headerMaterials: [],
            modalType: '',
            draggedType: null,
            orgViewMode: 'tree',
            orgSearchQuery: '',
            orgExpandedItems: {},
            activeOpcoId: null,
            parentOpcoId: null,
            activePlantId: null,
            activeLocationId: null,
            imagePreview: null,
            selectedFile: null,
            newLogoFile: null,
            sqAttachmentFile: null,
            isSeedingCOA: false,

            modalTitles: {
                plant: { ar: 'إضافة منشأة جديدة', en: 'Add New Facility' },
                location: { ar: 'إضافة موقع تخزين', en: 'Add Storage Location' },
                bin: { ar: 'إضافة رف/حاوية', en: 'Add New Bin' },
                material: { ar: 'تعريف صنف جديد', en: 'Define New Material' },
                stock_entry: { ar: 'إذن استلام / تحويل مخزني', en: 'Stock Inbound / Transfer' },
                po: { ar: 'أمر توريد جديد', en: 'New Purchase Order' },
                opco: { ar: 'إضافة شركة تابعة / مشغلة', en: 'Add Subsidiary / OpCo' },
                salesorder: { ar: 'أمر بيع جديد', en: 'New Sales Order' },
                customer: { ar: 'بيانات عميل جديد', en: 'Customer Information' },

                view_po: { ar: 'تفاصيل أمر التوريد', en: 'Purchase Order Details' },
                payment: { ar: 'تحصيل دفعة مالية', en: 'Record Payment' },
                delivery: { ar: 'صرف بضاعة', en: 'Order Delivery' },
                so_delivery: { ar: 'صرف بضاعة من أمر بيع', en: 'WMS Sales Delivery' },
                user: { ar: 'إدارة حساب مستخدم', en: 'User Account Management' },
                pr: { ar: 'طلب شراء جديد (PR)', en: 'New Purchase Requisition (PR)' },
                rfq: { ar: 'طلب عرض سعر (RFQ)', en: 'Request For Quotation (RFQ)' },
                sq: { ar: 'تسجيل عرض سعر مورد (Supplier Quote)', en: 'Record Supplier Quotation' },
                matrix: { ar: 'مقارنة عروض الأسعار (Matrix)', en: 'Quotation Comparison Matrix' },
                rtv: { ar: 'مرتجع مشتريات (RTV)', en: 'Purchase Return (RTV)' },
                transfer: { ar: 'تحويل بين المخازن (Transfer)', en: 'Warehouse Transfer' },
                scrap: { ar: 'إذن تخريد / هالك (Scrap)', en: 'Stock Scrap' },
                account: { ar: 'بطاقة حساب مالي (Account)', en: 'Financial Account' },
                journal_entry: { ar: 'سند قيد محاسبي مزدوج (Journal Entry)', en: 'Journal Entry Voucher' },
                purchase_invoice: { ar: 'فاتورة شراء ومطالبة مورد (Purchase Invoice)', en: 'Purchase Invoice' },
                payment_entry: { ar: 'سند قبض / صرف نقدية (Payment Entry)', en: 'Payment Entry' },
                vendor: { ar: 'بيانات المورد (Vendor Profile)', en: 'Vendor Profile' },
                category: { ar: 'مجموعة أصناف مخزنية (Item Group)', en: 'Item Group / Category' },
                contracting_project: { ar: 'مشروع إنشائي جديد (New Project)', en: 'New Construction Project' },
                contracting_contract: { ar: 'عقد مقاولة / مقاول باطن (Contract / Subcontract)', en: 'Job Contract / Subcontract' },
                contracting_abstract: { ar: 'مستخلص أعمال جاري/ختامي (Progress Abstract)', en: 'Contract Progress Abstract' },
                contracting_check: { ar: 'شيك تجاري / ورقة قبض أو دفع (Commercial Check)', en: 'Commercial Check Transaction' },
                contracting_custody: { ar: 'عهدة نقدية لمهندس موقع (Site Cash Custody)', en: 'Site Petty Cash Custody' },
                contracting_payment_request: { ar: 'طلب صرف موقع (Site Payment Request)', en: 'Site Payment Request' },
                contracting_fabrication: { ar: 'أمر تصنيع وتشغيل ورشة جديد', en: 'New Fabrication Order' },
                contracting_mo: { ar: 'أمر إنتاج وتشغيل ورشة (MO)', en: 'New Manufacturing Order (MO)' },
                contracting_loading_note: { ar: 'إذن تحميل وتسيير سيارات للموقع', en: 'New Site Dispatch / Loading Note' }
            },

            forms: {
                ...(inventoryModule.state?.forms || {}),
                category: {
                    id: null,
                    code: '',
                    name: '',
                    parent: null,
                    default_putaway_strategy: 'fixed'
                },
                account: {
                    id: null,
                    account_number: '',
                    account_name: '',
                    root_type: 'ASSET',
                    account_type: 'OTHER',
                    parent: null,
                    is_group: false,
                    currency: 'EGP',
                    extra_data: {}
                },
                journal_entry: {
                    id: null,
                    entry_number: '',
                    posting_date: new Date().toISOString().substring(0, 10),
                    entry_type: 'JOURNAL_ENTRY',
                    reference_number: '',
                    user_remark: '',
                    extra_data: {},
                    lines: [
                        { account: '', party_type: 'NONE', party_id: null, party_name: '', debit: 0, credit: 0, remark: '' },
                        { account: '', party_type: 'NONE', party_id: null, party_name: '', debit: 0, credit: 0, remark: '' }
                    ]
                },
                purchase_invoice: {
                    id: null,
                    vendor: '',
                    purchase_order: null,
                    posting_date: new Date().toISOString().substring(0, 10),
                    due_date: new Date().toISOString().substring(0, 10),
                    subtotal: 0,
                    tax_amount: 0,
                    discount_amount: 0,
                    grand_total: 0,
                    credit_to_account: null,
                    expense_account: null,
                    notes: '',
                    items: [],
                    extra_data: {}
                },
                payment_entry: {
                    id: null,
                    payment_type: 'RECEIVE',
                    party_type: 'CUSTOMER',
                    party_id: null,
                    party_name: '',
                    sales_invoice: null,
                    purchase_invoice: null,
                    paid_from_account: null,
                    paid_to_account: null,
                    paid_amount: 0,
                    posting_date: new Date().toISOString().substring(0, 10),
                    payment_method: 'CASH',
                    reference_no: '',
                    notes: '',
                    extra_data: {}
                },
                opco: { id: null, code: '', name: '', currency: 'EGP', parent: null, is_holding: false },
                plant: { id: null, opco: null, code: '', name: '' },
                location: { id: null, plant: null, code: '', name: '' },
                bin: { id: null, plant: null, code: '' },
                material: {
                    id: null,
                    sku: '',
                    name: '',
                    category: '',
                    base_uom: 'PCS',
                    barcode: '',
                    standard_price: 0,
                    sales_price: 0,
                    tax_rate: 14,
                    // 🚀 الهيكل الجديد لدعم تعدد الشركات
                    company_assignments: [
                        { opco_id: null, bins: [], primary_bin: null }
                    ],
                    tracking: 'none',
                    reorder_level: 0,
                    max_level: 0,
                    is_pos_item: false,
                    is_ecommerce_item: false,
                    ecommerce_price: '',
                    is_combo: false,
                    sale_group: '',
                    expiry_date: null,
                    recipe_lines: [],
                    combo_lines: [],
                    allowed_terminals: [],
                    has_variants: false,
                    variants: [],
                    default_vendor: null,
                    vendor_part_number: '',
                    lead_time_days: 1
                },
                po: {
                    id: null,
                    vendor: '',
                    po_number: '',
                    is_tax_inclusive: false, // شامل الضريبة؟
                    tax_rate: 14, // نسبة الضريبة الافتراضية
                    lines: [{ material: '', quantity: 1, unit_price: 0 }]
                },

                stock_entry: { 
                    items: [], 
                    po_id: '', 
                    filterType: 'ALL', 
                    groupBy: 'none', 
                    payment_method: 'CASH', 
                    tax_rate: 14,
                    date_from: '',
                    date_to: '',
                    contact_search: '',
                    terminal: '',
                    transfer_material: '',
                    transfer_source_bin: '',
                    transfer_dest_bin: '',
                    transfer_quantity: 1
                },
                customer: { id: null, code: 'CUST-1001', name: '', tax_id: '', email: '', phone: '', address: '' },
                vendor: {
                    id: null, code: '', name: '', vendor_type: 'COMPANY', vendor_group: 'Local',
                    tax_id: '', email: '', phone: '', contact_name: '', website: '', address: '',
                    city: '', country: 'Egypt', credit_limit: 0, payment_terms: 'NET 30',
                    currency: 'EGP', balance: 0, extra_data: {}
                },
                salesorder: {
                    id: null,
                    customer: '',
                    so_number: `SO-${Date.now()}`,
                    status: 'DRAFT',
                    delivery_date: '',
                    customer_po_reference: '',
                    customer_po_date: '',
                    currency: 'EGP',
                    exchange_rate: 1.0,
                    payment_terms: 'IMMEDIATE',
                    shipping_terms: '',
                    shipping_address: '',
                    billing_address: '',
                    subtotal: 0,
                    discount_rate: 0,
                    discount_amount: 0,
                    total_amount: 0,
                    tax_amount: 0,
                    grand_total: 0,
                    terms_and_conditions: '',
                    notes: '',
                    extra_data: {},
                    activeTab: 'items',
                    lines: [{ material: '', uom: 'Unit', quantity: 1, unit_price: 0, discount_rate: 0, tax_rate: 14 }]
                },
                payment: {
                    invoice: null,
                    customer: null,
                    amount: 0,
                    method: 'CASH',
                    reference: ''
                },
                user: { id: null, email: '', role: 'cashier', company: null, password: '' },
                pr: { pr_number: '', title: '', requesting_department: '', notes: '', lines: [{ material: '', quantity: 1 }] },
                rfq: { rfq_number: '', pr: '', title: '', deadline: '', notes: '' },
                sq: { rfq: '', vendor: '', total_amount: 0, notes: '', lines: [{ material: '', quantity: 1, unit_price: 0 }] },
                matrix: { rfq: '', title: '', notes: '', winning_vendor: '' },
                rtv: { return_number: '', po: '', vendor: '', notes: '', lines: [{ material: '', quantity: 1, return_reason: 'Defective' }] },
                transfer: { transfer_number: '', source_plant: '', target_plant: '', notes: '', lines: [{ material: '', quantity: 1 }] },
                scrap: { scrap_number: '', plant: '', notes: '', lines: [{ material: '', quantity: 1, reason: 'Expired' }] },
                
                // 🏗️ Contracting Forms
                contracting_project: {
                    id: null,
                    code: '',
                    name: '',
                    customer: null,
                    consultant_name: '',
                    project_manager: '',
                    site_engineer: '',
                    location_address: '',
                    start_date: new Date().toISOString().substring(0, 10),
                    end_date: null,
                    contract_value: 0,
                    estimated_cost: 0,
                    progress_percent: 0,
                    status: 'IN_PROGRESS',
                    notes: ''
                },
                contracting_contract: {
                    id: null,
                    project: null,
                    contract_type: 'MAIN',
                    contract_number: '',
                    title: '',
                    customer: null,
                    subcontractor: null,
                    contract_date: new Date().toISOString().substring(0, 10),
                    start_date: new Date().toISOString().substring(0, 10),
                    end_date: null,
                    total_amount: 0,
                    advance_payment_pct: 0,
                    advance_payment_amount: 0,
                    advance_deduction_pct: 10,
                    retention_pct: 5,
                    primary_insurance_amount: 0,
                    final_insurance_amount: 0,
                    penalty_per_day: 0,
                    warranty_period_months: 12,
                    status: 'ACTIVE',
                    notes: ''
                },
                contracting_abstract: {
                    id: null,
                    project: null,
                    contract: null,
                    abstract_type: 'CLIENT',
                    abstract_number: '',
                    is_final: false,
                    date: new Date().toISOString().substring(0, 10),
                    period_from: null,
                    period_to: null,
                    current_work_amount: 0,
                    previous_work_amount: 0,
                    cumulative_work_amount: 0,
                    advance_deduction: 0,
                    retention_deduction: 0,
                    other_deductions: 0,
                    vat_amount: 0,
                    net_payable_amount: 0,
                    status: 'DRAFT',
                    notes: ''
                },
                contracting_check: {
                    id: null,
                    check_type: 'RECEIVABLE',
                    check_number: '',
                    bank_name: '',
                    branch: '',
                    amount: 0,
                    currency: 'EGP',
                    issue_date: new Date().toISOString().substring(0, 10),
                    due_date: new Date().toISOString().substring(0, 10),
                    project: null,
                    party_name: '',
                    customer: null,
                    vendor: null,
                    status: 'HELD',
                    action_date: null,
                    rejection_reason: '',
                    notes: ''
                },
                contracting_custody: {
                    id: null,
                    project: null,
                    custody_code: '',
                    custodian_name: '',
                    assigned_amount: 0,
                    open_date: new Date().toISOString().substring(0, 10),
                    status: 'ACTIVE',
                    notes: ''
                },
                contracting_payment_request: {
                    id: null,
                    project: null,
                    request_number: '',
                    date: new Date().toISOString().substring(0, 10),
                    beneficiary_type: 'SUBCONTRACTOR',
                    beneficiary_name: '',
                    vendor: null,
                    amount: 0,
                    reason: '',
                    payment_method: 'BANK_TRANSFER',
                    status: 'PENDING_PM'
                },
                contracting_fabrication: {
                    id: null,
                    order_number: '',
                    project: null,
                    contract: null,
                    boq_sheet: null,
                    title: '',
                    order_date: new Date().toISOString().substring(0, 10),
                    target_date: '',
                    responsible_engineer: '',
                    workshop_name: 'مصنع الألمنيوم والواجهات والحديد',
                    drawing_ref: '',
                    revision_no: 0,
                    total_pages: 1,
                    total_qty: 0,
                    progress_percent: 0,
                    status: 'DRAFT',
                    notes: ''
                },
                contracting_mo: {
                    id: null,
                    mo_number: '',
                    fabrication_order: null,
                    project: null,
                    product_name: '',
                    workcenter: 'قسم التقطيع والتجميع واللحام',
                    planned_start_date: new Date().toISOString().substring(0, 10),
                    planned_end_date: '',
                    planned_qty: 1,
                    produced_qty: 0,
                    scrap_qty: 0,
                    status: 'CONFIRMED',
                    notes: ''
                },
                contracting_loading_note: {
                    id: null,
                    note_number: '',
                    project: null,
                    fabrication_order: null,
                    vehicle_plate: '',
                    vehicle_type: 'تريلا نقل ثقيل / جامبو',
                    driver_name: '',
                    driver_phone: '',
                    driver_national_id: '',
                    supervisor_name: '',
                    destination_site: '',
                    total_packages_count: 1,
                    dispatch_date: new Date().toISOString().substring(0, 10),
                    status: 'LOADED',
                    notes: ''
                }
            }
        };
    },

    computed: {
        totalNotificationsCount() {
            const tasksCount = (this.myPendingActivities && Array.isArray(this.myPendingActivities)) ? this.myPendingActivities.length : 0;
            const notifCount = (this.notifications && Array.isArray(this.notifications)) ? this.notifications.length : 0;
            return tasksCount + notifCount;
        },

        executiveKpis() {
            const pos = this.purchase_orders || [];
            const sos = this.salesOrders || [];
            const pInvoices = this.purchaseInvoices || [];
            const sInvoices = this.salesInvoices || [];

            // Procurement calculations (exclude DRAFT & CANCELLED POs)
            const activePos = pos.filter(p => !['DRAFT', 'CANCELLED'].includes((p.status || '').toUpperCase()));
            const procTotal = activePos.reduce((sum, p) => sum + (parseFloat(p.grand_total || p.total_amount) || 0), 0);
            const procReceived = pos.filter(p => (p.status || '').toUpperCase() === 'RECEIVED').reduce((sum, p) => sum + (parseFloat(p.grand_total || p.total_amount) || 0), 0);
            const procPaid = pInvoices.filter(inv => (inv.status || '').toUpperCase() !== 'CANCELLED').reduce((sum, inv) => {
                const isPaid = (inv.status || '').toUpperCase() === 'PAID';
                return sum + (parseFloat(isPaid ? (inv.grand_total || inv.total_amount) : (inv.paid_amount || 0)) || 0);
            }, 0);
            const finPayables = pInvoices
                .filter(inv => !['PAID', 'CANCELLED'].includes((inv.status || '').toUpperCase()))
                .reduce((sum, inv) => {
                    const total = parseFloat(inv.grand_total || inv.total_amount) || 0;
                    const paid = parseFloat(inv.paid_amount) || 0;
                    return sum + Math.max(0, total - paid);
                }, 0);

            // Sales calculations
            const salesTotal = sos.reduce((sum, s) => sum + (parseFloat(s.grand_total || s.total_amount) || 0), 0);
            const salesDelivered = sos.filter(s => ['DELIVERED', 'SHIPPED'].includes((s.status || '').toUpperCase())).reduce((sum, s) => sum + (parseFloat(s.grand_total || s.total_amount) || 0), 0);
            const salesRemaining = Math.max(0, salesTotal - salesDelivered);

            // Finance calculations
            const finInvoices = sInvoices.filter(inv => (inv.status || '').toUpperCase() !== 'CANCELLED').reduce((sum, inv) => sum + (parseFloat(inv.total_amount || inv.grand_total) || 0), 0);
            const finCollected = sInvoices.filter(inv => (inv.status || '').toUpperCase() !== 'CANCELLED').reduce((sum, inv) => {
                const isPaid = (inv.status || '').toUpperCase() === 'PAID';
                return sum + (parseFloat(isPaid ? (inv.total_amount || inv.grand_total) : (inv.paid_amount || 0)) || 0);
            }, 0);
            const finReceivables = Math.max(0, finInvoices - finCollected);
            const currentAssets = finReceivables + finCollected;
            const liquidityRatio = finPayables > 0 ? (currentAssets / finPayables).toFixed(1) : (currentAssets > 0 ? '∞' : '0.0');

            const totalOrdersCount = pos.length + sos.length;
            const totalRevenue = finCollected > 0 ? finCollected : (finInvoices > 0 ? finInvoices : salesTotal);

            return {
                procurementTotal: procTotal,
                procurementReceived: procReceived,
                procurementPaid: procPaid,
                financePayables: finPayables,
                liquidityRatio: liquidityRatio,
                salesTotal: salesTotal,
                salesDelivered: salesDelivered,
                salesRemaining: salesRemaining,
                financeInvoices: finInvoices,
                financeCollected: finCollected,
                financeReceivables: finReceivables,
                totalOrdersCount: totalOrdersCount,
                totalRevenue: totalRevenue,
                currentMonthRevenue: totalRevenue
            };
        },

        recentOrdersList() {
            let list = [];
            (this.purchase_orders || []).forEach(po => {
                list.push({
                    id: 'po-' + po.id,
                    type: 'po',
                    ref: po.po_number || `#PO-${po.id}`,
                    party_name: po.vendor_name || 'Vendor',
                    amount: parseFloat(po.total_amount) || 0,
                    status: (po.status || 'DRAFT').toUpperCase(),
                    date: po.created_at || po.order_date || ''
                });
            });
            (this.salesOrders || []).forEach(so => {
                list.push({
                    id: 'so-' + so.id,
                    type: 'so',
                    ref: so.so_number || `#SO-${so.id}`,
                    party_name: so.customer_name || 'Customer',
                    amount: parseFloat(so.grand_total || so.total_amount) || 0,
                    status: (so.status || 'DRAFT').toUpperCase(),
                    date: so.created_at || so.order_date || ''
                });
            });
            list.sort((a, b) => (b.date > a.date ? 1 : -1));
            if (this.searchQuery && this.searchQuery.trim()) {
                const q = this.searchQuery.trim().toLowerCase();
                list = list.filter(item =>
                    (item.ref && item.ref.toLowerCase().includes(q)) ||
                    (item.party_name && item.party_name.toLowerCase().includes(q)) ||
                    (item.status && item.status.toLowerCase().includes(q))
                );
            }
            return list.slice(0, 6);
        },

        activeTeamMembers() {
            if (this.companyUsers && this.companyUsers.length > 0) {
                return this.companyUsers.slice(0, 4).map(u => ({
                    id: u.id,
                    name: u.full_name || u.name || u.email || 'User',
                    role: u.role || 'Member',
                    initials: (u.full_name || u.name || u.email || 'U').slice(0, 2).toUpperCase(),
                    status: 'Active'
                }));
            }
            return [
                { id: 1, name: 'Admin', role: 'System Admin', initials: 'AD', status: 'Online' }
            ];
        },

        taskStatusStats() {
            const pending = (this.myPendingActivities || []).length;
            const completed = (this.activeActivities || []).filter(a => a.status === 'done').length;
            const total = pending + completed;
            return {
                total: total,
                completed: completed,
                inProgress: 0,
                pending: pending
            };
        },

        contractingDashboardStats() {
            const projects = this.projects || this.contractingProjects || [];
            const contracts = this.jobContracts || this.contractingContracts || [];
            const activeProjects = projects.filter(p => (p.status || '').toUpperCase() !== 'COMPLETED').length;
            const contractsSum = contracts.reduce((sum, c) => sum + (parseFloat(c.contract_value || c.value) || 0), 0);
            const projectsSum = projects.reduce((sum, p) => sum + (parseFloat(p.contract_value) || 0), 0);
            const totalValue = contractsSum > 0 ? contractsSum : projectsSum;
            const avgProgress = projects.length > 0 
                ? Math.round(projects.reduce((sum, p) => {
                    const raw = parseFloat(p.progress_percent !== undefined ? p.progress_percent : (p.progress || p.completion_percentage || 0)) || 0;
                    return sum + Math.min(100, Math.max(0, raw));
                }, 0) / projects.length)
                : 0;
            return {
                activeProjects: activeProjects || projects.length,
                totalValue: totalValue,
                avgProgress: avgProgress
            };
        },

        procurementDashboardStats() {
            const pos = this.purchase_orders || [];
            const activePos = pos.filter(p => !['DRAFT', 'CANCELLED'].includes((p.status || '').toUpperCase()));
            const draftCount = pos.filter(p => (p.status || '').toUpperCase() === 'DRAFT').length;
            const lateCount = activePos.filter(p => {
                if ((p.status || '').toUpperCase() === 'RECEIVED') return false;
                const eta = p.expected_delivery_date || p.expected_delivery;
                if (!eta) return false;
                return new Date(eta) < new Date();
            }).length;
            const receivedCount = activePos.filter(p => ['RECEIVED', 'PARTIAL_RECEIVED'].includes((p.status || '').toUpperCase())).length;
            const returnsCount = (this.purchaseReturns || []).length;
            const qualityScore = receivedCount > 0
                ? Math.max(0, Math.min(100, Math.round(((receivedCount - returnsCount) / receivedCount) * 100)))
                : (activePos.length > 0 ? Math.max(0, Math.round(((activePos.length - lateCount) / activePos.length) * 100)) : 100);
            
            const totalSpend = activePos.reduce((sum, p) => sum + (parseFloat(p.grand_total || p.total_amount) || 0), 0);
            const vendorSpendMap = {};
            activePos.forEach(p => {
                const vName = p.vendor_name || 'Vendor';
                vendorSpendMap[vName] = (vendorSpendMap[vName] || 0) + (parseFloat(p.grand_total || p.total_amount) || 0);
            });
            let topVendor = 'None';
            let topVendorSpend = 0;
            for (const [v, val] of Object.entries(vendorSpendMap)) {
                if (val > topVendorSpend) {
                    topVendorSpend = val;
                    topVendor = v;
                }
            }
            const topVendorPct = totalSpend > 0 ? Math.round((topVendorSpend / totalSpend) * 100) : 0;
            const otherVendorsPct = totalSpend > 0 ? Math.max(0, 100 - topVendorPct) : 0;

            return {
                draftCount,
                lateCount,
                qualityScore,
                totalSpend,
                topVendor,
                topVendorPct,
                otherVendorsPct
            };
        },

        filteredReceivablePOs() {
            let list = (this.pending_pos || []).filter(po => {
                // 🚀 لو الأمر محدد حالياً في عملية الاستلام نحافظ عليه دائماً بالقائمة
                if (this.forms?.stock_entry?.po_id && Number(po.id) === Number(this.forms.stock_entry.po_id)) {
                    return true;
                }
                const st = (po.status || '').toUpperCase();
                if (['CANCELLED'].includes(st)) return false;
                if (['RECEIVED'].includes(st) && (!po.lines || !po.lines.some(l => (parseFloat(l.quantity || 0) - parseFloat(l.received_qty || 0)) > 0))) {
                    return false;
                }
                if (po.lines && po.lines.length > 0) {
                    const hasRemaining = po.lines.some(l => {
                        const rem = parseFloat(l.remaining_quantity !== undefined ? l.remaining_quantity : ((l.quantity || 0) - (l.received_qty || 0)));
                        return rem > 0;
                    });
                    if (!hasRemaining) return false;
                }
                return true;
            });

            if (this.poSearchQuery && this.poSearchQuery.trim()) {
                const q = this.poSearchQuery.trim().toLowerCase();
                list = list.filter(po => 
                    ((po.po_number || '').toLowerCase().includes(q)) ||
                    ((po.vendor_name || '').toLowerCase().includes(q))
                );
            }
            return list;
        },

        filteredPurchaseOrdersForInvoice() {
            let list = this.purchase_orders && this.purchase_orders.length > 0 ? this.purchase_orders : (this.pending_pos || []);
            
            // 🎯 لما اختار مورد معين يجيب لي أوامر الشراء المرتبطة بيه فقط
            const selectedVendorId = this.forms.purchase_invoice.vendor;
            if (selectedVendorId) {
                list = list.filter(po => {
                    const vId = po.vendor && (typeof po.vendor === 'object' ? po.vendor.id : po.vendor);
                    return String(vId) === String(selectedVendorId);
                });
            }

            if (this.accountingPOSearchQuery && this.accountingPOSearchQuery.trim()) {
                const q = this.accountingPOSearchQuery.trim().toLowerCase();
                list = list.filter(po => 
                    ((po.po_number || '').toLowerCase().includes(q)) ||
                    ((po.vendor_name || '').toLowerCase().includes(q))
                );
            }
            return list;
        },

        // 🎨 Redivio Brand UI Computed Helpers
        isBrandSidebarOpen() {
            return !this.brandSidebarCollapsed || this.brandSidebarHovered;
        },

        userInitials() {
            const name = (this.user && this.user.name) || 'Admin';
            const parts = name.trim().split(/\s+/);
            if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
            return name.substring(0, 2).toUpperCase();
        },

        brandFormattedDate() {
            try {
                return new Date().toLocaleDateString(this.isArabic ? 'ar-EG' : 'en-GB', {
                    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
                });
            } catch(e) {
                return this.currentDate || '';
            }
        },

        isKnownView() {
            const known = [
                'dashboard', 'org_builder', 'procurement_module', 'vendors_list', 'vendor_ledger',
                'accounting_module', 'accounting_reports', 'sales_module', 'contracting_module',
                'restaurant_pos_module', 'ecommerce_module', 'global_config', 'users', 'inventory_module', 'opening_count'
            ];
            return known.includes(this.view);
        },

        brandBreadcrumbs() {
            const ar = this.isArabic;
            const home = { label: ar ? 'الرئيسية' : 'Home', view: 'dashboard', tab: null };
            if (this.view === 'dashboard') {
                return [home, { label: ar ? 'نظرة عامة' : 'Overview', view: 'dashboard', tab: null }];
            }
            if (this.view === 'inventory_module') {
                const tabs = {
                    levels: ar ? 'الأرصدة' : 'Stock Levels',
                    items: ar ? 'سجل الأصناف' : 'Item Master',
                    categories: ar ? 'المجموعات المخزنية' : 'Item Groups',
                    item_ledger: ar ? 'العمليات المخزنية' : 'Inventory Moves',
                    direct_move: ar ? 'الحركة المباشرة' : 'Direct Stock Move',
                    opening_count: ar ? 'جرد الرصيد الافتتاحي' : 'Opening Count',
                    reports: ar ? 'التقارير' : 'Reports',
                    moves: ar ? 'سجل الحركات' : 'Stock Moves'
                };
                return [
                    home,
                    { label: ar ? 'RIMS · المخزون' : 'RIMS · Inventory', view: 'inventory_module', tab: 'levels' },
                    { label: tabs[this.inventoryTab] || this.inventoryTab, view: 'inventory_module', tab: this.inventoryTab }
                ];
            }
            if (['procurement_module', 'vendors_list', 'vendor_ledger'].includes(this.view)) {
                const sub = this.view === 'vendors_list' ? (ar ? 'الموردين' : 'Vendors')
                    : (this.view === 'vendor_ledger' ? (ar ? 'كشف حساب مورد' : 'Vendor Ledger') : (ar ? 'أوامر الشراء' : 'Purchase Orders'));
                return [home, { label: ar ? 'RPMS · المشتريات' : 'RPMS · Procurement', view: 'procurement_module', tab: null }, { label: sub, view: this.view, tab: null }];
            }
            if (this.view === 'sales_module') {
                const sub = this.salesTab === 'orders' ? (ar ? 'أوامر البيع' : 'Sales Orders') : (ar ? 'نظرة عامة' : 'Overview');
                return [home, { label: ar ? 'RCMS · المبيعات' : 'RCMS · Sales & CRM', view: 'sales_module', tab: 'dashboard' }, { label: sub, view: 'sales_module', tab: this.salesTab }];
            }
            if (this.view === 'accounting_module') {
                const tabs = {
                    dashboard: ar ? 'نظرة عامة' : 'Overview',
                    invoices: ar ? 'فواتير المبيعات' : 'Sales Invoices',
                    purchase_invoices: ar ? 'فواتير المشتريات' : 'Purchase Bills',
                    payments: ar ? 'المدفوعات' : 'Payments',
                    customers: ar ? 'العملاء' : 'Customers',
                    chart_of_accounts: ar ? 'دليل الحسابات' : 'Chart of Accounts',
                    journal_entries: ar ? 'قيود اليومية' : 'Journal Entries',
                    general_ledger: ar ? 'الأستاذ العام' : 'General Ledger',
                    reports: ar ? 'التقارير المالية' : 'Financial Reports'
                };
                return [home, { label: ar ? 'RAMS · المالية' : 'RAMS · Finance', view: 'accounting_module', tab: 'dashboard' }, { label: tabs[this.accountingTab] || this.accountingTab, view: 'accounting_module', tab: this.accountingTab }];
            }
            if (this.view === 'contracting_module') {
                return [home, { label: ar ? 'المقاولات والمشاريع' : 'Contracting', view: 'contracting_module', tab: 'dashboard' }, { label: this.contractingTab || 'Overview', view: 'contracting_module', tab: this.contractingTab }];
            }
            if (this.view === 'restaurant_pos_module') {
                return [home, { label: 'POS', view: 'restaurant_pos_module', tab: 'cashier' }];
            }
            if (this.view === 'ecommerce_module') {
                const tabs = {
                    overview: ar ? 'نظرة عامة' : 'Overview',
                    channels: ar ? 'القنوات والربط' : 'Channels',
                    mappings: ar ? 'ربط المنتجات' : 'SKU Mapping',
                    orders: ar ? 'الطلبات الموحدة' : 'Unified Orders',
                    logs: ar ? 'سجل المزامنة' : 'Sync Logs'
                };
                return [
                    home,
                    { label: ar ? 'التجارة الإلكترونية' : 'E-Commerce', view: 'ecommerce_module', tab: 'overview' },
                    { label: tabs[this.ecommerceTab] || this.ecommerceTab, view: 'ecommerce_module', tab: this.ecommerceTab }
                ];
            }
            if (['global_config', 'users', 'org_builder'].includes(this.view)) {
                const sub = this.view === 'users' ? (ar ? 'المستخدمين' : 'Users') : (this.view === 'org_builder' ? (ar ? 'الهيكل التنظيمي' : 'Org Structure') : (ar ? 'الإعدادات العامة' : 'General Settings'));
                return [home, { label: ar ? 'الإعدادات' : 'Settings', view: 'global_config', tab: null }, { label: sub, view: this.view, tab: null }];
            }
            return [home];
        },

        brandOverviewStats() {
            const invoices = this.salesInvoices || [];
            const paidInvoices = invoices.filter(i => ['PAID', 'paid'].includes(i.status));
            const collectedThisMonth = paidInvoices.reduce((s, i) => s + parseFloat(i.total_amount || i.grand_total || 0), 0);
            const receivables = invoices
                .filter(i => !['PAID', 'paid', 'CANCELLED', 'cancelled'].includes(i.status))
                .reduce((s, i) => s + parseFloat(i.balance_due !== undefined ? i.balance_due : (i.total_amount || i.grand_total || 0)), 0);

            const sos = (this.salesOrders || []).filter(so => !['DRAFT', 'draft', 'DELIVERED', 'delivered', 'CANCELLED', 'cancelled', 'COMPLETED', 'completed'].includes(so.status));
            const openSOsValue = sos.reduce((s, so) => s + parseFloat(so.grand_total || so.total_amount || 0), 0);

            const pos = (this.purchase_orders || []).filter(po => !['DRAFT', 'draft', 'RECEIVED', 'received', 'CANCELLED', 'cancelled', 'CLOSED', 'closed'].includes(po.status));
            const openPOsValue = pos.reduce((s, po) => s + parseFloat(po.grand_total || po.total_amount || 0), 0);

            const mats = this.materials_list || [];
            const lowStock = mats.filter(m => {
                const reorder = parseFloat(m.reorder_level || 0);
                const onHand = parseFloat(m.on_hand !== undefined ? m.on_hand : (m.total_stock || 0));
                return reorder > 0 && onHand <= reorder;
            });

            const projects = (this.projects && this.projects.length ? this.projects : (this.contractingProjects || []));
            const avgProgress = projects.length > 0
                ? Math.round(projects.reduce((s, p) => {
                    const raw = parseFloat(p.progress_percent !== undefined ? p.progress_percent : (p.progress_percentage || p.completion_percentage || 0)) || 0;
                    return s + Math.min(100, Math.max(0, raw));
                }, 0) / projects.length)
                : 0;

            return {
                collectedThisMonth,
                paidInvoicesCount: paidInvoices.length,
                receivables,
                openSOsCount: sos.length,
                openSOsValue,
                openPOsCount: pos.length,
                openPOsValue,
                belowReorderCount: lowStock.length,
                firstLowStockItem: lowStock[0] || null,
                avgContractingProgress: avgProgress
            };
        },

        brandNeedsAttention() {
            const items = [];
            const ar = this.isArabic;

            // 1. Open POs waiting to be received
            const openPOs = (this.purchase_orders || []).filter(po => !['RECEIVED', 'received', 'CANCELLED', 'cancelled', 'DRAFT', 'draft'].includes(po.status)).slice(0, 2);
            for (const po of openPOs) {
                items.push({
                    type: 'receive_po',
                    id: po.id,
                    icon: 'fas fa-box-open',
                    tone: 'blue',
                    title: ar ? `أمر الشراء ${po.po_number} بانتظار الاستلام` : `${po.po_number} is waiting to be received`,
                    subtitle: `${po.vendor_name || ''} · ${po.date || ''}`,
                    actionLabel: ar ? 'استلام' : 'Receive'
                });
            }

            // 2. Open SOs waiting for delivery
            const openSOs = (this.salesOrders || []).filter(so => !['DELIVERED', 'delivered', 'CANCELLED', 'cancelled', 'DRAFT', 'draft'].includes(so.status)).slice(0, 2);
            for (const so of openSOs) {
                items.push({
                    type: 'deliver_so',
                    id: so.id,
                    icon: 'fas fa-truck',
                    tone: 'blue',
                    title: ar ? `أمر البيع ${so.so_number} بانتظار التسليم` : `${so.so_number} is waiting for delivery`,
                    subtitle: `${so.customer_name || ''} · ${this.formatCurrency(so.grand_total || so.total_amount || 0)}`,
                    actionLabel: ar ? 'تسليم' : 'Deliver'
                });
            }

            // 3. Low stock items below reorder point
            const lowStock = (this.materials_list || []).filter(m => {
                const reorder = parseFloat(m.reorder_level || 0);
                const onHand = parseFloat(m.on_hand !== undefined ? m.on_hand : (m.total_stock || 0));
                return reorder > 0 && onHand <= reorder;
            }).slice(0, 2);
            for (const m of lowStock) {
                items.push({
                    type: 'create_po',
                    material: m,
                    icon: 'fas fa-exclamation-triangle',
                    tone: 'amber',
                    title: ar ? `${m.name} أقل من حد إعادة الطلب` : `${m.name} is below its reorder point`,
                    subtitle: `${m.on_hand || 0} ${m.base_uom || 'PCS'} ${ar ? 'متوفر بالمخزن' : 'on hand'}`,
                    actionLabel: ar ? 'إنشاء PO' : 'Create PO'
                });
            }

            return items.slice(0, 5);
        },

        brandRecentDocuments() {
            const docs = [];
            const ar = this.isArabic;

            for (const p of (this.customerPayments || []).slice(0, 3)) {
                docs.push({
                    docType: 'payment',
                    raw: p,
                    number: p.receipt_number || p.payment_number || `PAY-${p.id}`,
                    typeLabel: ar ? 'سند قبض' : 'Payment received',
                    party: p.customer_name || p.party_name || '—',
                    date: p.payment_date || p.date || '',
                    amount: parseFloat(p.amount || 0),
                    status: p.status || 'Posted',
                    statusClass: 'bg-gray-500/15 text-gray-600 dark:text-gray-300'
                });
            }
            for (const inv of (this.salesInvoices || []).slice(0, 3)) {
                const isPaid = ['PAID', 'paid'].includes(inv.status);
                docs.push({
                    docType: 'invoice',
                    raw: inv,
                    number: inv.invoice_number || `INV-${inv.id}`,
                    typeLabel: ar ? 'فاتورة مبيعات' : 'Sales invoice',
                    party: inv.customer_name || '—',
                    date: inv.date || inv.invoice_date || '',
                    amount: parseFloat(inv.total_amount || inv.grand_total || 0),
                    status: inv.status || 'Draft',
                    statusClass: isPaid ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' : 'bg-blue-500/15 text-[#3360BC] dark:text-blue-400'
                });
            }
            for (const so of (this.salesOrders || []).slice(0, 3)) {
                docs.push({
                    docType: 'so',
                    raw: so,
                    number: so.so_number || `SO-${so.id}`,
                    typeLabel: ar ? 'أمر بيع' : 'Sales order',
                    party: so.customer_name || '—',
                    date: so.date || so.order_date || '',
                    amount: parseFloat(so.grand_total || so.total_amount || 0),
                    status: so.status || 'Confirmed',
                    statusClass: 'bg-blue-500/15 text-[#3360BC] dark:text-blue-400'
                });
            }
            for (const po of (this.purchase_orders || []).slice(0, 3)) {
                docs.push({
                    docType: 'po',
                    raw: po,
                    number: po.po_number || `PO-${po.id}`,
                    typeLabel: ar ? 'أمر شراء' : 'Purchase order',
                    party: po.vendor_name || '—',
                    date: po.date || '',
                    amount: parseFloat(po.grand_total || po.total_amount || 0),
                    status: po.status || 'Confirmed',
                    statusClass: 'bg-blue-500/15 text-[#3360BC] dark:text-blue-400'
                });
            }

            return docs.sort((a, b) => String(b.date || '').localeCompare(String(a.date || ''))).slice(0, 6);
        },

        globalSearchResults() {
            const q = (this.globalSearchQuery || '').trim().toLowerCase();
            if (!q) return [];
            const results = [];
            const ar = this.isArabic;

            // Pages
            const pages = [
                { title: ar ? 'نظرة عامة (الرئيسية)' : 'Overview / Home', subtitle: 'Dashboard', view: 'dashboard', tab: null, icon: 'fas fa-home', badge: ar ? 'صفحة' : 'Page' },
                { title: ar ? 'RIMS · سجل الأصناف' : 'RIMS · Item Master', subtitle: 'Inventory', view: 'inventory_module', tab: 'items', icon: 'fas fa-barcode', badge: ar ? 'صفحة' : 'Page' },
                { title: ar ? 'RIMS · الأرصدة المخزنية' : 'RIMS · Stock Levels', subtitle: 'Inventory', view: 'inventory_module', tab: 'levels', icon: 'fas fa-boxes-stacked', badge: ar ? 'صفحة' : 'Page' },
                { title: ar ? 'RIMS · العمليات المخزنية' : 'RIMS · Inventory Moves', subtitle: 'Inventory', view: 'inventory_module', tab: 'item_ledger', icon: 'fas fa-exchange-alt', badge: ar ? 'صفحة' : 'Page' },
                { title: ar ? 'RPMS · أوامر الشراء' : 'RPMS · Purchase Orders', subtitle: 'Procurement', view: 'procurement_module', tab: null, icon: 'fas fa-truck', badge: ar ? 'صفحة' : 'Page' },
                { title: ar ? 'RPMS · الموردين' : 'RPMS · Vendors', subtitle: 'Procurement', view: 'vendors_list', tab: null, icon: 'fas fa-building', badge: ar ? 'صفحة' : 'Page' },
                { title: ar ? 'RCMS · أوامر البيع' : 'RCMS · Sales Orders', subtitle: 'Sales & CRM', view: 'sales_module', tab: 'orders', icon: 'fas fa-shopping-bag', badge: ar ? 'صفحة' : 'Page' },
                { title: ar ? 'RAMS · فواتير المبيعات' : 'RAMS · Sales Invoices', subtitle: 'Finance', view: 'accounting_module', tab: 'invoices', icon: 'fas fa-file-invoice-dollar', badge: ar ? 'صفحة' : 'Page' },
                { title: ar ? 'الإعدادات العامة' : 'Settings', subtitle: 'System', view: 'global_config', tab: null, icon: 'fas fa-cog', badge: ar ? 'صفحة' : 'Page' }
            ];
            for (const p of pages) {
                if (p.title.toLowerCase().includes(q) || p.subtitle.toLowerCase().includes(q)) {
                    results.push({ type: 'page', ...p });
                }
            }

            // Materials / Items
            for (const m of (this.materials_list || [])) {
                if ((m.name || '').toLowerCase().includes(q) || (m.sku || '').toLowerCase().includes(q)) {
                    results.push({
                        type: 'material', raw: m,
                        title: m.name, subtitle: `SKU: ${m.sku || '—'} · ${m.on_hand || 0} ${m.base_uom || ''}`,
                        icon: 'fas fa-box', badge: ar ? 'صنف' : 'Item'
                    });
                    if (results.length >= 12) break;
                }
            }

            // Purchase Orders
            for (const po of (this.purchase_orders || [])) {
                if ((po.po_number || '').toLowerCase().includes(q) || (po.vendor_name || '').toLowerCase().includes(q)) {
                    results.push({
                        type: 'po', raw: po,
                        title: po.po_number, subtitle: `${po.vendor_name || ''} · ${po.status || ''}`,
                        icon: 'fas fa-file-alt', badge: 'PO'
                    });
                    if (results.length >= 15) break;
                }
            }

            // Sales Orders
            for (const so of (this.salesOrders || [])) {
                if ((so.so_number || '').toLowerCase().includes(q) || (so.customer_name || '').toLowerCase().includes(q)) {
                    results.push({
                        type: 'so', raw: so,
                        title: so.so_number, subtitle: `${so.customer_name || ''} · ${so.status || ''}`,
                        icon: 'fas fa-shopping-cart', badge: 'SO'
                    });
                    if (results.length >= 18) break;
                }
            }

            // Customers & Vendors
            for (const c of (this.customers || [])) {
                if ((c.name || '').toLowerCase().includes(q)) {
                    results.push({
                        type: 'customer', raw: c,
                        title: c.name, subtitle: c.email || c.phone || 'Customer',
                        icon: 'fas fa-user', badge: ar ? 'عميل' : 'Customer'
                    });
                    if (results.length >= 20) break;
                }
            }
            return results.slice(0, 12);
        },

        currentReportRows() {
            if (this.activeReportTab === 'trial_balance') {
                return (this.accountingReports.trialBalance && this.accountingReports.trialBalance.rows) || [];
            } else if (this.activeReportTab === 'profit_and_loss') {
                return (this.accountingReports.profitAndLoss && this.accountingReports.profitAndLoss.rows) || [];
            } else if (this.activeReportTab === 'balance_sheet') {
                return (this.accountingReports.balanceSheet && this.accountingReports.balanceSheet.rows) || [];
            }
            return [];
        },

        hierarchicalReportAccounts() {
            const rawList = this.currentReportRows;
            if (!rawList || rawList.length === 0) return [];

            const nodeMap = new Map();
            const childrenMap = new Map();
            const rootNodes = [];

            rawList.forEach(a => {
                nodeMap.set(a.account_id, a);
                childrenMap.set(a.account_id, []);
            });

            rawList.forEach(a => {
                if (a.parent_id && nodeMap.has(a.parent_id)) {
                    childrenMap.get(a.parent_id).push(a);
                } else {
                    rootNodes.push(a);
                }
            });

            const sortFn = (x, y) => (x.account_number || '').localeCompare(y.account_number || '', undefined, { numeric: true });
            rootNodes.sort(sortFn);
            childrenMap.forEach(arr => arr.sort(sortFn));

            const q = (this.reportSearch || '').trim().toLowerCase();
            const rootFilter = this.reportRootFilter;

            const matchesQuery = (acc) => {
                if (!q) return true;
                return (acc.account_number && acc.account_number.toLowerCase().includes(q)) ||
                       (acc.account_name && acc.account_name.toLowerCase().includes(q));
            };

            const hasMatchingDescendant = (accId) => {
                const children = childrenMap.get(accId) || [];
                for (const child of children) {
                    if (matchesQuery(child) || hasMatchingDescendant(child.account_id)) return true;
                }
                return false;
            };

            const isNonZero = (acc) => {
                const d = Math.abs(parseFloat(acc.debit) || 0);
                const c = Math.abs(parseFloat(acc.credit) || 0);
                const n = Math.abs(parseFloat(acc.net) || 0);
                return d > 0.001 || c > 0.001 || n > 0.001;
            };

            const hasNonZeroDescendant = (accId) => {
                const children = childrenMap.get(accId) || [];
                for (const child of children) {
                    if (isNonZero(child) || hasNonZeroDescendant(child.account_id)) return true;
                }
                return false;
            };

            const result = [];
            const traverse = (node, level, ancestors) => {
                if (rootFilter && rootFilter !== 'ALL' && node.root_type !== rootFilter) {
                    return;
                }

                if (this.reportHideZero) {
                    if (!isNonZero(node) && !hasNonZeroDescendant(node.account_id)) {
                        return;
                    }
                }

                const children = childrenMap.get(node.account_id) || [];
                const hasChildren = children.length > 0;
                const isMatch = matchesQuery(node);
                const hasMatchBelow = q ? hasMatchingDescendant(node.account_id) : false;

                const isExpanded = q
                    ? (hasMatchBelow || !!this.expandedReportNodes[node.account_id])
                    : (this.expandedReportNodes[node.account_id] !== undefined ? !!this.expandedReportNodes[node.account_id] : (level < 2));

                let isVisible = true;
                if (q) {
                    isVisible = isMatch || hasMatchBelow;
                } else {
                    for (const ancId of ancestors) {
                        const ancExpanded = (this.expandedReportNodes[ancId] !== undefined)
                            ? !!this.expandedReportNodes[ancId]
                            : true;
                        if (!ancExpanded) {
                            isVisible = false;
                            break;
                        }
                    }
                }

                result.push({
                    ...node,
                    id: node.account_id,
                    level,
                    hasChildren,
                    isExpanded,
                    isVisible,
                    childrenCount: children.length
                });

                for (const child of children) {
                    traverse(child, level + 1, [...ancestors, node.account_id]);
                }
            };

            for (const root of rootNodes) {
                traverse(root, 0, []);
            }

            return result;
        },

        visibleHierarchicalReportAccounts() {
            return this.hierarchicalReportAccounts.filter(a => a.isVisible);
        },

        financeQueueItems() {
            const queue = [];

            // 1. سندات الدفع والقبض المعلقة (Draft Payment Entries)
            (this.paymentEntries || []).forEach(p => {
                if (p.status === 'DRAFT') {
                    queue.push({
                        id: p.id,
                        type: 'payment',
                        docType: p.payment_type === 'RECEIVE' ? (this.isArabic ? 'سند قبض معلق' : 'Draft Receipt') : (this.isArabic ? 'سند صرف معلق' : 'Draft Payment'),
                        docNumber: p.entry_number,
                        partner: p.party_name || (p.payment_type === 'RECEIVE' ? (this.isArabic ? 'عميل' : 'Customer') : (this.isArabic ? 'مورد' : 'Vendor')),
                        amount: p.paid_amount,
                        isNegative: p.payment_type !== 'RECEIVE',
                        actionLabel: this.isArabic ? 'اعتماد وترحيل' : 'Post & Validate',
                        iconClass: p.payment_type === 'RECEIVE' ? 'fas fa-arrow-down-left text-emerald-500' : 'fas fa-money-check-dollar text-rose-500',
                        action: () => this.submitPaymentEntry(p.id)
                    });
                }
            });

            // 2. سندات القيود اليومية المعلقة (Draft Journal Entries)
            (this.journalEntries || []).forEach(j => {
                if (j.status === 'DRAFT') {
                    queue.push({
                        id: j.id,
                        type: 'journal',
                        docType: this.isArabic ? 'قيد تسوية معلق' : 'Draft Journal',
                        docNumber: j.entry_number,
                        partner: j.user_remark || (this.isArabic ? 'قيد محاسبي مزدوج' : 'General Journal'),
                        amount: j.total_debit,
                        isNegative: false,
                        actionLabel: this.isArabic ? 'ترحيل القيد' : 'Post Journal',
                        iconClass: 'fas fa-book text-blue-500',
                        action: () => this.submitJournalEntry(j.id)
                    });
                }
            });

            // 3. فواتير المبيعات غير المرحلة (Pending Sales Invoices)
            (this.salesInvoices || []).forEach(inv => {
                const isPosted = inv.extra_data && inv.extra_data.is_posted;
                if (!isPosted) {
                    queue.push({
                        id: inv.id,
                        type: 'sales_invoice',
                        docType: this.isArabic ? 'مسودة فاتورة مبيعات' : 'Draft Sales Invoice',
                        docNumber: inv.invoice_number,
                        partner: inv.customer_name || (this.isArabic ? 'عميل' : 'Customer'),
                        amount: inv.total_amount,
                        isNegative: false,
                        actionLabel: this.isArabic ? 'ترحيل واعتماد' : 'Post & Validate',
                        iconClass: 'fas fa-file-invoice text-amber-500',
                        action: () => this.postSalesInvoice(inv.id)
                    });
                }
            });

            // 4. فواتير الشراء غير المرحلة (Pending Purchase Invoices)
            (this.purchaseInvoices || []).forEach(pi => {
                const isPosted = pi.docstatus === 1 || (pi.extra_data && pi.extra_data.is_posted);
                if (!isPosted) {
                    queue.push({
                        id: pi.id,
                        type: 'purchase_invoice',
                        docType: this.isArabic ? 'فاتورة مشتريات معلقة' : 'Pending Bill',
                        docNumber: pi.invoice_number,
                        partner: pi.vendor_name || (this.isArabic ? 'مورد' : 'Vendor'),
                        amount: pi.grand_total,
                        isNegative: true,
                        actionLabel: this.isArabic ? 'ترحيل واعتماد' : 'Post & Validate',
                        iconClass: 'fas fa-file-invoice text-purple-500',
                        action: () => this.postPurchaseInvoice(pi.id)
                    });
                }
            });

            return queue;
        },

        filteredVendors() {
            let list = this.vendors || [];
            if (this.vendorTypeFilter && this.vendorTypeFilter !== 'ALL') {
                if (this.vendorTypeFilter === 'PAYABLE_ONLY') {
                    list = list.filter(v => parseFloat(v.balance || 0) > 0);
                } else if (this.vendorTypeFilter === 'COMPANY') {
                    list = list.filter(v => v.vendor_type === 'COMPANY' || !v.vendor_type);
                } else if (this.vendorTypeFilter === 'INDIVIDUAL') {
                    list = list.filter(v => v.vendor_type === 'INDIVIDUAL');
                } else if (this.vendorTypeFilter === 'LOCAL') {
                    list = list.filter(v => (v.vendor_group || '').toLowerCase().includes('local') || (v.country || '').includes('Saudi') || (v.country || '').includes('السعود'));
                }
            }
            if (this.vendorSearch) {
                const q = this.vendorSearch.trim().toLowerCase();
                list = list.filter(v =>
                    (v.name && v.name.toLowerCase().includes(q)) ||
                    (v.code && v.code.toLowerCase().includes(q)) ||
                    (v.tax_id && v.tax_id.toLowerCase().includes(q)) ||
                    (v.phone && v.phone.toLowerCase().includes(q)) ||
                    (v.email && v.email.toLowerCase().includes(q)) ||
                    (v.city && v.city.toLowerCase().includes(q)) ||
                    (v.contact_name && v.contact_name.toLowerCase().includes(q))
                );
            }
            return list;
        },

        vendorStats() {
            const list = this.vendors || [];
            let totalPayable = 0;
            let vendorsWithDebt = 0;
            let companiesCount = 0;
            let individualsCount = 0;

            list.forEach(v => {
                const bal = parseFloat(v.balance || 0);
                if (bal > 0) {
                    totalPayable += bal;
                    vendorsWithDebt++;
                }
                if (v.vendor_type === 'INDIVIDUAL') {
                    individualsCount++;
                } else {
                    companiesCount++;
                }
            });

            return {
                totalCount: list.length,
                totalPayable: totalPayable,
                vendorsWithDebt: vendorsWithDebt,
                companiesCount: companiesCount,
                individualsCount: individualsCount
            };
        },

        // --- 📦 المجموعات المخزنية (Item Groups & Categories) ---
        filteredCategories() {
            let list = this.categories || [];
            if (this.categoryFilter && this.categoryFilter !== 'ALL') {
                if (this.categoryFilter === 'ROOT') {
                    list = list.filter(c => !c.parent);
                } else if (this.categoryFilter === 'SUB') {
                    list = list.filter(c => !!c.parent);
                } else if (this.categoryFilter === 'fixed') {
                    list = list.filter(c => c.default_putaway_strategy === 'fixed');
                } else if (this.categoryFilter === 'fifo') {
                    list = list.filter(c => c.default_putaway_strategy === 'fifo');
                }
            }
            if (this.categorySearch) {
                const q = this.categorySearch.trim().toLowerCase();
                list = list.filter(c =>
                    (c.name && c.name.toLowerCase().includes(q)) ||
                    (c.code && c.code.toLowerCase().includes(q)) ||
                    (c.parent_name && c.parent_name.toLowerCase().includes(q))
                );
            }
            return list;
        },

        categoryStats() {
            const list = this.categories || [];
            let rootCount = 0;
            let subCount = 0;
            let totalItems = 0;
            list.forEach(c => {
                if (c.parent) subCount++;
                else rootCount++;
                totalItems += (c.items_count || 0);
            });
            return {
                totalCount: list.length,
                rootCount: rootCount,
                subCount: subCount,
                totalCategorizedItems: totalItems
            };
        },

        itemStats() {
            const list = (this.materials_list || []).filter(item => !item.parent_template);
            let activeCount = 0;
            let lowStockCount = 0;
            let totalValuation = 0;

            list.forEach(m => {
                if (m.is_active !== false) activeCount++;
                const onHand = parseFloat(m.on_hand || 0);
                const reorder = parseFloat(m.reorder_level || 0);
                const cost = parseFloat(m.standard_price || 0);
                
                if (reorder > 0 && onHand <= reorder) {
                    lowStockCount++;
                }
                totalValuation += (onHand * cost);
            });

            return {
                totalCount: list.length,
                activeCount: activeCount,
                lowStockCount: lowStockCount,
                totalValuation: totalValuation,
                categoriesCount: (this.categories || []).length
            };
        },

        flatOrgList() {
            let list = [];
            if (!this.opcos || this.opcos.length === 0) return [];
            
            this.opcos.forEach(opco => {
                const opcoPlants = (this.plants || []).filter(p => Number(p.opco) === Number(opco.id));
                if (opcoPlants.length === 0) {
                    list.push({
                        opco: opco,
                        plant: null,
                        location: null,
                        bin: null,
                        id: `opco-${opco.id}`
                    });
                    return;
                }
                opcoPlants.forEach(plant => {
                    const plantLocs = (this.locations || []).filter(l => Number(l.plant) === Number(plant.id));
                    const plantBins = (this.bins || []).filter(b => Number(b.plant) === Number(plant.id));
                    
                    if (plantLocs.length === 0 && plantBins.length === 0) {
                        list.push({
                            opco: opco,
                            plant: plant,
                            location: null,
                            bin: null,
                            id: `plant-${plant.id}`
                        });
                        return;
                    }
                    
                    plantLocs.forEach(loc => {
                        list.push({
                            opco: opco,
                            plant: plant,
                            location: loc,
                            bin: null,
                            id: `loc-${loc.id}`
                        });
                    });
                    
                    plantBins.forEach(bin => {
                        list.push({
                            opco: opco,
                            plant: plant,
                            location: null,
                            bin: bin,
                            id: `bin-${bin.id}`
                        });
                    });
                });
            });
            return list;
        },

        filteredFlatOrgList() {
            const list = this.flatOrgList || [];
            if (!this.orgSearchQuery) return list;
            const query = this.orgSearchQuery.toLowerCase().trim();
            return list.filter(item => {
                const opcoMatch = item.opco && (
                    (item.opco.name && item.opco.name.toLowerCase().includes(query)) ||
                    (item.opco.code && item.opco.code.toLowerCase().includes(query))
                );
                const plantMatch = item.plant && (
                    (item.plant.name && item.plant.name.toLowerCase().includes(query)) ||
                    (item.plant.code && item.plant.code.toLowerCase().includes(query))
                );
                const locMatch = item.location && (
                    (item.location.name && item.location.name.toLowerCase().includes(query)) ||
                    (item.location.code && item.location.code.toLowerCase().includes(query))
                );
                const binMatch = item.bin && (
                    (item.bin.code && item.bin.code.toLowerCase().includes(query))
                );
                return opcoMatch || plantMatch || locMatch || binMatch;
            });
        },

        visiblePlants() {
            const opcoIds = new Set((this.opcos || []).map(o => Number(o.id)));
            return (this.plants || []).filter(p => opcoIds.has(Number(p.opco)));
        },

        visibleLocations() {
            const plantIds = new Set(this.visiblePlants.map(p => Number(p.id)));
            return (this.locations || []).filter(l => plantIds.has(Number(l.plant)));
        },

        visibleBins() {
            const plantIds = new Set(this.visiblePlants.map(p => Number(p.id)));
            return (this.bins || []).filter(b => plantIds.has(Number(b.plant)));
        },

        filteredOrgTree() {
            const query = (this.orgSearchQuery || '').toLowerCase().trim();
            
            const tree = (this.opcos || []).map(opco => {
                const opcoPlants = (this.plants || []).filter(p => Number(p.opco) === Number(opco.id));
                
                const plantsData = opcoPlants.map(plant => {
                    const plantLocs = (this.locations || []).filter(l => Number(l.plant) === Number(plant.id));
                    const plantBins = (this.bins || []).filter(b => Number(b.plant) === Number(plant.id));
                    
                    return {
                        ...plant,
                        locations: plantLocs,
                        bins: plantBins,
                        visible: true
                    };
                });
                
                return {
                    ...opco,
                    plants: plantsData,
                    visible: true
                };
            });
            
            if (!query) {
                return tree;
            }
            
            return tree.map(opco => {
                const opcoMatches = (opco.name && opco.name.toLowerCase().includes(query)) ||
                                    (opco.code && opco.code.toLowerCase().includes(query));
                
                const filteredPlants = opco.plants.map(plant => {
                    const plantMatches = (plant.name && plant.name.toLowerCase().includes(query)) ||
                                         (plant.code && plant.code.toLowerCase().includes(query));
                    
                    const matchingLocs = (plantMatches || opcoMatches) 
                        ? plant.locations 
                        : plant.locations.filter(l => 
                            (l.name && l.name.toLowerCase().includes(query)) ||
                            (l.code && l.code.toLowerCase().includes(query))
                        );
                    
                    const matchingBins = (plantMatches || opcoMatches)
                        ? plant.bins
                        : plant.bins.filter(b => 
                            (b.code && b.code.toLowerCase().includes(query))
                        );
                    
                    const hasMatchingChild = matchingLocs.length > 0 || matchingBins.length > 0;
                    
                    return {
                        ...plant,
                        locations: matchingLocs,
                        bins: matchingBins,
                        visible: plantMatches || hasMatchingChild
                    };
                }).filter(p => p.visible);
                
                return {
                    ...opco,
                    plants: filteredPlants,
                    visible: opcoMatches || filteredPlants.length > 0
                };
            }).filter(o => o.visible);
        },

        availableRoles() {
            const roles = [
                { value: 'admin', label: this.isArabic ? 'Admin (كل الصلاحيات)' : 'Admin' },
                { value: 'manager', label: this.isArabic ? 'Manager (الإدارة والتقارير)' : 'Manager' },
                { value: 'buyer', label: this.isArabic ? 'Buyer (مشتريات وأوامر الشراء)' : 'Buyer' },
                { value: 'vma', label: this.isArabic ? 'VMA (مسؤول ماستر الموردين)' : 'Vendor Master Admin (VMA)' },
                { value: 'mma', label: this.isArabic ? 'MMA (مسؤول ماستر المواد)' : 'Material Master Admin (MMA)' }
            ];

            const isWmsActive = this.isModulePurchased('inventory_module');
            const isPosActive = this.isModulePurchased('restaurant_pos_module');

            if (isWmsActive) {
                roles.push({ value: 'warehouse', label: this.isArabic ? 'Warehouse (المخازن والتكاليف)' : 'Warehouse' });
            }
            if (isPosActive) {
                roles.push({ value: 'cashier', label: this.isArabic ? 'Cashier (الكاشير)' : 'Cashier' });
                roles.push({ value: 'kitchen', label: this.isArabic ? 'Kitchen (المطبخ)' : 'Kitchen' });
            }

            return roles;
        },

        canManageVendors() {
            if (!this.user) return true;
            if (this.user.is_superuser) return true;
            const role = (this.user.role || '').toLowerCase();
            return ['admin', 'manager', 'vma'].includes(role) || !role;
        },

        canManageMaterials() {
            if (!this.user) return true;
            if (this.user.is_superuser) return true;
            const role = (this.user.role || '').toLowerCase();
            return ['admin', 'manager', 'mma'].includes(role) || !role;
        },

        canCreatePO() {
            if (!this.user) return true;
            if (this.user.is_superuser) return true;
            const role = (this.user.role || '').toLowerCase();
            return ['admin', 'manager', 'buyer'].includes(role) || !role;
        },

        hierarchicalCategories() {
            const rawList = this.categories || [];
            if (!rawList.length) return [];

            const nodeMap = new Map();
            const childrenMap = new Map();
            const rootNodes = [];

            rawList.forEach(c => {
                nodeMap.set(c.id, c);
                childrenMap.set(c.id, []);
            });

            rawList.forEach(c => {
                const parentId = (c.parent && typeof c.parent === 'object') ? c.parent.id : c.parent;
                if (parentId && nodeMap.has(parentId)) {
                    childrenMap.get(parentId).push(c);
                } else {
                    rootNodes.push(c);
                }
            });

            const sortFn = (x, y) => (x.name || '').localeCompare(y.name || '');
            rootNodes.sort(sortFn);
            childrenMap.forEach(arr => arr.sort(sortFn));

            const q = (this.categorySearch || '').trim().toLowerCase();
            const catFilter = this.categoryFilter;

            const matchesQuery = (cat) => {
                if (!q) return true;
                return (cat.name && cat.name.toLowerCase().includes(q)) ||
                       (cat.code && cat.code.toLowerCase().includes(q));
            };

            const hasMatchingDescendant = (catId) => {
                const children = childrenMap.get(catId) || [];
                for (const child of children) {
                    if (matchesQuery(child) || hasMatchingDescendant(child.id)) return true;
                }
                return false;
            };

            const result = [];
            const traverse = (node, level, ancestors) => {
                if (catFilter === 'ROOT' && level > 0) return;
                if (catFilter === 'SUB' && level === 0 && !nodeMap.get(node.parent)) return;
                if (catFilter === 'fixed' && node.default_putaway_strategy !== 'fixed') return;
                if (catFilter === 'fifo' && node.default_putaway_strategy !== 'fifo') return;

                const children = childrenMap.get(node.id) || [];
                const hasChildren = children.length > 0;
                const isMatch = matchesQuery(node);
                const hasMatchBelow = q ? hasMatchingDescendant(node.id) : false;

                const isExpanded = q 
                    ? (hasMatchBelow || !!this.expandedCategoryNodes[node.id]) 
                    : (this.expandedCategoryNodes[node.id] !== undefined ? !!this.expandedCategoryNodes[node.id] : true);

                let isVisible = true;
                if (q) {
                    isVisible = isMatch || hasMatchBelow;
                } else {
                    for (const ancId of ancestors) {
                        const ancExpanded = (this.expandedCategoryNodes[ancId] !== undefined) 
                            ? !!this.expandedCategoryNodes[ancId] 
                            : true;
                        if (!ancExpanded) {
                            isVisible = false;
                            break;
                        }
                    }
                }

                result.push({
                    ...node,
                    level,
                    hasChildren,
                    isExpanded,
                    isVisible,
                    childrenCount: children.length
                });

                for (const child of children) {
                    traverse(child, level + 1, [...ancestors, node.id]);
                }
            };

            for (const root of rootNodes) {
                traverse(root, 0, []);
            }

            return result;
        },

        visibleHierarchicalCategories() {
            return this.hierarchicalCategories.filter(c => c.isVisible);
        },
        activeFloorTables() {
            return (this.posTables || []).filter(t => t.floor === this.activeFloorId);
        },
        activeDineInTables() {
            return (this.posTables || []).filter(t => t.status === 'occupied' && t.active_order_detail);
        },
        posCategories() {
            // سنستخدم المجموعات البيعية بدلاً من الفئات العامة في الـ POS
            return this.sale_groups || [];
        },
        filteredPosItems() {
            // 🚀 فلترة الأصناف الرئيسية فقط التي تحمل علامة POS Item واستبعاد المتغيرات الفرعية
            let items = (this.materials_list || []).filter(i => i.is_pos_item && !i.parent_template);
            
            // فلترة الأصناف بناءً على نقطة البيع النشطة المحددة (إذا تم تقييد الصنف)
            if (this.selectedTerminalId) {
                const terminalId = parseInt(this.selectedTerminalId);
                items = items.filter(i => {
                    if (!i.allowed_terminals || i.allowed_terminals.length === 0) {
                        return true; // متاح للجميع افتراضياً
                    }
                    return i.allowed_terminals.includes(terminalId);
                });
            }
            
            if (this.posCategory !== 'all') {
                // الفلترة هنا تتم بناءً على ID المجموعة البيعية
                items = items.filter(i => i.sale_group === this.posCategory);
            }
            if (this.posSearch) {
                const q = this.posSearch.toLowerCase();
                items = items.filter(i => (i.name && i.name.toLowerCase().includes(q)) || (i.sku && i.sku.toLowerCase().includes(q)));
            }
            return items;
        },
        cartSubtotal() {
            // السعر المُدخل غير شامل الضرائب دائماً
            return Math.round(this.posCart.reduce((sum, item) => sum + (item.price * item.qty), 0) * 100) / 100;
        },
        cartVAT() {
            // حساب ضريبة القيمة المضافة حسب نسبة الضريبة الفعلية لكل صنف (P1)
            return Math.round(this.posCart.reduce((sum, item) => {
                const rate = (item.tax_rate !== undefined && item.tax_rate !== null && item.tax_rate !== '') ? parseFloat(item.tax_rate) : 14;
                return sum + ((parseFloat(item.price || 0) * parseFloat(item.qty || 0)) * (rate / 100));
            }, 0) * 100) / 100;
        },
        cartServiceCharge() {
            // رسوم الخدمة 12% — فقط للمحلي (Dine-In)
            // التيك اواي والديلفيري: مفيش رسوم خدمة
            if (this.posOrderType !== 'DINE_IN') return 0;
            return Math.round(this.cartSubtotal * 0.12 * 100) / 100;
        },
        cartTax() {
            // إجمالي الضرائب = VAT 15% + خدمة 12%
            return Math.round((this.cartVAT + this.cartServiceCharge) * 100) / 100;
        },
        groupedSessions() {
            const groups = {};
            this.posSessionsHistory.forEach(s => {
                const date = new Date(s.start_time).toLocaleDateString(this.isArabic ? 'ar-EG' : 'en-US', {
                    year: 'numeric', month: 'long', day: 'numeric'
                });
                if (!groups[date]) groups[date] = [];
                groups[date].push(s);
            });
            return groups;
        },
        cartDiscountAmount() {
            // الخصم يُحسب على الإجمالي الكلي شامل الضرائب
            const grossTotal = Math.round((this.cartSubtotal + this.cartVAT + this.cartServiceCharge) * 100) / 100;
            if (this.posDiscount.type === 'none' || !this.posDiscount.value) return 0;
            if (this.posDiscount.type === 'percentage') {
                return Math.round(grossTotal * (this.posDiscount.value / 100) * 100) / 100;
            } else if (this.posDiscount.type === 'fixed') {
                return Math.min(this.posDiscount.value, grossTotal);
            }
            return 0;
        },
        cartTotal() {
            const grossTotal = Math.round((this.cartSubtotal + this.cartVAT + this.cartServiceCharge) * 100) / 100;
            return Math.max(0, grossTotal - this.cartDiscountAmount);
        },
        activeOpco() {
            if (!this.activeOpcoId || !this.allOpcos.length) return null;
            
            // البحث عن الشركة الحالية
            const opco = this.allOpcos.find(o => parseInt(o.id) === parseInt(this.activeOpcoId));
            if (!opco) return null;

            // 🚀 منطق الوراثة (Inheritance Logic)
            // إذا كانت الشركة فرعية وليس لها لوجو، نبحث في الشركة الأم وهكذا
            let current = opco;
            let finalLogo = current.logo;
            let finalColor = current.brand_color;

            // محاولة جلب اللوجو واللون من الهيكل الهرمي
            let depth = 0;
            while ((!finalLogo || !finalColor) && current.parent && depth < 5) {
                const parentId = parseInt(current.parent);
                const parent = this.allOpcos.find(o => o.id === parentId);
                if (parent) {
                    if (!finalLogo) finalLogo = parent.logo;
                    if (!finalColor || finalColor === '#6366f1') finalColor = parent.brand_color;
                    current = parent;
                    depth++;
                } else {
                    break;
                }
            }

            return {
                ...opco,
                logo: this.fixImagePath(finalLogo),
                brand_color: finalColor || '#6366f1'
            };
        },

        filteredMaterials() {
            let list = (this.materials_list || []).filter(item => !item.parent_template);

            // 1. فلترة بالشركة الحالية
            if (this.activeOpcoId) {
                list = list.filter(item => {
                    if (!item.company_assignments) return true;
                    return item.company_assignments.some(a => parseInt(a.opco_id) === parseInt(this.activeOpcoId));
                });
            }

            // 2. فلترة سريعة بالمجموعات (Category) إذا تم تحديدها
            if (this.selectedCategoryFilter) {
                list = list.filter(item => parseInt(item.category) === parseInt(this.selectedCategoryFilter));
            }

            // 3. فلترة بالمورد (Vendor) إذا تم التحويل من شاشة الموردين
            if (this.selectedVendorFilter) {
                list = list.filter(item => parseInt(item.default_vendor) === parseInt(this.selectedVendorFilter));
            }

            // 4. فلترة بحسب الحالة وحبات الفلترة (Quick Filter Pills)
            if (this.materialFilter && this.materialFilter !== 'ALL') {
                if (this.materialFilter === 'IN_STOCK') {
                    list = list.filter(item => parseFloat(item.on_hand || 0) > 0);
                } else if (this.materialFilter === 'LOW_STOCK') {
                    list = list.filter(item => {
                        const reorder = parseFloat(item.reorder_level || 0);
                        const onHand = parseFloat(item.on_hand || 0);
                        return reorder > 0 && onHand <= reorder;
                    });
                } else if (this.materialFilter === 'HAS_VARIANTS') {
                    list = list.filter(item => item.has_variants);
                } else if (this.materialFilter === 'POS') {
                    list = list.filter(item => item.is_pos_item);
                } else if (this.materialFilter === 'ECOMMERCE') {
                    list = list.filter(item => item.is_ecommerce_item);
                } else if (this.materialFilter === 'ACTIVE') {
                    list = list.filter(item => item.is_active !== false);
                }
            }

            // 5. فلترة بنص البحث
            if (!this.searchQuery) return list;

            const query = this.searchQuery.toLowerCase();
            return list.filter(item =>
                (item.name && item.name.toLowerCase().includes(query)) ||
                (item.sku && item.sku.toLowerCase().includes(query)) ||
                (item.barcode && item.barcode.toLowerCase().includes(query)) ||
                (item.description && item.description.toLowerCase().includes(query)) ||
                (item.default_vendor_name && item.default_vendor_name.toLowerCase().includes(query)) ||
                (item.vendor_part_number && item.vendor_part_number.toLowerCase().includes(query))
            );
        },

        availableBinsForMaterial() {
            if (!this.activeOpcoId) return this.bins;
            return this.bins.filter(bin => {
                const plant = this.plants.find(p => p.id === bin.plant);
                return plant && parseInt(plant.opco) === parseInt(this.activeOpcoId);
            });
        },

        currentSubsidiaries() {
            if (!this.activeOpcoId) return [];
            const activeId = parseInt(this.activeOpcoId);
            return this.opcos.filter(o => {
                const parentId = (o.parent && typeof o.parent === 'object') ? o.parent.id : o.parent;
                return parentId !== null && parseInt(parentId) === activeId;
            });
        },

        materials() {
            return this.materials_list || [];
        },

        selectableMaterials() {
            return (this.materials_list || []).filter(m => !m.has_variants);
        },

        filteredInventory() {
            if (!this.activeOpcoId) return this.inventoryList;
            return this.inventoryList.filter(item => item.opco_id === parseInt(this.activeOpcoId));
        },

        activeLocationName() {
            const loc = this.locations.find(l => l.id === this.activeLocationId);
            return loc ? loc.name : '...';
        },

        licenseStatus() {
            return this.license;
        },

        planLimits() {
            const plan = (this.license.plan || 'starter').toLowerCase();
            if (plan === 'starter' || plan === 'free') {
                return {
                    nameAr: 'المبتدئ',
                    nameEn: 'Starter',
                    users: 2,
                    plants: 1,
                    locations: 1,
                    modules: 1,
                    skus: 50,
                    mode: this.isArabic ? 'منفرد (Stand Alone)' : 'Stand Alone'
                };
            } else if (plan === 'business') {
                return {
                    nameAr: 'الأعمال',
                    nameEn: 'Business',
                    users: 15,
                    plants: 3,
                    locations: 10,
                    modules: 3,
                    skus: 5000,
                    mode: this.isArabic ? 'كامل (Modular)' : 'Modular'
                };
            } else if (plan === 'professional' || plan === 'pro') {
                return {
                    nameAr: 'الاحترافي',
                    nameEn: 'Professional',
                    users: 99999,
                    plants: 99999,
                    locations: 99999,
                    modules: 99999,
                    skus: 99999,
                    mode: this.isArabic ? 'كامل (Modular)' : 'Modular'
                };
            } else { // enterprise
                return {
                    nameAr: 'المؤسسات',
                    nameEn: 'Enterprise',
                    users: 99999,
                    plants: 99999,
                    locations: 99999,
                    modules: 99999,
                    skus: 999999,
                    mode: this.isArabic ? 'كامل (Modular)' : 'Modular'
                };
            }
        },

        // 🚀 حسابات أمر التوريد (الضرائب والإجماليات)
        poLineTotal() {
            if (!this.forms.po || !this.forms.po.lines) return 0;
            return this.forms.po.lines.reduce((sum, line) => sum + ((line.quantity || 0) * (line.unit_price || 0)), 0);
        },
        poTaxAmount() {
            if (!this.forms.po) return 0;
            const rate = (this.forms.po.tax_rate || 0) / 100;
            if (this.forms.po.is_tax_inclusive) {
                // لو السعر شامل الضريبة، بنستخرج الضريبة من الإجمالي
                return this.poLineTotal - (this.poLineTotal / (1 + rate));
            } else {
                // لو غير شامل، بنضرب الإجمالي في النسبة
                return this.poLineTotal * rate;
            }
        },
        poSubtotal() {
            if (!this.forms.po) return 0;
            if (this.forms.po.is_tax_inclusive) {
                return this.poLineTotal - this.poTaxAmount;
            } else {
                return this.poLineTotal;
            }
        },
        poGrandTotal() {
            if (!this.forms.po) return 0;
            if (this.forms.po.is_tax_inclusive) {
                return this.poLineTotal; // الإجمالي هو نفس السعر المكتوب
            } else {
                return this.poLineTotal + this.poTaxAmount; // الإجمالي + الضريبة
            }
        },

        // --- Sales Module Computed ---
        filteredCustomers() {
            if (!this.customerSearch) return this.customers;
            const q = this.customerSearch.toLowerCase();
            return this.customers.filter(c => c.name.toLowerCase().includes(q) || (c.code && c.code.toLowerCase().includes(q)));
        },
        soStats() {
            const orders = this.salesOrders || [];
            const totalValue = orders.reduce((sum, o) => sum + parseFloat(o.grand_total || 0), 0);
            const draftOrders = orders.filter(o => (o.status || '').toUpperCase() === 'DRAFT');
            const draftValue = draftOrders.reduce((sum, o) => sum + parseFloat(o.grand_total || 0), 0);
            const confirmedOrders = orders.filter(o => (o.status || '').toUpperCase() === 'CONFIRMED');
            const confirmedValue = confirmedOrders.reduce((sum, o) => sum + parseFloat(o.grand_total || 0), 0);
            const shippedOrders = orders.filter(o => (o.status || '').toUpperCase() === 'SHIPPED');
            const shippedValue = shippedOrders.reduce((sum, o) => sum + parseFloat(o.grand_total || 0), 0);
            return {
                totalCount: orders.length,
                totalValue,
                draftCount: draftOrders.length,
                draftValue,
                confirmedCount: confirmedOrders.length,
                confirmedValue,
                shippedCount: shippedOrders.length,
                shippedValue
            };
        },
        filteredSalesOrders() {
            let list = this.salesOrders || [];
            if (this.soStatusFilter && this.soStatusFilter !== 'ALL') {
                list = list.filter(o => (o.status || '').toUpperCase() === this.soStatusFilter);
            }
            if (this.soSearch) {
                const q = this.soSearch.toLowerCase();
                list = list.filter(o => 
                    (o.so_number && o.so_number.toLowerCase().includes(q)) || 
                    (o.customer_name && o.customer_name.toLowerCase().includes(q))
                );
            }
            return list;
        },
        soKanbanDraft() {
            return (this.salesOrders || []).filter(o => {
                if ((o.status || '').toUpperCase() !== 'DRAFT') return false;
                if (!this.soSearch) return true;
                const q = this.soSearch.toLowerCase();
                return (o.so_number && o.so_number.toLowerCase().includes(q)) || 
                       (o.customer_name && o.customer_name.toLowerCase().includes(q));
            });
        },
        soKanbanConfirmed() {
            return (this.salesOrders || []).filter(o => {
                if ((o.status || '').toUpperCase() !== 'CONFIRMED') return false;
                if (!this.soSearch) return true;
                const q = this.soSearch.toLowerCase();
                return (o.so_number && o.so_number.toLowerCase().includes(q)) || 
                       (o.customer_name && o.customer_name.toLowerCase().includes(q));
            });
        },
        soKanbanShipped() {
            return (this.salesOrders || []).filter(o => {
                if ((o.status || '').toUpperCase() !== 'SHIPPED') return false;
                if (!this.soSearch) return true;
                const q = this.soSearch.toLowerCase();
                return (o.so_number && o.so_number.toLowerCase().includes(q)) || 
                       (o.customer_name && o.customer_name.toLowerCase().includes(q));
            });
        },
        filteredPurchaseOrders() {
            let list = this.purchase_orders || [];
            if (this.poStatusFilter && this.poStatusFilter !== 'ALL') {
                list = list.filter(o => (o.status || '').toUpperCase() === this.poStatusFilter);
            }
            if (this.poSearch) {
                const q = this.poSearch.toLowerCase();
                list = list.filter(o => 
                    (o.po_number && o.po_number.toLowerCase().includes(q)) || 
                    (o.vendor_name && o.vendor_name.toLowerCase().includes(q))
                );
            }
            return list;
        },
        poKanbanDraft() {
            return (this.purchase_orders || []).filter(o => {
                if ((o.status || '').toUpperCase() !== 'DRAFT') return false;
                if (!this.poSearch) return true;
                const q = this.poSearch.toLowerCase();
                return (o.po_number && o.po_number.toLowerCase().includes(q)) || 
                       (o.vendor_name && o.vendor_name.toLowerCase().includes(q));
            });
        },
        poKanbanConfirmed() {
            return (this.purchase_orders || []).filter(o => {
                if ((o.status || '').toUpperCase() !== 'CONFIRMED') return false;
                if (!this.poSearch) return true;
                const q = this.poSearch.toLowerCase();
                return (o.po_number && o.po_number.toLowerCase().includes(q)) || 
                       (o.vendor_name && o.vendor_name.toLowerCase().includes(q));
            });
        },
        poKanbanReceived() {
            return (this.purchase_orders || []).filter(o => {
                const s = (o.status || '').toUpperCase();
                if (s !== 'RECEIVED' && s !== 'COMPLETED') return false;
                if (!this.poSearch) return true;
                const q = this.poSearch.toLowerCase();
                return (o.po_number && o.po_number.toLowerCase().includes(q)) || 
                       (o.vendor_name && o.vendor_name.toLowerCase().includes(q));
            });
        },
        totalMonthlySales() {
            return this.salesInvoices.reduce((sum, inv) => sum + parseFloat(inv.total_amount || 0), 0);
        },
        totalUnpaidInvoices() {
            return this.salesInvoices.filter(i => i.status !== 'PAID').reduce((sum, inv) => sum + (parseFloat(inv.total_amount) - parseFloat(inv.paid_amount)), 0);
        },
        totalPaidInvoices() {
            return this.salesInvoices.reduce((sum, inv) => sum + parseFloat(inv.paid_amount || 0), 0);
        },

        localizedViewName() {
            const views = {
                'dashboard': { ar: 'لوحة التحكم المركزية', en: 'Command Center' },
                'org_builder': { ar: 'بناء الهيكل التنظيمي', en: 'Organization Builder' },
                'inventory_module': { ar: 'RIMS (المخزون والعمليات)', en: 'RIMS (Inventory)' },
                'procurement_module': { ar: 'RPMS (المشتريات والموردين)', en: 'RPMS (Procurement)' },
                'sales_module': { ar: 'إدارة المبيعات والعملاء', en: 'Sales & CRM' },
                'accounting_module': { ar: 'المحاسبة والمالية', en: 'Accounting' },
                'restaurant_pos_module': { ar: 'نقاط البيع (POS)', en: 'POS System' },
                'global_config': { ar: 'إعدادات النظام الرئيسية', en: 'Enterprise Settings' },
                'users': { ar: 'إدارة طاقم العمل', en: 'Staff Management' },
                'item_master': { ar: 'سجل الأصناف الرئيسي', en: 'Global Item Master' },
                'vendors_list': { ar: 'سجل الموردين', en: 'Vendors' },
                'vendor_ledger': { ar: 'كشف حساب مورد', en: 'Vendor Ledger' }
            };
            const current = views[this.view] || { ar: this.view, en: this.view };
            return this.isArabic ? current.ar : current.en;
        },

        localizedViewDescription() {
            const descs = {
                'dashboard': { ar: 'نظرة عامة على أداء كافة الشركات والفروع', en: 'High-level overview of multi-company performance' },
                'org_builder': { ar: 'تصميم الهيكل الهرمي للشركات والمصانع والمستودعات', en: 'Design corporate hierarchy: Holdings, OpCos, Plants, and Bins' },
                'global_config': { ar: 'تكوين الهوية القانونية والضريبية للمنشأة', en: 'Configure legal identity, tax information, and corporate logo' },
                'users': { ar: 'التحكم في حسابات الموظفين وصلاحيات الوصول للنظام', en: 'Control employee accounts, roles, and system access levels' },
                'inventory_module': { ar: 'إدارة المخزون، التحويلات، وتتبع الأرصدة', en: 'Manage stock levels, transfers, and warehouse movements' },
                'restaurant_pos_module': { ar: 'إدارة المبيعات المباشرة، كاشير المطاعم، صالة الطعام، والمطبخ KDS', en: 'Manage direct sales, restaurant orders, floor layouts, and kitchen display (KDS)' }
            };
            const current = descs[this.view] || { ar: '', en: '' };
            return this.isArabic ? current.ar : current.en;
        },

        displayMoves() {
            // ... same logic as before, just used for the main list
            let list = this.filteredMovesForStats || [];
            const filters = this.forms.stock_entry;
            
            // Apply Type Filter only for the list/table display
            if (filters.filterType !== 'ALL') {
                list = list.filter(m => m.move_type === filters.filterType);
            }

            // 5. Grouping/Sorting logic
            if (filters.groupBy === 'material') {
                list = [...list].sort((a, b) => (a.material_name || '').localeCompare(b.material_name || ''));
            } else if (filters.groupBy === 'contact') {
                list = [...list].sort((a, b) => (a.vendor_name || a.customer_name || '').localeCompare(b.vendor_name || b.customer_name || ''));
            } else {
                list = [...list].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
            }
            
            return list;
        },

        filteredMovesForStats() {
            let list = this.inventoryMoves || [];
            const filters = this.forms.stock_entry;
            
            // 1. Filter by Date Range
            if (filters.date_from) {
                list = list.filter(m => m.created_at.split('T')[0] >= filters.date_from);
            }
            if (filters.date_to) {
                list = list.filter(m => m.created_at.split('T')[0] <= filters.date_to);
            }

            // 1.5 Filter by POS Terminal
            if (filters.terminal) {
                list = list.filter(m => m.pos_terminal_id === parseInt(filters.terminal));
            }

            // 2. Filter by Contact Search
            if (filters.contact_search) {
                const q = filters.contact_search.toLowerCase();
                list = list.filter(m => 
                    (m.vendor_name && m.vendor_name.toLowerCase().includes(q)) ||
                    (m.customer_name && m.customer_name.toLowerCase().includes(q))
                );
            }

            // 3. Filter by Global Search
            if (this.searchQuery) {
                const q = this.searchQuery.toLowerCase();
                list = list.filter(m => 
                    (m.material_name && m.material_name.toLowerCase().includes(q)) ||
                    (m.reference && m.reference.toLowerCase().includes(q))
                );
            }
            
            // Sort by date desc by default
            return [...list].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
        },

        contactAggregates() {
            // ✅ Fix: Use displayMoves instead of inventoryMoves so top filters work on aggregation too
            const list = this.displayMoves || [];
            const aggregates = {};

            list.forEach(m => {
                const contactId = m.customer || m.vendor;
                const contactName = m.vendor_name || (m.customer_name) || (m.customer ? this.customers.find(c => c.id === m.customer)?.name : null) || 'Unknown';
                
                if (!contactId && !m.vendor_name) return;

                const key = contactId ? `id_${contactId}` : `name_${m.vendor_name}`;
                if (!aggregates[key]) {
                    aggregates[key] = {
                        name: contactName,
                        id: contactId,
                        in_qty: 0,
                        out_qty: 0,
                        total_qty: 0,
                        total_value: 0,
                        move_count: 0
                    };
                }

                const qty = parseFloat(m.quantity) || 0;
                if (m.move_type === 'IN') {
                    aggregates[key].in_qty += qty;
                    aggregates[key].total_qty += qty;
                    aggregates[key].total_value += (qty * (parseFloat(m.unit_cost) || 0));
                } else {
                    aggregates[key].out_qty += qty;
                    aggregates[key].total_qty -= qty;
                    aggregates[key].total_value += (qty * (parseFloat(m.sales_price) || 0));
                }
                aggregates[key].move_count++;
            });

            return Object.values(aggregates).sort((a, b) => b.total_value - a.total_value);
        },

        // --- Manual Move Totals ---
        manualMoveTotalBeforeTax() {
            const entry = this.forms.stock_entry;
            if (!entry || !entry.items) return 0;
            return entry.items.reduce((sum, item) => {
                const qty = parseFloat(item.quantity) || 0;
                const price = entry.receipt_type === 'PURCHASE' ? (parseFloat(item.unit_cost) || 0) : (parseFloat(item.sales_price) || 0);
                return sum + (qty * price);
            }, 0);
        },
        manualMoveTaxAmount() {
            const entry = this.forms.stock_entry;
            const rate = (parseFloat(entry.tax_rate) || 0) / 100;
            return this.manualMoveTotalBeforeTax * rate;
        },
        manualMoveGrandTotal() {
            return this.manualMoveTotalBeforeTax + this.manualMoveTaxAmount;
        },
        filteredReviewItems() {
            if (!this.openingCountReviewItems) return [];
            const query = (this.openingCountSearchQuery || '').toLowerCase().trim();
            let items = this.openingCountReviewItems;
            if (query) {
                items = items.filter(item => {
                    return (item.sku || '').toLowerCase().includes(query) || 
                           (item.material_name || '').toLowerCase().includes(query) ||
                           (item.bin_code || '').toLowerCase().includes(query);
                });
            }
            if (this.openingCountSortKey) {
                const key = this.openingCountSortKey;
                const asc = this.openingCountSortAsc ? 1 : -1;
                items = [...items].sort((a, b) => {
                    let valA = a[key];
                    let valB = b[key];
                    if (!isNaN(valA) && !isNaN(valB)) {
                        valA = Number(valA);
                        valB = Number(valB);
                    } else {
                        valA = (valA || '').toString().toLowerCase();
                        valB = (valB || '').toString().toLowerCase();
                    }
                    if (valA < valB) return -1 * asc;
                    if (valA > valB) return 1 * asc;
                    return 0;
                });
            }
            return items;
        },
        openingCountTotals() {
            let totalSystemQty = 0;
            let totalCountedQty = 0;
            let totalDiffQty = 0;
            let totalSystemValue = 0;
            let totalCountedValue = 0;
            let totalDiffValue = 0;

            const items = this.filteredReviewItems || [];
            items.forEach(item => {
                totalSystemQty += parseFloat(item.system_qty) || 0;
                totalCountedQty += parseFloat(item.counted_qty) || 0;
                totalDiffQty += parseFloat(item.difference) || 0;
                totalSystemValue += parseFloat(item.system_value) || 0;
                totalCountedValue += parseFloat(item.counted_value) || 0;
                totalDiffValue += parseFloat(item.difference_value) || 0;
            });

            return {
                systemQty: totalSystemQty,
                countedQty: totalCountedQty,
                difference: totalDiffQty,
                systemValue: totalSystemValue,
                countedValue: totalCountedValue,
                differenceValue: totalDiffValue
            };
        },

        // --- Accounting Module Computed Properties (ERPNext Engine) ---
        filteredAccounts() {
            let list = this.accounts || [];
            if (this.accountRootFilter && this.accountRootFilter !== 'ALL') {
                list = list.filter(a => a.root_type === this.accountRootFilter);
            }
            if (this.accountSearch) {
                const q = this.accountSearch.toLowerCase();
                list = list.filter(a =>
                    (a.account_number && a.account_number.toLowerCase().includes(q)) ||
                    (a.account_name && a.account_name.toLowerCase().includes(q))
                );
            }
            if (this.coaHideZero) {
                list = list.filter(a => Math.abs(parseFloat(a.balance) || 0) > 0.001);
            }
            return list;
        },

        hierarchicalAccounts() {
            const rawList = this.accounts || [];
            if (!rawList.length) return [];

            const nodeMap = new Map();
            const childrenMap = new Map();
            const rootNodes = [];

            rawList.forEach(a => {
                nodeMap.set(a.id, a);
                childrenMap.set(a.id, []);
            });

            rawList.forEach(a => {
                if (a.parent && nodeMap.has(a.parent)) {
                    childrenMap.get(a.parent).push(a);
                } else {
                    rootNodes.push(a);
                }
            });

            const sortFn = (x, y) => (x.account_number || '').localeCompare(y.account_number || '', undefined, { numeric: true });
            rootNodes.sort(sortFn);
            childrenMap.forEach(arr => arr.sort(sortFn));

            const q = (this.accountSearch || '').trim().toLowerCase();
            const rootFilter = this.accountRootFilter;

            const matchesQuery = (acc) => {
                if (!q) return true;
                return (acc.account_number && acc.account_number.toLowerCase().includes(q)) ||
                       (acc.account_name && acc.account_name.toLowerCase().includes(q));
            };

            const hasMatchingDescendant = (accId) => {
                const children = childrenMap.get(accId) || [];
                for (const child of children) {
                    if (matchesQuery(child) || hasMatchingDescendant(child.id)) return true;
                }
                return false;
            };

            const isNonZero = (acc) => {
                const b = Math.abs(parseFloat(acc.balance) || 0);
                return b > 0.001;
            };

            const hasNonZeroDescendant = (accId) => {
                const children = childrenMap.get(accId) || [];
                for (const child of children) {
                    if (isNonZero(child) || hasNonZeroDescendant(child.id)) return true;
                }
                return false;
            };

            const result = [];
            const traverse = (node, level, ancestors) => {
                if (rootFilter && rootFilter !== 'ALL' && node.root_type !== rootFilter) {
                    return;
                }

                if (this.coaHideZero) {
                    if (!isNonZero(node) && !hasNonZeroDescendant(node.id)) {
                        return;
                    }
                }

                const children = childrenMap.get(node.id) || [];
                const hasChildren = children.length > 0;
                const isMatch = matchesQuery(node);
                const hasMatchBelow = q ? hasMatchingDescendant(node.id) : false;

                const isExpanded = q 
                    ? (hasMatchBelow || !!this.expandedAccountNodes[node.id]) 
                    : (this.expandedAccountNodes[node.id] !== undefined ? !!this.expandedAccountNodes[node.id] : (level < 2));

                let isVisible = true;
                if (q) {
                    isVisible = isMatch || hasMatchBelow;
                } else {
                    for (const ancId of ancestors) {
                        const ancExpanded = (this.expandedAccountNodes[ancId] !== undefined) 
                            ? !!this.expandedAccountNodes[ancId] 
                            : true;
                        if (!ancExpanded) {
                            isVisible = false;
                            break;
                        }
                    }
                }

                result.push({
                    ...node,
                    level,
                    hasChildren,
                    isExpanded,
                    isVisible,
                    childrenCount: children.length
                });

                for (const child of children) {
                    traverse(child, level + 1, [...ancestors, node.id]);
                }
            };

            for (const root of rootNodes) {
                traverse(root, 0, []);
            }

            return result;
        },

        visibleHierarchicalAccounts() {
            return this.hierarchicalAccounts.filter(a => a.isVisible);
        },

        jvStats() {
            const list = this.journalEntries || [];
            const totalCount = list.length;
            const totalValue = list.reduce((sum, j) => sum + (parseFloat(j.total_debit) || 0), 0);
            
            const drafts = list.filter(j => (j.status || '').toUpperCase() === 'DRAFT');
            const draftCount = drafts.length;
            const draftValue = drafts.reduce((sum, j) => sum + (parseFloat(j.total_debit) || 0), 0);

            const submitted = list.filter(j => (j.status || '').toUpperCase() === 'SUBMITTED');
            const submittedCount = submitted.length;
            const submittedValue = submitted.reduce((sum, j) => sum + (parseFloat(j.total_debit) || 0), 0);

            return { totalCount, totalValue, draftCount, draftValue, submittedCount, submittedValue };
        },

        filteredJournalEntries() {
            let list = this.journalEntries || [];
            if (this.jvStatusFilter && this.jvStatusFilter !== 'ALL') {
                list = list.filter(j => (j.status || '').toUpperCase() === this.jvStatusFilter);
            }
            if (this.jvSearch) {
                const q = this.jvSearch.toLowerCase();
                list = list.filter(j =>
                    (j.entry_number && j.entry_number.toLowerCase().includes(q)) ||
                    (j.user_remark && j.user_remark.toLowerCase().includes(q)) ||
                    (j.reference_number && j.reference_number.toLowerCase().includes(q))
                );
            }
            return list;
        },

        jvKanbanDraft() {
            return (this.journalEntries || []).filter(j => {
                if ((j.status || '').toUpperCase() !== 'DRAFT') return false;
                if (!this.jvSearch) return true;
                const q = this.jvSearch.toLowerCase();
                return (j.entry_number && j.entry_number.toLowerCase().includes(q)) ||
                       (j.user_remark && j.user_remark.toLowerCase().includes(q));
            });
        },

        jvKanbanSubmitted() {
            return (this.journalEntries || []).filter(j => {
                if ((j.status || '').toUpperCase() !== 'SUBMITTED') return false;
                if (!this.jvSearch) return true;
                const q = this.jvSearch.toLowerCase();
                return (j.entry_number && j.entry_number.toLowerCase().includes(q)) ||
                       (j.user_remark && j.user_remark.toLowerCase().includes(q));
            });
        },

        filteredPurchaseInvoices() {
            let list = this.purchaseInvoices || [];
            if (this.piStatusFilter && this.piStatusFilter !== 'ALL') {
                list = list.filter(i => (i.status || '').toUpperCase() === this.piStatusFilter);
            }
            if (this.piSearch) {
                const q = this.piSearch.toLowerCase();
                list = list.filter(i =>
                    (i.invoice_number && i.invoice_number.toLowerCase().includes(q)) ||
                    (i.vendor_name && i.vendor_name.toLowerCase().includes(q))
                );
            }
            return list;
        },

        filteredPaymentEntries() {
            let list = this.paymentEntries || [];
            if (this.payTypeFilter && this.payTypeFilter !== 'ALL') {
                list = list.filter(p => (p.payment_type || '').toUpperCase() === this.payTypeFilter);
            }
            if (this.paySearch) {
                const q = this.paySearch.toLowerCase();
                list = list.filter(p =>
                    (p.entry_number && p.entry_number.toLowerCase().includes(q)) ||
                    (p.party_name && p.party_name.toLowerCase().includes(q)) ||
                    (p.reference_no && p.reference_no.toLowerCase().includes(q))
                );
            }
            return list;
        },

        // --- 🏗️ RCMS Contracting Computed Filters ---
        filteredProjects() {
            let list = this.projects || [];
            if (this.projectFilter && this.projectFilter !== 'ALL') {
                list = list.filter(p => p.status === this.projectFilter);
            }
            if (this.projectSearch) {
                const q = this.projectSearch.toLowerCase();
                list = list.filter(p => (p.name || '').toLowerCase().includes(q) || (p.code || '').toLowerCase().includes(q) || (p.customer_name || '').toLowerCase().includes(q));
            }
            return list;
        },
        filteredContracts() {
            let list = this.jobContracts || [];
            if (this.contractTypeFilter && this.contractTypeFilter !== 'ALL') {
                list = list.filter(c => c.contract_type === this.contractTypeFilter);
            }
            if (this.contractSearch) {
                const q = this.contractSearch.toLowerCase();
                list = list.filter(c => (c.title || '').toLowerCase().includes(q) || (c.contract_number || '').toLowerCase().includes(q) || (c.party_name || '').toLowerCase().includes(q));
            }
            return list;
        },
        filteredCostSheets() {
            let list = this.costSheets || [];
            if (this.costSheetSearch) {
                const q = this.costSheetSearch.toLowerCase();
                list = list.filter(s => (s.title || '').toLowerCase().includes(q) || (s.code || '').toLowerCase().includes(q) || (s.project_name || '').toLowerCase().includes(q));
            }
            return list;
        },
        filteredAbstracts() {
            let list = this.contractAbstracts || [];
            if (this.abstractTypeFilter && this.abstractTypeFilter !== 'ALL') {
                list = list.filter(a => a.abstract_type === this.abstractTypeFilter);
            }
            if (this.abstractSearch) {
                const q = this.abstractSearch.toLowerCase();
                list = list.filter(a => (a.abstract_number || '').toLowerCase().includes(q) || (a.project_name || '').toLowerCase().includes(q));
            }
            return list;
        },
        filteredChecks() {
            let list = this.checkTransactions || [];
            if (this.checkStatusFilter && this.checkStatusFilter !== 'ALL') {
                list = list.filter(c => c.status === this.checkStatusFilter);
            }
            if (this.checkSearch) {
                const q = this.checkSearch.toLowerCase();
                list = list.filter(c => (c.check_number || '').toLowerCase().includes(q) || (c.bank_name || '').toLowerCase().includes(q) || (c.party_name || '').toLowerCase().includes(q));
            }
            return list;
        },
        filteredCustodies() {
            let list = this.siteCustodies || [];
            if (this.custodySearch) {
                const q = this.custodySearch.toLowerCase();
                list = list.filter(c => (c.custodian_name || '').toLowerCase().includes(q) || (c.custody_code || '').toLowerCase().includes(q) || (c.project_name || '').toLowerCase().includes(q));
            }
            return list;
        },
        filteredPaymentRequests() {
            let list = this.paymentRequests || [];
            if (this.paymentRequestSearch) {
                const q = this.paymentRequestSearch.toLowerCase();
                list = list.filter(r => (r.request_number || '').toLowerCase().includes(q) || (r.beneficiary_name || '').toLowerCase().includes(q) || (r.reason || '').toLowerCase().includes(q));
            }
            return list;
        },
        filteredFabricationOrders() {
            let list = this.fabricationOrders || [];
            if (this.fabricationStatusFilter && this.fabricationStatusFilter !== 'ALL') {
                list = list.filter(o => o.status === this.fabricationStatusFilter);
            }
            if (this.fabricationSearch) {
                const q = this.fabricationSearch.toLowerCase();
                list = list.filter(o => 
                    (o.order_number || '').toLowerCase().includes(q) || 
                    (o.title || '').toLowerCase().includes(q) || 
                    (o.project_name || '').toLowerCase().includes(q) || 
                    (o.responsible_engineer || '').toLowerCase().includes(q)
                );
            }
            return list;
        },
        filteredManufacturingOrders() {
            let list = this.manufacturingOrders || [];
            if (this.fabricationStatusFilter && this.fabricationStatusFilter !== 'ALL') {
                list = list.filter(m => m.status === this.fabricationStatusFilter);
            }
            if (this.fabricationSearch) {
                const q = this.fabricationSearch.toLowerCase();
                list = list.filter(m => 
                    (m.mo_number || '').toLowerCase().includes(q) || 
                    (m.product_name || '').toLowerCase().includes(q) || 
                    (m.project_name || '').toLowerCase().includes(q)
                );
            }
            return list;
        },
        filteredLoadingNotes() {
            let list = this.loadingNotes || [];
            if (this.loadingNoteStatusFilter && this.loadingNoteStatusFilter !== 'ALL') {
                list = list.filter(n => n.status === this.loadingNoteStatusFilter);
            }
            if (this.loadingNoteSearch) {
                const q = this.loadingNoteSearch.toLowerCase();
                list = list.filter(n => 
                    (n.note_number || '').toLowerCase().includes(q) || 
                    (n.vehicle_plate || '').toLowerCase().includes(q) || 
                    (n.driver_name || '').toLowerCase().includes(q) || 
                    (n.project_name || '').toLowerCase().includes(q) || 
                    (n.destination_site || '').toLowerCase().includes(q)
                );
            }
            return list;
        }
    },

    watch: {
        activeOpcoId(newId) {
            if (newId) {
                this.syncGlobalConfig(newId);
                this.checkInventoryFreezeStatus();
                if (this.view === 'restaurant_pos_module') {
                    this.fetchPOSTerminals();
                }
                if (this.view === 'accounting_module') {
                    this.fetchAccountingData();
                }
                if (this.view === 'contracting_module') {
                    this.fetchContractingData();
                }
                if (this.view === 'ecommerce_module') {
                    this.fetchEcommerceData();
                }
            }
        },
        view(newView) {
            try {
                if (newView) {
                    localStorage.setItem('redivio_active_view', newView);
                    this.syncHashUrl();
                }
            } catch(e) {}
            if (newView === 'users') this.fetchCompanyUsers();
            if (newView === 'org_builder') this.fetchAll();
            if (newView === 'global_config' && this.activeOpcoId) this.syncGlobalConfig(this.activeOpcoId);
            if (newView === 'restaurant_pos_module') {
                this.fetchPOSTerminals();
            }
            if (newView === 'accounting_module') {
                this.fetchAccountingData();
            }
            if (newView === 'accounting_reports') {
                this.loadReportData();
            }
            if (newView === 'contracting_module') {
                this.fetchContractingData();
            }
            if (newView === 'ecommerce_module') {
                this.fetchEcommerceData();
            }
            if (newView === 'sales_module') {
                this.fetchSalesOrders();
                this.fetchSalesInvoices();
                this.fetchCustomers();
            }
        },
        accountingTab(newTab) {
            try { if (newTab) { localStorage.setItem('redivio_accounting_tab', newTab); this.syncHashUrl(); } } catch(e) {}
            if (newTab === 'general_ledger') this.fetchGLEntries();
            if (newTab === 'journal_entries') this.fetchJournalEntries();
            if (newTab === 'purchase_invoices') this.fetchPurchaseInvoices();
            if (newTab === 'payment_entries') this.fetchPaymentEntries();
            if (newTab === 'chart_of_accounts') this.fetchAccounts();
        },
        activeReportTab(newTab) {
            try { if (newTab) localStorage.setItem('redivio_report_tab', newTab); } catch(e) {}
            this.loadReportData();
        },
        salesTab(newTab) {
            try { if (newTab) { localStorage.setItem('redivio_sales_tab', newTab); this.syncHashUrl(); } } catch(e) {}
        },
        inventoryTab(newTab) {
            try { if (newTab) { localStorage.setItem('redivio_inventory_tab', newTab); this.syncHashUrl(); } } catch(e) {}
        },
        posTab(newTab) {
            try { if (newTab) { localStorage.setItem('redivio_pos_tab', newTab); this.syncHashUrl(); } } catch(e) {}
        },
        ecommerceTab(newTab) {
            try { if (newTab) { localStorage.setItem('redivio_ecommerce_tab', newTab); this.syncHashUrl(); } } catch(e) {}
        },
        posMode: {
            immediate: true,
            handler(newMode) {
                if (newMode === 'direct') {
                    if (this.posOrderType === 'DINE_IN') {
                        this.posOrderType = 'TAKEAWAY';
                    }
                    if (['floor_layout', 'kitchen'].includes(this.posTab)) {
                        this.posTab = 'cashier';
                    }
                }
            }
        },
        posOrderType(newType, oldType) {
            if (newType === 'DELIVERY') {
                this.addDeliveryServiceItem();
            } else if (oldType === 'DELIVERY') {
                this.removeDeliveryServiceItem();
            }
        }
    },

    mounted() {
        // 🌓 مزامنة وتطبيق الثيم (Dark / Light Mode) ونظام التصميم (Brand / Classic)
        this.applyUiVersion();
        this.applyTheme();

        // ⌨️ Global Keyboard Shortcuts (⌘K / Ctrl+K for Search, Escape to close modals)
        document.addEventListener('keydown', (e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                if (this.$refs.brandGlobalSearchInput) {
                    this.$refs.brandGlobalSearchInput.focus();
                    this.showGlobalSearchResults = true;
                }
            } else if (e.key === 'Escape') {
                if (this.showGlobalSearchResults) {
                    this.showGlobalSearchResults = false;
                } else if (this.confirmModal && this.confirmModal.show) {
                    this.confirmModal.show = false;
                } else if (this.showSubscriptionModal) {
                    this.showSubscriptionModal = false;
                } else if (this.showModal) {
                    this.showModal = false;
                }
            }
        });

        // إضافة مستمع للنقرات الخارجية لإغلاق القوائم المنسدلة
        document.addEventListener('mousedown', (e) => {
            const brandArea = document.querySelector('.brand-area-container');
            if (brandArea && !brandArea.contains(e.target)) {
                this.showBrandDropdown = false;
            }
            
            const notifArea = document.querySelector('.notif-area-container');
            if (notifArea && !notifArea.contains(e.target)) {
                this.showNotificationsDropdown = false;
            }

            const opcoArea = document.querySelector('.brand-opco-container');
            if (opcoArea && !opcoArea.contains(e.target)) {
                this.showOpcoDropdown = false;
            }

            const userArea = document.querySelector('.brand-user-container');
            if (userArea && !userArea.contains(e.target)) {
                this.showUserMenu = false;
            }

            const searchArea = document.querySelector('.brand-search-container');
            if (searchArea && !searchArea.contains(e.target)) {
                this.showGlobalSearchResults = false;
            }
        });
        
        // Initial KPI calculation
        this.refreshKpis();
        if (this.activeOpcoId) {
            this.fetchPOSTerminals();
        } else {
            this.checkActivePOSSession();
        }
        
        // 🚀 KDS Timer & Smart Targeted Polling
        setInterval(() => { this.kdsCurrentTime = new Date(); }, 1000);
        this.kdsInterval = setInterval(() => {
            if (this.view === 'restaurant_pos_module' && this.posTab === 'kitchen') {
                this.fetchKDSOrders();
            }
            if (this.view === 'restaurant_pos_module') {
                this.checkPOSStatusUpdates();
            }
        }, 5000);

        // Polling activities moderately (every 45s) instead of aggressive 5s polling to avoid CPU spikes
        setInterval(() => {
            if (this.isAuthenticated) {
                this.fetchMyActivities();
            }
        }, 45000);

        // Core Init
        this.checkAuth();
        this.startClock();
        this.refreshAllData();

        // 🔄 استعادة الشاشة النشطة ومزامنة التنقل مع المتصفح (Deep Hash Routing)
        window.addEventListener('hashchange', () => {
            this.parseHashRoute();
        });

        if (window.location.hash) {
            this.parseHashRoute();
        } else {
            const savedView = localStorage.getItem('redivio_active_view');
            if (savedView && this.view !== savedView) {
                this.view = savedView;
            }
            this.syncHashUrl();
        }

        // جلب بيانات الشاشة النشطة المستعادة فوراً عند إعادة تحميل الصفحة
        if (this.view === 'accounting_module') {
            this.fetchAccountingData();
        } else if (this.view === 'accounting_reports') {
            this.loadReportData();
        } else if (this.view === 'sales_module') {
            this.fetchSalesOrders();
            this.fetchSalesInvoices();
            this.fetchCustomers();
        } else if (this.view === 'contracting_module') {
            this.fetchContractingData();
        }

        // 🚀 Watch activeOpco to cache logo for preloader white-labeling
        this.$watch('activeOpco', (newOpco) => {
            if (newOpco && newOpco.logo) {
                try {
                    localStorage.setItem('global_config', JSON.stringify({ logo: newOpco.logo }));
                } catch (e) {}
            }
        }, { deep: true });

        // 🚀 Hide preloader gracefully after mounting has settled
        setTimeout(() => {
            const preloader = document.getElementById('global-preloader');
            if (preloader) {
                preloader.classList.add('fade-out');
                setTimeout(() => {
                    preloader.remove();
                }, 500);
            }
        }, 400);
    },

    methods: {
        toggleBrandSidebar() {
            this.brandSidebarCollapsed = !this.brandSidebarCollapsed;
            this.brandSidebarHovered = false;
            try { localStorage.setItem('redivio_brand_sidebar_collapsed', String(this.brandSidebarCollapsed)); } catch(e) {}
        },

        // 🎨 UI Version Switcher (New Brand UI <-> Classic Glass UI)
        toggleUiVersion() {
            this.uiVersion = this.uiVersion === 'brand' ? 'classic' : 'brand';
            try { localStorage.setItem('redivio_ui_version', this.uiVersion); } catch(e) {}
            this.applyUiVersion();
            this.showToast(
                this.uiVersion === 'brand'
                    ? (this.isArabic ? 'تم التبديل إلى تصميم Redivio الجديد' : 'Switched to Redivio Brand UI')
                    : (this.isArabic ? 'تم التبديل إلى التصميم الكلاسيكي' : 'Switched to Classic Glass UI'),
                'success'
            );
        },
        applyUiVersion() {
            const isBrand = this.uiVersion === 'brand';
            const targets = [document.documentElement, document.body].filter(Boolean);
            for (const el of targets) {
                el.classList.toggle('ui-brand', isBrand);
                el.classList.toggle('ui-classic', !isBrand);
            }
        },

        // 🧭 Unified Navigation + Real Hash URL Routing (#/rims/items, #/rpms, #/finance/invoices, ...)
        navigateTo(targetView, subTab = null) {
            this.view = targetView;
            if (subTab) {
                if (targetView === 'inventory_module') this.inventoryTab = subTab;
                else if (targetView === 'accounting_module') this.accountingTab = subTab;
                else if (targetView === 'sales_module') this.salesTab = subTab;
                else if (targetView === 'contracting_module') this.contractingTab = subTab;
                else if (targetView === 'restaurant_pos_module') this.posTab = subTab;
                else if (targetView === 'ecommerce_module') this.ecommerceTab = subTab;
            }
            this.syncHashUrl();
        },
        syncHashUrl() {
            try {
                let hash = '#/overview';
                if (this.view === 'inventory_module') hash = `#/rims/${this.inventoryTab || 'levels'}`;
                else if (this.view === 'procurement_module') hash = '#/rpms/orders';
                else if (this.view === 'vendors_list') hash = '#/rpms/vendors';
                else if (this.view === 'vendor_ledger') hash = '#/rpms/vendor-ledger';
                else if (this.view === 'sales_module') hash = `#/sales/${this.salesTab || 'dashboard'}`;
                else if (this.view === 'accounting_module') hash = `#/finance/${this.accountingTab || 'dashboard'}`;
                else if (this.view === 'contracting_module') hash = `#/contracting/${this.contractingTab || 'dashboard'}`;
                else if (this.view === 'restaurant_pos_module') hash = `#/pos/${this.posTab || 'cashier'}`;
                else if (this.view === 'ecommerce_module') hash = `#/ecommerce/${this.ecommerceTab || 'overview'}`;
                else if (this.view === 'global_config') hash = '#/settings/general';
                else if (this.view === 'org_builder') hash = '#/settings/org';
                else if (this.view === 'users') hash = '#/settings/users';
                else if (this.view && this.view !== 'dashboard') hash = `#/${this.view}`;
                if (window.location.hash !== hash) {
                    window.location.hash = hash;
                }
            } catch(e) {}
        },
        parseHashRoute() {
            const raw = (window.location.hash || '').replace(/^#\/?/, '').trim();
            if (!raw || raw === 'overview' || raw === 'dashboard') {
                this.view = 'dashboard';
                return;
            }
            const parts = raw.split('/').filter(Boolean);
            const root = parts[0];
            const sub = parts[1] || null;
            if (root === 'rims') {
                this.view = 'inventory_module';
                if (sub) this.inventoryTab = sub;
            } else if (root === 'rpms') {
                if (sub === 'vendors') this.view = 'vendors_list';
                else if (sub === 'vendor-ledger') this.view = 'vendor_ledger';
                else this.view = 'procurement_module';
            } else if (root === 'sales') {
                this.view = 'sales_module';
                if (sub) this.salesTab = sub;
            } else if (root === 'finance') {
                this.view = 'accounting_module';
                if (sub) this.accountingTab = sub;
            } else if (root === 'contracting') {
                this.view = 'contracting_module';
                if (sub) this.contractingTab = sub;
            } else if (root === 'pos') {
                this.view = 'restaurant_pos_module';
                if (sub) this.posTab = sub;
            } else if (root === 'ecommerce') {
                this.view = 'ecommerce_module';
                if (sub) this.ecommerceTab = sub;
            } else if (root === 'settings') {
                if (sub === 'users') this.view = 'users';
                else if (sub === 'org') this.view = 'org_builder';
                else this.view = 'global_config';
            } else {
                this.view = root;
            }
        },

        // ⚡ Overview Quick Actions & Global Search Handlers
        handleNeedsAttentionAction(item) {
            if (item.type === 'receive_po' && item.id) {
                this.openReceiptModal(item.id);
            } else if (item.type === 'deliver_so' && item.id) {
                this.openDeliveryModal(item.id);
            } else if (item.type === 'create_po') {
                this.openModal('po');
            }
        },
        openRecentDocument(doc) {
            if (doc.docType === 'po' && doc.raw) {
                this.viewPODetails(doc.raw);
            } else if (doc.docType === 'so' && doc.raw) {
                this.editItem('salesorder', doc.raw);
            } else if (doc.docType === 'invoice') {
                this.navigateTo('accounting_module', 'invoices');
            } else if (doc.docType === 'payment') {
                this.navigateTo('accounting_module', 'payments');
            }
        },
        selectGlobalSearchResult(res) {
            this.showGlobalSearchResults = false;
            this.globalSearchQuery = '';
            if (res.type === 'page') {
                this.navigateTo(res.view, res.tab);
            } else if (res.type === 'material' && res.raw) {
                this.navigateTo('inventory_module', 'items');
                if (typeof this.editMaterial === 'function') this.editMaterial(res.raw);
                else this.editItem('material', res.raw);
            } else if (res.type === 'po' && res.raw) {
                this.viewPODetails(res.raw);
            } else if (res.type === 'so' && res.raw) {
                this.editItem('salesorder', res.raw);
            } else if (res.type === 'customer') {
                this.navigateTo('accounting_module', 'customers');
            }
        },

        // 🌓 Theme System (Dark / Light Mode)
        toggleTheme() {
            this.theme = this.theme === 'dark' ? 'light' : 'dark';
            try { localStorage.setItem('redivio_theme', this.theme); } catch(e) {}
            this.applyTheme();
        },
        applyTheme() {
            const isDark = this.theme !== 'light';
            if (isDark) {
                document.documentElement.classList.remove('theme-light');
                document.documentElement.classList.add('theme-dark');
                if (document.body) {
                    document.body.classList.remove('theme-light');
                    document.body.classList.add('theme-dark');
                }
            } else {
                document.documentElement.classList.remove('theme-dark');
                document.documentElement.classList.add('theme-light');
                if (document.body) {
                    document.body.classList.remove('theme-dark');
                    document.body.classList.add('theme-light');
                }
            }
        },

        setPOSMode(mode) {
            this.posMode = mode;
            localStorage.setItem('pos_mode', mode);
            if (mode === 'direct') {
                if (this.posOrderType === 'DINE_IN') {
                    this.posOrderType = 'TAKEAWAY';
                }
                if (['floor_layout', 'kitchen'].includes(this.posTab)) {
                    this.posTab = 'cashier';
                }
            }
        },
        async fetchFloorsAndTables() {
            try {
                this.loading = true;
                const [floorsRes, tablesRes] = await Promise.all([
                    fetch('/api/pos/floors/?opco=' + this.activeOpcoId),
                    fetch('/api/pos/tables/?opco=' + this.activeOpcoId)
                ]);
                if (floorsRes.ok) this.posFloors = await floorsRes.json();
                if (tablesRes.ok) this.posTables = await tablesRes.json();
                
                if (this.posFloors.length > 0 && !this.activeFloorId) {
                    this.activeFloorId = this.posFloors[0].id;
                }
            } catch (e) {
                console.error("Error fetching floors/tables:", e);
                this.showToast(this.isArabic ? "خطأ في تحميل الطوابق والترابيزات" : "Error loading floors/tables", "error");
            } finally {
                this.loading = false;
            }
        },

        selectFloor(floorId) {
            this.activeFloorId = floorId;
        },

        toggleLayoutEditMode() {
            this.isLayoutEditMode = !this.isLayoutEditMode;
            if (!this.isLayoutEditMode) {
                this.showToast(this.isArabic ? "تم حفظ تخطيط الصالة" : "Floor layout saved", "success");
            }
        },

        getChairStyle(index, total, shape) {
            // Distribute seats around the table shape
            const angle = (2 * Math.PI * index) / total - Math.PI / 2;
            const radius = shape === 'round' ? 52 : 55; // distance from center of table in px
            const x = Math.round(Math.cos(angle) * radius);
            const y = Math.round(Math.sin(angle) * radius);
            return {
                position: 'absolute',
                left: `calc(50% + ${x}px)`,
                top: `calc(50% + ${y}px)`,
                transform: 'translate(-50%, -50%)',
                width: '12px',
                height: '12px'
            };
        },

        startTableDrag(table, event) {
            if (!this.isLayoutEditMode) return;
            this.draggedTable = table;
            
            const rect = event.currentTarget.getBoundingClientRect();
            const parentRect = document.getElementById('layout-canvas').getBoundingClientRect();
            
            // Calculate mouse offset inside the table card
            this.dragOffset = {
                x: event.clientX - rect.left,
                y: event.clientY - rect.top
            };
            event.preventDefault();
        },

        dragTable(event) {
            if (!this.draggedTable) return;
            const canvas = document.getElementById('layout-canvas');
            const rect = canvas.getBoundingClientRect();
            
            // Calculate absolute position relative to canvas
            const x = event.clientX - rect.left - this.dragOffset.x;
            const y = event.clientY - rect.top - this.dragOffset.y;
            
            // Translate to percentage (0 to 100)
            let pctX = Math.round((x / rect.width) * 100);
            let pctY = Math.round((y / rect.height) * 100);
            
            // Clamp coordinates inside canvas boundaries
            pctX = Math.max(0, Math.min(90, pctX));
            pctY = Math.max(0, Math.min(88, pctY));
            
            this.draggedTable.position_x = pctX;
            this.draggedTable.position_y = pctY;
        },

        async endTableDrag() {
            if (!this.draggedTable) return;
            const table = this.draggedTable;
            this.draggedTable = null;
            
            // Save coordinates via API
            try {
                await fetch(`/api/pos/tables/${table.id}/`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({
                        position_x: table.position_x,
                        position_y: table.position_y
                    })
                });
            } catch (e) {
                console.error("Error saving drag coordinates:", e);
            }
        },

        handleTableClick(table) {
            if (this.isLayoutEditMode) {
                this.openTableModal(table);
            } else {
                this.openTableActions(table);
            }
        },

        openTableActions(table) {
            this.selectedLayoutTable = table;
            this.tableForm.current_guests = table.current_guests || 1;
            this.showTableActionModal = true;
        },

        async changeTableStatusAPI(tableId, status) {
            try {
                this.loading = true;
                const endpoint = status === 'available' ? 'release_table' : (status === 'cleaning' ? 'release_table' : 'assign_order');
                
                let res;
                if (status === 'available' || status === 'cleaning') {
                    res = await fetch(`/api/pos/tables/${tableId}/release_table/`, {
                        method: 'POST',
                        headers: { 'X-CSRFToken': this.getCookie('csrftoken') }
                    });
                } else {
                    res = await fetch(`/api/pos/tables/${tableId}/`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                        body: JSON.stringify({ status })
                    });
                }

                if (res.ok) {
                    if (status === 'cleaning') {
                        // explicitly keep table status as cleaning
                        await fetch(`/api/pos/tables/${tableId}/`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                            body: JSON.stringify({ status: 'cleaning' })
                        });
                    }
                    this.showToast(this.isArabic ? "تم تحديث حالة الترابيزة" : "Table status updated", "success");
                    this.showTableActionModal = false;
                    await this.fetchFloorsAndTables();
                }
            } catch (e) {
                console.error(e);
            } finally {
                this.loading = false;
            }
        },

        async startOrderFromLayout(table, guests) {
            try {
                this.loading = true;
                // Mark table as occupied in the DB
                const res = await fetch(`/api/pos/tables/${table.id}/`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({
                        status: 'occupied',
                        current_guests: guests
                    })
                });
                
                if (res.ok) {
                    this.posTableNumber = table.number;
                    this.posTableId = table.id;  // Track table ID for order linking
                    this.posGuestCount = guests;
                    this.posOrderType = 'DINE_IN';
                    this.posCart = [];
                    this.posTab = 'cashier';
                    this.showTableActionModal = false;
                    this.showToast(this.isArabic ? "بدء طلب محلي جديد" : "Dine-in order started", "success");
                    await this.fetchFloorsAndTables();
                }
            } catch (e) {
                console.error(e);
            } finally {
                this.loading = false;
            }
        },

        viewActiveTableOrder(table) {
            this.posTableNumber = table.number;
            this.posTableId = table.id;  // Track table ID for order linking
            this.posGuestCount = table.current_guests || 1;
            this.posOrderType = 'DINE_IN';

            // ✅ Load existing order items into cart so cashier can continue / checkout
            if (table.active_order_detail && table.active_order_detail.lines && table.active_order_detail.lines.length > 0) {
                this.posCart = table.active_order_detail.lines.map(line => ({
                    id: line.material,
                    name: line.material_name,
                    qty: line.qty,
                    price: parseFloat(line.unit_price),
                    subtotal: parseFloat(line.subtotal),
                    kitchen_notes: line.kitchen_notes || ''
                }));
                // Store the existing order ID so we update instead of creating new
                this.posExistingOrderId = table.active_order_detail.id;
            } else {
                this.posCart = [];
                this.posExistingOrderId = null;
            }

            this.posTab = 'cashier';
            this.showTableActionModal = false;
            this.showToast(this.isArabic ? "متابعة طلب الترابيزة" : "Viewing table order", "info");
        },

        recallTableOrder(table) {
            this.viewActiveTableOrder(table);
        },

        discardOrderEdits() {
            this.posCart = [];
            this.posTableNumber = '';
            this.posTableId = null;
            this.posExistingOrderId = null;
            this.posGuestCount = 1;
            this.posTab = 'floor_layout';
            this.showToast(this.isArabic ? "تم إلغاء تعديل الطلب" : "Order edit discarded", "info");
        },

        async payExistingOrder() {
            if (!this.posExistingOrderId) return;
            if (this.posCart.length === 0) {
                this.showToast(this.isArabic ? "الطلب فارغ!" : "Cart is empty!", "error");
                return;
            }

            try {
                this.loading = true;
                // 1. Save any pending changes to the dine-in order draft
                const saveRes = await fetch('/api/pos/orders/save_dine_in/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({
                        opco: this.activeOpcoId,
                        session: this.activePOSSession.id,
                        table_number: this.posTableNumber,
                        guest_count: this.posGuestCount,
                        existing_order_id: this.posExistingOrderId,
                        lines: this.posCart.map(i => ({
                            material: i.id,
                            qty: i.qty,
                            unit_price: parseFloat(i.price.toFixed(2)),
                            subtotal: parseFloat((i.price * i.qty).toFixed(2)),
                            kitchen_notes: i.kitchen_notes || ''
                        }))
                    })
                });

                if (!saveRes.ok) {
                    const err = await saveRes.json();
                    this.showToast(err.error || "Error saving order", "error");
                    return;
                }

                const order = await saveRes.json();
                const orderId = order.id;
                const subtotal = this.cartSubtotal;
                const tax = this.cartTax;
                const discountAmt = this.cartDiscountAmount;
                const netTotal = this.cartTotal;

                this.loading = false;

                // 2. شاشة الدفع الموحدة
                const payResult = await this.showPaymentDialog({
                    title: this.isArabic ? `طلب شيك — ترابيزة ${this.posTableNumber}` : `Bill — Table ${this.posTableNumber}`,
                    subtotal,
                    vatAmount: this.cartVAT,
                    serviceCharge: this.cartServiceCharge,
                    discountAmount: discountAmt,
                    promoLabel: this.posDiscount.promoCodeText || '',
                    orderType: 'DINE_IN'
                });

                if (!payResult) return;

                this.loading = true;
                // 3. Process payment with net total and discount info
                const payRes = await fetch(`/api/pos/orders/${orderId}/process_payment/`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({
                        payment_method: payResult.method,
                        discount_amount: discountAmt,
                        net_total: netTotal
                    })
                });

                if (payRes.ok) {
                    this.showToast(
                        this.isArabic ? `✅ تم الدفع! ترابيزة ${this.posTableNumber} — ${this.formatCurrency(netTotal)}` : `✅ Paid! Table ${this.posTableNumber} — ${this.formatCurrency(netTotal)}`,
                        "success"
                    );
                    this.printReceipt(order, this.posCart);
                    this.posCart = [];
                    this.clearDiscount();
                    this.posExistingOrderId = null;
                    this.posTableNumber = '';
                    this.posGuestCount = 1;
                    this.posTab = 'floor_layout';
                    this.refreshAllData();
                } else {
                    const err = await payRes.json();
                    this.showToast(err.error || "Payment Failed", "error");
                }
            } catch (e) {
                console.error("Pay Existing Order Error:", e);
                this.showToast("Network Error", "error");
            } finally {
                this.loading = false;
            }
        },

        onTerminalTableChange() {
            if (!this.posTableNumber) return;
            const table = this.posTables.find(t => t.number === this.posTableNumber);
            if (table) {
                // Adjust guest count if it exceeds seats capacity
                if (this.posGuestCount > table.seats_limit) {
                    this.posGuestCount = table.seats_limit;
                }
            }
        },

        getSelectedTableOccupancyWarning() {
            if (this.posOrderType !== 'DINE_IN' || !this.posTableNumber) return '';
            const table = this.posTables.find(t => t.number === this.posTableNumber);
            if (table && this.posGuestCount > table.seats_limit) {
                return this.isArabic 
                    ? `تنبيه: عدد الأفراد يتجاوز سعة الترابيزة (${table.seats_limit} كراسي)!` 
                    : `Warning: Guests count exceeds table capacity (${table.seats_limit} seats)!`;
            }
            return '';
        },

        openFloorModal(floorId = null) {
            if (floorId) {
                const floor = this.posFloors.find(f => f.id === floorId);
                this.floorForm = {
                    id: floor.id,
                    name: floor.name,
                    number: floor.number
                };
            } else {
                this.floorForm = {
                    id: null,
                    name: '',
                    number: this.posFloors.length + 1
                };
            }
            this.showFloorModal = true;
        },

        async saveFloor() {
            if (!this.floorForm.name) {
                this.showToast(this.isArabic ? "اسم الدور مطلوب" : "Floor name is required", "error");
                return;
            }
            
            try {
                this.loading = true;
                const method = this.floorForm.id ? 'PUT' : 'POST';
                const url = this.floorForm.id ? `/api/pos/floors/${this.floorForm.id}/` : '/api/pos/floors/';
                
                const res = await fetch(url, {
                    method,
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({
                        opco: this.activeOpcoId,
                        name: this.floorForm.name,
                        number: this.floorForm.number
                    })
                });

                if (res.ok) {
                    this.showToast(this.isArabic ? "تم حفظ بيانات الدور" : "Floor details saved", "success");
                    this.showFloorModal = false;
                    await this.fetchFloorsAndTables();
                }
            } catch (e) {
                console.error(e);
            } finally {
                this.loading = false;
            }
        },

        async deleteFloor(floorId) {
            const { isConfirmed } = await Swal.fire({
                title: this.isArabic ? 'هل أنت متأكد؟' : 'Are you sure?',
                text: this.isArabic ? 'سيتم حذف الدور وجميع الترابيزات الملحقة به!' : 'This will delete the floor and all its tables!',
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: this.isArabic ? 'نعم، احذف' : 'Yes, delete',
                cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel'
            });

            if (!isConfirmed) return;

            try {
                this.loading = true;
                const res = await fetch(`/api/pos/floors/${floorId}/`, {
                    method: 'DELETE',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') }
                });

                if (res.ok) {
                    this.showToast(this.isArabic ? "تم حذف الدور بنجاح" : "Floor deleted successfully", "success");
                    this.activeFloorId = null;
                    await this.fetchFloorsAndTables();
                }
            } catch (e) {
                console.error(e);
            } finally {
                this.loading = false;
            }
        },

        openTableModal(table = null) {
            if (table) {
                this.tableForm = {
                    id: table.id,
                    number: table.number,
                    seats_limit: table.seats_limit,
                    shape: table.shape,
                    position_x: table.position_x,
                    position_y: table.position_y
                };
            } else {
                this.tableForm = {
                    id: null,
                    number: '',
                    seats_limit: 4,
                    shape: 'square',
                    position_x: 50,
                    position_y: 50
                };
            }
            this.showTableModal = true;
        },

        async saveTable() {
            if (!this.tableForm.number) {
                this.showToast(this.isArabic ? "رقم الترابيزة مطلوب" : "Table number is required", "error");
                return;
            }
            
            try {
                this.loading = true;
                const method = this.tableForm.id ? 'PUT' : 'POST';
                const url = this.tableForm.id ? `/api/pos/tables/${this.tableForm.id}/` : '/api/pos/tables/';
                
                const res = await fetch(url, {
                    method,
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({
                        opco: this.activeOpcoId,
                        floor: this.activeFloorId,
                        number: this.tableForm.number,
                        seats_limit: this.tableForm.seats_limit,
                        shape: this.tableForm.shape,
                        position_x: this.tableForm.position_x,
                        position_y: this.tableForm.position_y
                    })
                });

                if (res.ok) {
                    this.showToast(this.isArabic ? "تم حفظ الترابيزة بنجاح" : "Table saved successfully", "success");
                    this.showTableModal = false;
                    await this.fetchFloorsAndTables();
                }
            } catch (e) {
                console.error(e);
            } finally {
                this.loading = false;
            }
        },

        async deleteTable(tableId) {
            const { isConfirmed } = await Swal.fire({
                title: this.isArabic ? 'هل أنت متأكد؟' : 'Are you sure?',
                text: this.isArabic ? 'هل تريد حذف هذه الترابيزة؟' : 'Do you want to delete this table?',
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: this.isArabic ? 'نعم، احذف' : 'Yes, delete',
                cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel'
            });

            if (!isConfirmed) return;

            try {
                this.loading = true;
                const res = await fetch(`/api/pos/tables/${tableId}/`, {
                    method: 'DELETE',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') }
                });

                if (res.ok) {
                    this.showToast(this.isArabic ? "تم حذف الترابيزة" : "Table deleted", "success");
                    this.showTableModal = false;
                    this.showTableActionModal = false;
                    await this.fetchFloorsAndTables();
                }
            } catch (e) {
                console.error(e);
            } finally {
                this.loading = false;
            }
        },

        isDeliveryService(item) {
            return item && (
                item.sku === 'DELIVERY' || 
                (item.sku && item.sku.toLowerCase() === 'delivery') ||
                (item.name && item.name.toLowerCase().includes('delivery')) || 
                (item.name && item.name.includes('توصيل'))
            );
        },

        isItemOutofStock(item) {
            if (this.isDeliveryService(item)) return false;

            if (!item.recipe_lines || item.recipe_lines.length === 0) {
                return parseFloat(item.on_hand || 0) <= 0;
            }
            const unavailable = item.recipe_lines.filter(ing => parseFloat(ing.on_hand || 0) <= 0);
            return unavailable.length === item.recipe_lines.length;
        },

        hasMissingIngredients(item) {
            if (!item.recipe_lines || item.recipe_lines.length === 0) return false;
            const unavailable = item.recipe_lines.filter(ing => parseFloat(ing.on_hand || 0) <= 0);
            return unavailable.length > 0 && unavailable.length < item.recipe_lines.length;
        },

        getMissingIngredientsList(item) {
            if (!item.recipe_lines || item.recipe_lines.length === 0) return [];
            return item.recipe_lines.filter(ing => parseFloat(ing.on_hand || 0) <= 0).map(ing => ing.ingredient_name);
        },

        addToCart(item) {
            // 🚀 إذا كان الصنف رئيساً وله متغيرات، افتح النافذة المنبثقة لاختيار المتغير بدلاً من إضافته مباشرة
            if (item.has_variants || (item.variants && item.variants.length > 0)) {
                this.selectedPosItemForVariants = item;
                this.showPosVariantModal = true;
                return;
            }

            // Check BOM ingredients stock availability
            let autoNotes = '';
            if (item.recipe_lines && item.recipe_lines.length > 0) {
                const unavailable = item.recipe_lines.filter(ing => parseFloat(ing.on_hand || 0) <= 0);
                if (unavailable.length === item.recipe_lines.length) {
                    this.showToast(this.isArabic ? "عفواً، هذا الصنف غير متاح مؤقتاً لنفاد جميع المكونات" : "Sorry, this item is temporarily unavailable (all ingredients out of stock)", "error");
                    return;
                }
                if (unavailable.length > 0) {
                    autoNotes = this.isArabic 
                        ? `بدون: ${unavailable.map(ing => ing.ingredient_name).join('، ')}` 
                        : `Without: ${unavailable.map(ing => ing.ingredient_name).join(', ')}`;
                }
            }

            const isDeliveryService = item.sku === 'DELIVERY' || 
                                     (item.sku && item.sku.toLowerCase() === 'delivery') ||
                                     (item.name && item.name.toLowerCase().includes('delivery')) || 
                                     (item.name && item.name.includes('توصيل'));
            const price = parseFloat(item.sales_price || item.standard_price || 0);
            const onHand = isDeliveryService ? 999999 : parseFloat(item.on_hand || 0);
            const hasNoBOM = !item.recipe_lines || item.recipe_lines.length === 0;

            const existing = this.posCart.find(i => i.id === item.id);
            if (existing) {
                if (hasNoBOM && existing.qty + 1 > onHand) {
                    this.showToast(this.isArabic ? `عفواً، الرصيد المتاح ${onHand} فقط` : `Sorry, only ${onHand} available in stock`, "error");
                    return;
                }
                existing.qty++;
                if (autoNotes && !existing.kitchen_notes) {
                    existing.kitchen_notes = autoNotes;
                }
            } else {
                if (hasNoBOM && onHand <= 0) {
                    this.showToast(this.isArabic ? "عفواً، الصنف غير متوفر في المخزن" : "Sorry, item is out of stock", "error");
                    return;
                }
                const displayName = item.variant_name 
                    ? `${this.selectedPosItemForVariants ? this.selectedPosItemForVariants.name : item.name} (${item.variant_name})`
                    : item.name;
                this.posCart.push({
                    id: item.id,
                    sku: item.sku,
                    name: displayName,
                    price: price,
                    tax_rate: (item.tax_rate !== undefined && item.tax_rate !== null && item.tax_rate !== '') ? parseFloat(item.tax_rate) : 14,
                    qty: 1,
                    on_hand: onHand,
                    has_no_bom: hasNoBOM,
                    kitchen_notes: autoNotes
                });
            }
            this.posSelectedCartIndex = this.posCart.findIndex(i => i.id === item.id);
            this.posNumpadBuffer = '';
            this.posShowNumpad = true;
        },

        handleNumpadInput(val) {
            if (this.posSelectedCartIndex === null || this.posSelectedCartIndex >= this.posCart.length) return;
            const item = this.posCart[this.posSelectedCartIndex];
            
            let currentBuffer = this.posNumpadBuffer;
            if (val === 'BS') {
                currentBuffer = currentBuffer.slice(0, -1);
            } else if (val === 'C') {
                currentBuffer = '';
            } else if (val === '.') {
                if (!currentBuffer.includes('.')) currentBuffer += '.';
            } else {
                if (currentBuffer.length < 5) currentBuffer += val;
            }
            
            const newQty = parseFloat(currentBuffer) || 0;
            
            // 🚀 Stock Validation
            if (item.has_no_bom && newQty > item.on_hand) {
                this.showToast(this.isArabic ? `عفواً، أقصى كمية متاحة هي ${item.on_hand}` : `Max available stock is ${item.on_hand}`, "error");
                return;
            }

            this.posNumpadBuffer = currentBuffer;
            if (newQty > 0) {
                item.qty = newQty;
            } else if (this.posNumpadBuffer === '') {
                item.qty = 1;
            }
        },

        async editItemNotes(idx) {
            const line = this.posCart[idx];
            const { value: notes } = await Swal.fire({
                title: this.isArabic ? 'ملاحظات الطلب' : 'Item Notes',
                input: 'textarea',
                inputValue: line.kitchen_notes || '',
                inputPlaceholder: this.isArabic ? 'مثلاً: بدون بصل، فلفل زيادة...' : 'e.g. No onions, extra spicy...',
                showCancelButton: true,
                confirmButtonText: this.isArabic ? 'حفظ' : 'Save',
                cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel'
            });
            if (notes !== undefined) {
                line.kitchen_notes = notes;
                this.showToast(this.isArabic ? "تم حفظ الملاحظات" : "Notes saved", "success");
            }
        },

        // ==================== 🏷️ DISCOUNT METHODS ====================
        clearDiscount() {
            this.posDiscount = { type: 'none', value: 0, amount: 0, promoCodeText: '', approvedBy: '' };
        },

        async applyManualDiscount() {
            if (this.posCart.length === 0) {
                this.showToast(this.isArabic ? "الكارت فارغ!" : "Cart is empty!", "error");
                return;
            }

            // 🔐 التحقق من صلاحية المدير
            const managerUser = this.companyUsers.find(u =>
                ['administrator', 'admin', 'manager'].includes((u.role || '').toLowerCase())
            );
            if (!managerUser) {
                this.showToast(this.isArabic ? "لا يوجد مدير مسجل في النظام" : "No manager found", "error");
                return;
            }

            const { value: pin } = await Swal.fire({
                title: this.isArabic ? '🔐 صلاحية المدير مطلوبة' : '🔐 Manager Authorization',
                html: `<div style="text-align:right;direction:rtl;margin-bottom:8px;font-size:13px;color:#64748b;">${this.isArabic ? 'أدخل كلمة مرور المدير لتطبيق الخصم:' : 'Enter manager password to apply discount:'}</div>`,
                input: 'password',
                inputPlaceholder: '********',
                showCancelButton: true,
                confirmButtonText: this.isArabic ? 'تحقق' : 'Verify',
                cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel',
                confirmButtonColor: '#6366f1',
            });

            if (!pin) return;

            // التحقق من كلمة المرور
            try {
                this.loading = true;
                const verifyRes = await fetch('/api/company-users/verify_password/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({ user_id: managerUser.id, password: pin })
                });
                if (!verifyRes.ok) {
                    this.showToast(this.isArabic ? "كلمة مرور المدير غير صحيحة" : "Invalid manager password", "error");
                    return;
                }
            } catch (e) {
                this.showToast("Connection error", "error");
                return;
            } finally {
                this.loading = false;
            }

            // إدخال الخصم
            const { value: formValues } = await Swal.fire({
                title: this.isArabic ? '🏷️ تطبيق خصم يدوي' : '🏷️ Apply Manual Discount',
                html: `
                    <div style="text-align:right;direction:rtl;" class="space-y-4">
                        <div style="margin-bottom:12px;">
                            <label style="font-weight:bold;font-size:12px;color:#64748b;display:block;margin-bottom:5px;">${this.isArabic ? 'نوع الخصم' : 'Discount Type'}</label>
                            <select id="swal-discount-type" class="swal2-input" style="margin:0;width:100%;">
                                <option value="percentage">${this.isArabic ? 'نسبة مئوية (%)' : 'Percentage (%)'}</option>
                                <option value="fixed">${this.isArabic ? 'قيمة ثابتة (جنيه)' : 'Fixed Amount'}</option>
                            </select>
                        </div>
                        <div>
                            <label style="font-weight:bold;font-size:12px;color:#64748b;display:block;margin-bottom:5px;">${this.isArabic ? 'قيمة الخصم' : 'Discount Value'}</label>
                            <input id="swal-discount-value" class="swal2-input" type="number" min="0" step="0.01" placeholder="0" style="margin:0;width:100%;">
                        </div>
                    </div>
                `,
                showCancelButton: true,
                confirmButtonText: this.isArabic ? 'تطبيق الخصم' : 'Apply Discount',
                cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel',
                confirmButtonColor: '#10b981',
                preConfirm: () => {
                    const dtype = document.getElementById('swal-discount-type').value;
                    const dval = parseFloat(document.getElementById('swal-discount-value').value || 0);
                    if (!dval || dval <= 0) { Swal.showValidationMessage(this.isArabic ? 'أدخل قيمة خصم صحيحة' : 'Enter a valid discount value'); return false; }
                    if (dtype === 'percentage' && dval > 100) { Swal.showValidationMessage(this.isArabic ? 'النسبة لا تتجاوز 100%' : 'Percentage cannot exceed 100%'); return false; }
                    return { type: dtype, value: dval };
                }
            });

            if (!formValues) return;

            this.posDiscount = {
                type: formValues.type,
                value: formValues.value,
                amount: this.cartDiscountAmount,
                promoCodeText: '',
                approvedBy: managerUser.user_details?.email || 'Manager'
            };
            this.showToast(
                this.isArabic
                    ? `✅ تم تطبيق خصم ${formValues.type === 'percentage' ? formValues.value + '%' : this.formatCurrency(formValues.value)}`
                    : `✅ Discount applied: ${formValues.type === 'percentage' ? formValues.value + '%' : this.formatCurrency(formValues.value)}`,
                "success"
            );
        },

        async applyPromoCode() {
            if (this.posCart.length === 0) {
                this.showToast(this.isArabic ? "الكارت فارغ!" : "Cart is empty!", "error");
                return;
            }
            const { value: code } = await Swal.fire({
                title: this.isArabic ? '🎟️ كود العرض' : '🎟️ Promo Code',
                input: 'text',
                inputPlaceholder: this.isArabic ? 'أدخل كود العرض...' : 'Enter promo code...',
                showCancelButton: true,
                confirmButtonText: this.isArabic ? 'تطبيق' : 'Apply',
                cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel',
                inputAttributes: { style: 'text-transform: uppercase;' }
            });
            if (!code) return;

            try {
                this.loading = true;
                const subtotalPlusTax = Math.round((this.cartSubtotal + this.cartTax) * 100) / 100;
                const res = await fetch('/api/pos/promos/validate_code/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({ opco: this.activeOpcoId, code: code.trim().toUpperCase(), order_total: subtotalPlusTax })
                });
                const data = await res.json();
                if (!res.ok) {
                    this.showToast(data.error || (this.isArabic ? "كود غير صحيح" : "Invalid code"), "error");
                    return;
                }
                this.posDiscount = {
                    type: data.discount_type,
                    value: data.discount_value,
                    amount: data.discount_amount,
                    promoCodeText: data.code,
                    approvedBy: `Promo: ${data.code}`
                };
                this.showToast(
                    `✅ ${data.description || data.code} — ${this.formatCurrency(data.discount_amount)} ${this.isArabic ? 'خصم' : 'discount'}`,
                    "success"
                );
            } catch (e) {
                this.showToast("Error validating promo code", "error");
            } finally {
                this.loading = false;
            }
        },
        // ==================== END DISCOUNT METHODS ====================

        // ===================================================================
        // 💳 showPaymentDialog — شاشة دفع موحدة وجميلة لكل أنواع الطلبات
        // ===================================================================
        async showPaymentDialog({ title, subtotal, vatAmount, serviceCharge, tax, discountAmount = 0, promoLabel = '', orderType = 'TAKEAWAY' }) {
            // دعم التوافق مع الاستدعاءات القديمة اللي بتبعت tax واحدة
            const vat  = vatAmount  !== undefined ? vatAmount  : Math.round(subtotal * 0.15 * 100) / 100;
            const sc   = serviceCharge !== undefined ? serviceCharge : Math.round(subtotal * 0.12 * 100) / 100;
            const netTotal = Math.max(0, subtotal + vat + sc - discountAmount);
            const isAr = this.isArabic;
            const fc = (v) => this.formatCurrency(v);

            // HTML ملخص المبالغ
            const summaryHtml = `
                <div style="background:linear-gradient(135deg,#0f172a,#1e293b);border-radius:18px;padding:20px;margin-bottom:20px;text-align:${isAr?'right':'left'};direction:${isAr?'rtl':'ltr'}">
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <span style="font-size:12px;color:#94a3b8;font-weight:700;">${isAr?'المجموع الفرعي':'Subtotal'}</span>
                        <span style="font-size:14px;color:#e2e8f0;font-family:monospace;font-weight:700;">${fc(subtotal)}</span>
                    </div>
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                        <span style="font-size:12px;color:#94a3b8;font-weight:700;">${isAr?'ضريبة القيمة المضافة':'VAT'}</span>
                        <span style="font-size:14px;color:#e2e8f0;font-family:monospace;font-weight:700;">${fc(vat)}</span>
                    </div>
                    ${sc > 0 ? `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:${discountAmount > 0 ? '8px' : '14px'}">
                        <span style="font-size:12px;color:#94a3b8;font-weight:700;">${isAr?'رسوم خدمة (12%)':'Service Charge (12%)'}</span>
                        <span style="font-size:14px;color:#e2e8f0;font-family:monospace;font-weight:700;">${fc(sc)}</span>
                    </div>` : ''}
                    ${discountAmount > 0 ? `
                    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
                        <span style="font-size:12px;color:#fbbf24;font-weight:700;">🏷️ ${promoLabel || (isAr?'خصم':'Discount')}</span>
                        <span style="font-size:14px;color:#fbbf24;font-family:monospace;font-weight:700;">- ${fc(discountAmount)}</span>
                    </div>` : ''}
                    <div style="border-top:1px solid #334155;padding-top:14px;display:flex;justify-content:space-between;align-items:center;">
                        <span style="font-size:13px;color:#fff;font-weight:900;text-transform:uppercase;letter-spacing:2px;">${isAr?'الإجمالي الصافي':'NET TOTAL'}</span>
                        <span style="font-size:32px;color:#10b981;font-family:monospace;font-weight:900;line-height:1;">${fc(netTotal)}</span>
                    </div>
                </div>`;

            // Style for payment methods buttons dynamic states
            const styleHtml = `
                <style>
                    .pay-method-btn {
                        padding: 14px 6px !important;
                        border: 2px solid #e2e8f0 !important;
                        border-radius: 14px !important;
                        background: #f8fafc !important;
                        color: #475569 !important;
                        font-weight: 900 !important;
                        font-size: 12px !important;
                        cursor: pointer !important;
                        transition: all .2s !important;
                        display: flex !important;
                        flex-direction: column !important;
                        align-items: center !important;
                        gap: 4px !important;
                    }
                    .pay-method-btn:hover {
                        border-color: #cbd5e1 !important;
                        background: #f1f5f9 !important;
                    }
                    .pay-method-btn.active[data-method="cash"] {
                        border-color: #10b981 !important;
                        background: #e6f4ea !important;
                        color: #10b981 !important;
                    }
                    .pay-method-btn.active[data-method="instapay"] {
                        border-color: #6366f1 !important;
                        background: #e0e7ff !important;
                        color: #6366f1 !important;
                    }
                    .pay-method-btn.active[data-method="credit"] {
                        border-color: #f59e0b !important;
                        background: #fef3c7 !important;
                        color: #d97706 !important;
                    }
                </style>
            `;

            // HTML طرق الدفع كـ cards
            const methodsHtml = `
                <div style="margin-bottom:16px;${isAr?'direction:rtl;text-align:right':''}">
                    <div style="font-size:11px;color:#64748b;font-weight:700;margin-bottom:10px;">${isAr?'اختر طريقة الدفع:':'Select payment method:'}</div>
                    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;" id="pay-method-grid">
                        <button type="button" data-method="cash"
                            onclick="document.querySelectorAll('.pay-method-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');window._selectedPayMethod='cash';"
                            class="pay-method-btn active">
                            <span style="font-size:20px;">💵</span>
                            <span>${isAr?'نقداً':'Cash'}</span>
                        </button>
                        <button type="button" data-method="instapay"
                            onclick="document.querySelectorAll('.pay-method-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');window._selectedPayMethod='instapay';"
                            class="pay-method-btn">
                            <span style="font-size:20px;">📱</span>
                            <span>InstaPay</span>
                        </button>
                        <button type="button" data-method="credit"
                            onclick="document.querySelectorAll('.pay-method-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');window._selectedPayMethod='credit';"
                            class="pay-method-btn">
                            <span style="font-size:20px;">📋</span>
                            <span>${isAr?'آجل':'Credit'}</span>
                        </button>
                    </div>
                </div>`;

            // فورم بيانات عميل التوصيل مع الداتا ليست
            const deliveryHtml = orderType === 'DELIVERY' ? `
                <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:14px;padding:16px;margin-top:16px;${isAr?'direction:rtl;text-align:right':''}">
                    <div style="font-size:12px;color:#c2410c;font-weight:900;margin-bottom:12px;">🚚 ${isAr?'بيانات التوصيل (مطلوبة)':'Delivery Info (Required)'}</div>
                    <input id="del-name" list="customer-list" placeholder="${isAr?'اسم العميل *':'Customer Name *'}" value="${this.posDeliveryCustomer.name || ''}"
                        style="width:100%;padding:10px 12px;border:1.5px solid #fed7aa;border-radius:10px;font-size:13px;margin-bottom:8px;box-sizing:border-box;${isAr?'direction:rtl;text-align:right':''}">
                    <datalist id="customer-list"></datalist>
                    
                    <input id="del-phone" list="customer-phone-list" placeholder="${isAr?'رقم التليفون *':'Phone Number *'}" value="${this.posDeliveryCustomer.phone || ''}" type="tel"
                        style="width:100%;padding:10px 12px;border:1.5px solid #fed7aa;border-radius:10px;font-size:13px;margin-bottom:8px;box-sizing:border-box;${isAr?'direction:rtl;text-align:right':''}">
                    <datalist id="customer-phone-list"></datalist>
                    
                    <input id="del-address" placeholder="${isAr?'العنوان *':'Address *'}" value="${this.posDeliveryCustomer.address || ''}"
                        style="width:100%;padding:10px 12px;border:1.5px solid #fed7aa;border-radius:10px;font-size:13px;margin-bottom:8px;box-sizing:border-box;${isAr?'direction:rtl;text-align:right':''}">
                    
                    <input id="del-notes" placeholder="${isAr?'ملاحظات (اختياري)':'Notes (optional)'}" value="${this.posDeliveryCustomer.notes || ''}"
                        style="width:100%;padding:10px 12px;border:1.5px solid #fed7aa;border-radius:10px;font-size:13px;box-sizing:border-box;${isAr?'direction:rtl;text-align:right':''}">
                </div>` : '';

            // إعداد window._selectedPayMethod
            window._selectedPayMethod = 'cash';

            const result = await Swal.fire({
                title: `<span style="font-size:16px;font-weight:900;">${title}</span>`,
                html: styleHtml + summaryHtml + methodsHtml + deliveryHtml,
                showCancelButton: true,
                confirmButtonText: `<i class="fas fa-check-circle"></i> ${isAr ? '✅ تأكيد الدفع' : '✅ Confirm Payment'}`,
                cancelButtonText: isAr ? 'إلغاء' : 'Cancel',
                confirmButtonColor: '#10b981',
                cancelButtonColor: '#64748b',
                width: 480,
                customClass: { popup: 'swal-payment-popup' },
                didOpen: () => {
                    if (orderType === 'DELIVERY') {
                        const nameInput = document.getElementById('del-name');
                        const phoneInput = document.getElementById('del-phone');
                        const addrInput = document.getElementById('del-address');
                        
                        let currentMatches = [];
                        
                        const updateDatalists = async (query) => {
                            if (query.trim().length < 3) return;
                            try {
                                const res = await fetch(`/api/customers/?opco=${this.activeOpcoId}&search=${encodeURIComponent(query)}`);
                                if (res.ok) {
                                    currentMatches = await res.json();
                                    
                                    // Update name datalist
                                    const datalist = document.getElementById('customer-list');
                                    if (datalist) {
                                        datalist.innerHTML = currentMatches.map(c => {
                                            const label = `${c.phone || ''} - ${c.address || ''}`.trim();
                                            return `<option value="${c.name}">${label}</option>`;
                                        }).join('');
                                    }
                                    
                                    // Update phone datalist
                                    const phoneDatalist = document.getElementById('customer-phone-list');
                                    if (phoneDatalist) {
                                        phoneDatalist.innerHTML = currentMatches.map(c => {
                                            const label = `${c.name || ''} - ${c.address || ''}`.trim();
                                            return `<option value="${c.phone}">${label}</option>`;
                                        }).join('');
                                    }
                                }
                            } catch (err) {
                                console.error("Error fetching customer info:", err);
                            }
                        };
                        
                        if (nameInput) {
                            nameInput.addEventListener('input', async (e) => {
                                const val = e.target.value;
                                await updateDatalists(val);
                                
                                // Auto-fill if exact match is selected
                                const match = currentMatches.find(c => c.name === val.trim());
                                if (match) {
                                    if (phoneInput) phoneInput.value = match.phone || '';
                                    if (addrInput) addrInput.value = match.address || '';
                                }
                            });
                        }
                        
                        if (phoneInput) {
                            phoneInput.addEventListener('input', async (e) => {
                                const val = e.target.value;
                                await updateDatalists(val);
                                
                                // Auto-fill if exact match is selected
                                const match = currentMatches.find(c => c.phone === val.trim());
                                if (match) {
                                    if (nameInput) nameInput.value = match.name || '';
                                    if (addrInput) addrInput.value = match.address || '';
                                }
                            });
                        }
                    }
                },
                preConfirm: () => {
                    const method = window._selectedPayMethod || 'cash';
                    if (orderType === 'DELIVERY') {
                        const name = document.getElementById('del-name')?.value?.trim();
                        const phone = document.getElementById('del-phone')?.value?.trim();
                        const address = document.getElementById('del-address')?.value?.trim();
                        const notes = document.getElementById('del-notes')?.value?.trim();
                        if (!name) { Swal.showValidationMessage(isAr ? 'اسم العميل مطلوب' : 'Customer name is required'); return false; }
                        if (!phone) { Swal.showValidationMessage(isAr ? 'رقم التليفون مطلوب' : 'Phone number is required'); return false; }
                        if (!address) { Swal.showValidationMessage(isAr ? 'العنوان مطلوب' : 'Address is required'); return false; }
                        return { method, deliveryInfo: { name, phone, address, notes } };
                    }
                    return { method };
                }
            });

            if (!result.isConfirmed) return null;
            // حفظ بيانات التوصيل في الـ state
            if (result.value?.deliveryInfo) {
                this.posDeliveryCustomer = { ...result.value.deliveryInfo };
            }
            return result.value; // { method, deliveryInfo? }
        },

        selectCartItem(index) {
            this.posSelectedCartIndex = index;
            this.posNumpadBuffer = '';
            this.posShowNumpad = true;
        },
        updateCartQty(idx, delta) {
            const item = this.posCart[idx];
            
            // 🚀 Stock Validation for increment
            if (delta > 0 && item.has_no_bom && item.qty + delta > item.on_hand) {
                this.showToast(this.isArabic ? `عفواً، الرصيد المتاح ${item.on_hand} فقط` : `Sorry, only ${item.on_hand} available in stock`, "error");
                return;
            }

            item.qty += delta;
            if (item.qty <= 0) {
                this.posCart.splice(idx, 1);
                if (this.posSelectedCartIndex === idx) this.posSelectedCartIndex = null;
            }
        },
        // 🍽️ DINE-IN: Save order as draft & send to kitchen (no payment yet)
        async sendDineInToKitchen() {
            if (!this.activePOSSession) {
                this.showToast(this.isArabic ? "برجاء فتح وردية أولاً!" : "Please start a session first!", "error");
                return;
            }
            if (this.posCart.length === 0) {
                this.showToast(this.isArabic ? "الطلب فارغ!" : "Cart is empty!", "error");
                return;
            }
            if (!this.posTableNumber) {
                this.showToast(this.isArabic ? "اختر ترابيزة أولاً!" : "Please select a table first!", "error");
                return;
            }

            try {
                this.loading = true;
                const res = await fetch('/api/pos/orders/save_dine_in/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({
                        opco: this.activeOpcoId,
                        session: this.activePOSSession.id,
                        table_number: this.posTableNumber,
                        guest_count: this.posGuestCount,
                        existing_order_id: this.posExistingOrderId || null,
                        lines: this.posCart.map(i => ({
                            material: i.id,
                            qty: i.qty,
                            unit_price: parseFloat(i.price.toFixed(2)),
                            subtotal: parseFloat((i.price * i.qty).toFixed(2)),
                            kitchen_notes: i.kitchen_notes || ''
                        }))
                    })
                });

                if (res.ok) {
                    const order = await res.json();
                    this.posExistingOrderId = order.id;  // Track for future updates
                    this.showToast(
                        this.isArabic ? `✅ تم إرسال الطلب للمطبخ! الطاولة ${this.posTableNumber}` : `✅ Order sent to kitchen! Table ${this.posTableNumber}`,
                        "success"
                    );
                    // Clear cart and go back to floor view
                    this.posCart = [];
                    this.posExistingOrderId = null;
                    this.posTableNumber = '';
                    this.posGuestCount = 1;
                    this.posTab = 'floor_layout';
                    await this.fetchFloorsAndTables();
                } else {
                    const err = await res.json();
                    this.showToast(err.error || "Error saving order", "error");
                }
            } catch (e) {
                console.error("Send to Kitchen Error:", e);
                this.showToast("Network Error", "error");
            } finally {
                this.loading = false;
            }
        },

        // 💳 REQUEST BILL: Pay existing Dine-In draft order from Floor Layout
        async requestTableBill(table) {
            if (!table.active_order_detail) {
                this.showToast(this.isArabic ? "لا يوجد طلب مرتبط بهذه الترابيزة" : "No order linked to this table", "error");
                return;
            }

            const orderId = table.active_order_detail.id;
            const orderTotal = parseFloat(table.active_order_total || 0);
            // للترابيزات: الـ total_amount المخزون يمثّل الإجمالي الكلي (subtotal+VAT+SC)
            // نستخرج الـ subtotal بقسمة الإجمالي على (1 + 0.15 + 0.12)
            const grossTotal = orderTotal;
            const storedSubtotal = Math.round(grossTotal / 1.27 * 100) / 100;
            const storedVAT = Math.round(storedSubtotal * 0.15 * 100) / 100;
            const storedSC  = Math.round(storedSubtotal * 0.12 * 100) / 100;

            const payResult = await this.showPaymentDialog({
                title: this.isArabic ? `شيك الحساب — ترابيزة ${table.number}` : `Bill — Table ${table.number}`,
                subtotal: storedSubtotal,
                vatAmount: storedVAT,
                serviceCharge: storedSC,
                discountAmount: discountAmt,
                promoLabel: table.active_order_detail.promo_code_text || '',
                orderType: 'DINE_IN'
            });

            if (!payResult) return;

            try {
                this.loading = true;
                const netTotal = Math.max(0, orderTotal - discountAmt);
                const payRes = await fetch(`/api/pos/orders/${orderId}/process_payment/`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({ payment_method: payResult.method, net_total: netTotal })
                });

                if (payRes.ok) {
                    this.showToast(
                        this.isArabic ? `✅ تم الدفع! ترابيزة ${table.number} — ${this.formatCurrency(netTotal)}` : `✅ Paid! Table ${table.number} — ${this.formatCurrency(netTotal)}`,
                        "success"
                    );
                    if (table.active_order_detail) {
                        this.printReceipt(table.active_order_detail, table.active_order_detail.lines);
                    }
                    this.showTableActionModal = false;
                    this.refreshAllData();
                } else {
                    const err = await payRes.json();
                    this.showToast(err.error || "Payment Failed", "error");
                }
            } catch (e) {
                console.error("Request Bill Error:", e);
                this.showToast("Network Error", "error");
            } finally {
                this.loading = false;
            }
        },

        async checkoutOrder() {
            if (!this.activePOSSession) {
                this.showToast(this.isArabic ? "برجاء فتح وردية أولاً!" : "Please start a session first!", "error");
                return;
            }
            if (this.posCart.length === 0) {
                this.showToast(this.isArabic ? "العربة فارغة!" : "Cart is empty!", "error");
                return;
            }

            // 💳 شاشة الدفع الموحدة
            const orderTypeLabel = {
                'TAKEAWAY': this.isArabic ? 'تيك اواي' : 'Takeaway',
                'DELIVERY': this.isArabic ? 'توصيل' : 'Delivery',
                'DINE_IN':  this.isArabic ? 'محلي' : 'Dine-In',
            }[this.posOrderType] || this.posOrderType;

            const payResult = await this.showPaymentDialog({
                title: this.isArabic ? `تأكيد الطلب — ${orderTypeLabel}` : `Confirm Order — ${orderTypeLabel}`,
                subtotal: this.cartSubtotal,
                vatAmount: this.cartVAT,
                serviceCharge: this.cartServiceCharge,
                discountAmount: this.cartDiscountAmount,
                promoLabel: this.posDiscount.promoCodeText || '',
                orderType: this.posOrderType
            });

            if (!payResult) return;
            this.posPaymentMethod = payResult.method;

            try {
                this.loading = true;
                const res = await fetch('/api/pos/orders/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({
                        opco: this.activeOpcoId,
                        session: this.activePOSSession.id,
                        order_type: this.posOrderType,
                        payment_method: this.posPaymentMethod,
                        table_number: this.posTableNumber,
                        guest_count: this.posGuestCount,
                        total_amount: parseFloat(this.cartTotal.toFixed(2)),
                        discount_type: this.posDiscount.type,
                        discount_value: this.posDiscount.value,
                        discount_amount: parseFloat(this.cartDiscountAmount.toFixed(2)),
                        promo_code_text: this.posDiscount.promoCodeText || '',
                        discount_approved_by: this.posDiscount.approvedBy || '',
                        // بيانات عميل التوصيل
                        customer_name: payResult.deliveryInfo?.name || '',
                        customer_phone: payResult.deliveryInfo?.phone || '',
                        customer_address: payResult.deliveryInfo?.address || '',
                        delivery_notes: payResult.deliveryInfo?.notes || '',
                        lines: this.posCart.map(i => ({
                            material: i.id,
                            qty: i.qty,
                            unit_price: parseFloat(i.price.toFixed(2)),
                            subtotal: parseFloat((i.price * i.qty).toFixed(2)),
                            kitchen_notes: i.kitchen_notes || ''
                        }))
                    })
                });

                if (res.ok) {
                    const order = await res.json();

                    // Link Dine-In order to table
                    if (this.posOrderType === 'DINE_IN' && this.posTableNumber) {
                        const tableObj = this.posTables.find(t => t.number === this.posTableNumber);
                        if (tableObj) {
                            try {
                                await fetch(`/api/pos/tables/${tableObj.id}/assign_order/`, {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                                    body: JSON.stringify({ order_id: order.id, current_guests: this.posGuestCount })
                                });
                            } catch (e) {
                                console.error("Error assigning table during checkout:", e);
                            }
                        }
                    }

                    // Process Payment & register delivery customer if needed
                    const payBody = {
                        payment_method: this.posPaymentMethod,
                    };
                    if (payResult.deliveryInfo) {
                        payBody.customer_name    = payResult.deliveryInfo.name;
                        payBody.customer_phone   = payResult.deliveryInfo.phone;
                        payBody.customer_address = payResult.deliveryInfo.address;
                        payBody.delivery_notes   = payResult.deliveryInfo.notes || '';
                    }

                    const payRes = await fetch(`/api/pos/orders/${order.id}/process_payment/`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                        body: JSON.stringify(payBody)
                    });

                    if (payRes.ok) {
                        this.showToast(this.isArabic ? "تم تأكيد الطلب بنجاح!" : "Order Confirmed!", "success");
                        if (payResult.deliveryInfo) {
                            order.customer_name = payResult.deliveryInfo.name || '';
                            order.customer_phone = payResult.deliveryInfo.phone || '';
                            order.customer_address = payResult.deliveryInfo.address || '';
                            order.delivery_notes = payResult.deliveryInfo.notes || '';
                        }
                        this.printReceipt(order, this.posCart);
                        this.posCart = [];
                        this.clearDiscount();
                        this.posTableNumber = '';
                        this.posGuestCount = 1;
                        // إعادة تعيين بيانات التوصيل
                        this.posDeliveryCustomer = { name: '', phone: '', address: '', notes: '' };
                        if (this.posMode === 'direct') {
                            this.posOrderType = 'TAKEAWAY';
                        } else {
                            this.posOrderType = 'DINE_IN';
                        }
                        this.refreshAllData();
                    } else {
                        const err = await payRes.json();
                        this.showToast(err.error || "Payment Failed", "error");
                    }
                } else {
                    const err = await res.json();
                    this.showToast(JSON.stringify(err), "error");
                }
            } catch (e) {
                console.error("POS Checkout Error:", e);
                this.showToast("Network Error", "error");
            } finally {
                this.loading = false;
            }
        },
        printReceipt(order, cart) {
            const date = new Date().toLocaleString();

            // ===== حساب المبالغ بشكل صحيح =====
            // السعر المُدخل دائماً غير شامل الضرائب
            
            // البحث عن صنف خدمة التوصيل
            const deliveryItem = cart.find(i => {
                const sku = (i.sku || i.material_sku || '').toUpperCase();
                const name = (i.name || i.material_name || '').toLowerCase();
                return sku === 'DELIVERY' || name.includes('delivery') || name.includes('توصيل');
            });
            const deliveryFee = deliveryItem ? (Number(deliveryItem.price || deliveryItem.unit_price) * deliveryItem.qty) : 0;
            
            // سلة الأصناف بدون التوصيل لكي لا يظهر في القائمة
            const filteredCart = cart.filter(i => i !== deliveryItem);

            const foodSubtotal = Math.round(
                filteredCart.reduce((s, i) => s + (Number(i.price || i.unit_price) * Number(i.qty)), 0) * 100
            ) / 100;

            const subtotal = Math.round((foodSubtotal + deliveryFee) * 100) / 100;
            const vatAmount = Math.round(
                cart.reduce((s, i) => {
                    const lineSub = Number(i.price || i.unit_price || 0) * Number(i.qty || 0);
                    const rate = (i.tax_rate !== undefined && i.tax_rate !== null && i.tax_rate !== '') ? Number(i.tax_rate) : 14;
                    return s + (lineSub * rate / 100);
                }, 0) * 100
            ) / 100;
            // رسوم الخدمة 12% — فقط للمحلي (Dine-In)
            const serviceCharge = order.order_type === 'DINE_IN'
                ? Math.round(subtotal * 0.12 * 100) / 100
                : 0;
            const grossTotal     = Math.round((subtotal + vatAmount + serviceCharge) * 100) / 100;
            const discountAmount = Math.round((Number(order.discount_amount) || this.cartDiscountAmount || 0) * 100) / 100;
            const total          = Math.round(Math.max(0, grossTotal - discountAmount) * 100) / 100;

            const brandColor = this.activeOpco && this.activeOpco.brand_color ? this.activeOpco.brand_color : '#1e293b';
            const currency = this.activeOpco ? this.activeOpco.currency : 'EGP';
            const orderRef = order.order_ref || 'DRAFT-POS';
            const cashierName = this.companyUsers.find(u => u.id === this.posActiveCashierId)?.user_details.email || this.user.email || 'Admin';
            const customerName = order.customer_name || '';
            const customerPhone = order.customer_phone || '';
            const customerAddress = order.customer_address || '';
            const deliveryNotes = order.delivery_notes || order.notes || '';
            
            // Corporate Logo (with SVG Fallback)
            let logoUrl = '';
            if (this.activeOpco && this.activeOpco.logo) {
                logoUrl = this.activeOpco.logo;
                if (logoUrl.startsWith('/')) {
                    logoUrl = window.location.origin + logoUrl;
                }
            } else {
                const logoSvg = `<svg width="100" height="100" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
                    <circle cx="50" cy="50" r="48" fill="none" stroke="${brandColor}" stroke-width="2"/>
                    <text x="50" y="55" font-family="Arial" font-size="14" font-weight="bold" fill="${brandColor}" text-anchor="middle">LOGO</text>
                </svg>`;
                logoUrl = `data:image/svg+xml;base64,${btoa(logoSvg)}`;
            }
            
            // Barcode and QR APIs
            const barcodeUrl = `https://barcode.tec-it.com/barcode.ashx?data=${orderRef}&code=Code128&translate-esc=true`;
            const qrData = `REDIVIO-POS|${orderRef}|${total}|${this.activeOpco?.name || 'Restaurant'}`;
            const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(qrData)}`;

            const printWindow = window.open('', '_blank', 'width=450,height=850');
            const html = `
                <html>
                <head>
                    <title>Receipt - ${orderRef}</title>
                    <style>
                        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&display=swap');
                        body { 
                            font-family: 'Inter', sans-serif; 
                            padding: 30px 20px; 
                            color: #1e293b; 
                            max-width: 380px; 
                            margin: 0 auto; 
                            background: #fff; 
                            line-height: 1.4; 
                        }
                        .header { text-align: center; margin-bottom: 25px; border-bottom: 3px solid ${brandColor}; padding-bottom: 20px; }
                        .logo-img { width: 80px; height: 80px; object-fit: contain; margin-bottom: 15px; }
                        .company-name { font-size: 24px; font-weight: 900; text-transform: uppercase; letter-spacing: -0.02em; color: ${brandColor}; }
                        .order-info { 
                            background: #f8fafc; 
                            padding: 15px; 
                            border-radius: 12px; 
                            margin: 20px 0; 
                            text-align: center;
                            border: 1px solid #e2e8f0;
                        }
                        .order-ref { font-weight: 900; font-size: 16px; color: ${brandColor}; margin-bottom: 5px; }
                        .order-meta { font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; }
                        .cashier-meta { font-size: 10px; font-weight: 900; color: #1e293b; margin-top: 8px; padding-top: 8px; border-top: 1px solid #e2e8f0; text-transform: uppercase; }
                        
                        .items { margin: 20px 0; }
                        .item-row { display: flex; justify-content: space-between; margin-bottom: 12px; }
                        .item-info { flex: 1; }
                        .item-name { font-weight: 800; font-size: 14px; color: #0f172a; }
                        .item-details { font-size: 11px; color: #64748b; font-weight: 600; }
                        .item-price { font-weight: 800; font-size: 14px; color: #0f172a; }
                        
                        .divider { border-top: 1px dashed #e2e8f0; margin: 15px 0; }
                        
                        .summary { margin-top: 20px; background: #f1f5f9; padding: 15px; border-radius: 12px; }
                        .summary-line { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; color: #475569; margin-bottom: 5px; }
                        .total-line { 
                            display: flex; 
                            justify-content: space-between; 
                            font-size: 22px; 
                            font-weight: 900; 
                            margin-top: 10px; 
                            padding-top: 10px; 
                            border-top: 2px solid ${brandColor}; 
                            color: ${brandColor};
                        }
                        
                        .barcodes { margin-top: 30px; text-align: center; }
                        .footer { text-align: center; margin-top: 30px; font-size: 10px; color: #94a3b8; font-weight: 600; }
                        
                        @media print {
                            body { padding: 10px; }
                        }
                    </style>
                </head>
                <body onload="window.print()">
                    <div class="header">
                        <img src="${logoUrl}" class="logo-img">
                        <div class="company-name">${this.activeOpco ? this.activeOpco.name : 'REDIVIO ERP'}</div>
                        <div style="font-size: 11px; font-weight: 700; color: #64748b; margin-top: 5px;">${date}</div>
                    </div>

                    <div class="order-info">
                        <div class="order-ref"># ${orderRef}</div>
                        <div class="order-meta">
                            ${this.isArabic ? 'النوع' : 'Type'}: ${order.order_type} | 
                            ${this.isArabic ? 'الدفع' : 'Pay'}: ${order.payment_method}
                        </div>
                        ${(order.order_type === 'DINE_IN' || order.table_number) ? `
                        <div class="order-meta" style="margin-top: 5px; font-weight: 800; color: #1e293b;">
                            ${this.isArabic ? 'الترابيزة' : 'Table'}: ${order.table_number || '---'} | 
                            ${this.isArabic ? 'عدد الأفراد' : 'Guests'}: ${order.guest_count || 1}
                        </div>
                        ` : ''}
                        <div class="cashier-meta">
                            ${this.isArabic ? 'الكاشير' : 'Cashier'}: ${cashierName}
                        </div>
                        ${order.order_type === 'DELIVERY' ? `
                        <div class="order-meta" style="margin-top: 10px; padding-top: 8px; border-top: 1px dashed #e2e8f0; text-align: ${this.isArabic ? 'right' : 'left'}; direction: ${this.isArabic ? 'rtl' : 'ltr'};">
                            <div style="font-weight: 900; color: ${brandColor}; margin-bottom: 6px; font-size: 13px;">
                                🚚 ${this.isArabic ? 'بيانات التوصيل' : 'DELIVERY DETAILS'}
                            </div>
                            ${customerName ? `
                            <div style="font-size: 12px; color: #0f172a; font-weight: 800;">
                                👤 ${customerName}
                            </div>
                            ` : ''}
                            ${customerPhone ? `
                            <div style="font-size: 12px; color: #0f172a; font-weight: 800; margin-top: 2px;">
                                📞 ${customerPhone}
                            </div>
                            ` : ''}
                            ${customerAddress ? `
                            <div style="font-size: 11px; color: #475569; margin-top: 2px; font-weight: 700; white-space: pre-line;">
                                📍 ${customerAddress}
                            </div>
                            ` : ''}
                            ${deliveryNotes ? `
                            <div style="font-size: 11px; color: #ef4444; margin-top: 4px; font-weight: 700; font-style: italic; border-${this.isArabic ? 'right' : 'left'}: 2px solid #ef4444; padding-${this.isArabic ? 'right' : 'left'}: 5px;">
                                📝 ${deliveryNotes}
                            </div>
                            ` : ''}
                        </div>
                        ` : ''}
                    </div>

                    <div class="items">
                        ${filteredCart.map(i => {
                            const note = (i.kitchen_notes || i.notes || "").trim();
                            return `
                                <div class="item-row">
                                    <div class="item-info">
                                        <div class="item-name">${i.name || i.material_name}</div>
                                        ${note ? `<div style="font-size:10px; color: #2563eb; font-weight: 800; margin: 3px 0; border-left: 2px solid #2563eb; padding-left: 5px; font-style: italic;">* ${note}</div>` : ''}
                                        <div class="item-details">${i.qty} x ${Number(i.price || i.unit_price).toFixed(2)}</div>
                                    </div>
                                    <div class="item-price">${((i.price || i.unit_price) * i.qty).toFixed(2)}</div>
                                </div>
                            `;
                        }).join('')}
                    </div>

                    <div class="summary">
                        <div class="summary-line">
                            <span>${this.isArabic ? 'المجموع الفرعي' : 'Subtotal'}</span>
                            <span>${foodSubtotal.toFixed(2)}</span>
                        </div>
                        ${deliveryFee > 0 ? `
                        <div class="summary-line">
                            <span>${this.isArabic ? 'خدمة التوصيل' : 'Delivery Service'}</span>
                            <span>${deliveryFee.toFixed(2)}</span>
                        </div>` : ''}
                        <div class="summary-line">
                            <span>${this.isArabic ? 'ضريبة القيمة المضافة' : 'VAT'}</span>
                            <span>${vatAmount.toFixed(2)}</span>
                        </div>
                        ${serviceCharge > 0 ? `
                        <div class="summary-line">
                            <span>${this.isArabic ? 'رسوم الخدمة (12%)' : 'Service Charge (12%)'}</span>
                            <span>${serviceCharge.toFixed(2)}</span>
                        </div>` : ''}
                        ${discountAmount > 0 ? `
                        <div class="summary-line" style="color:#d97706;">
                            <span>🏷️ ${this.isArabic ? 'خصم' : 'Discount'}${order.promo_code_text ? ' — ' + order.promo_code_text : ''}</span>
                            <span>- ${discountAmount.toFixed(2)}</span>
                        </div>` : ''}
                        <div style="border-top: 1px dashed #cbd5e1; margin: 10px 0;"></div>
                        <div class="total-line">
                            <span>${this.isArabic ? 'الإجمالي الصافي' : 'NET TOTAL'}</span>
                            <span>${total.toFixed(2)} <small style="font-size: 14px;">${currency}</small></span>
                        </div>
                    </div>

                    <div class="barcodes">
                        <img src="${barcodeUrl}" style="height: 45px; width: auto; margin-bottom: 15px; filter: grayscale(1);">
                        <br>
                        <img src="${qrUrl}" style="width: 120px; height: 120px; border: 4px solid #fff; box-shadow: 0 4px 12px rgba(0,0,0,0.1); border-radius: 8px;">
                        <div style="font-size: 10px; margin-top: 8px; font-weight: 800; letter-spacing: 0.1em; color: #94a3b8;">SCAN TO VERIFY</div>
                    </div>

                    <div class="footer">
                        <p>${this.isArabic ? 'شكراً لزيارتكم ونتمنى رؤيتكم قريباً' : 'THANK YOU FOR YOUR VISIT! SEE YOU AGAIN.'}</p>
                        <p style="font-size: 9px; margin-top: 8px;">${this.activeOpco?.tax_id ? 'Tax ID: ' + this.activeOpco.tax_id : ''}</p>
                        <p style="font-size: 8px; margin-top: 15px; opacity: 0.5;">Tax Invoice Generated by REDIVIO CLOUD POS</p>
                    </div>
                    <div class="no-print" style="margin-top:16px;text-align:center;">
                        <button onclick="window.print()" style="background:#3360BC;color:#fff;border:none;padding:8px 20px;border-radius:8px;font-weight:700;cursor:pointer;">${this.isArabic ? 'طباعة الإيصال' : 'Print Receipt'}</button>
                        <button onclick="window.close()" style="background:#e2e8f0;color:#0f172a;border:none;padding:8px 16px;border-radius:8px;font-weight:700;cursor:pointer;margin-left:8px;">${this.isArabic ? 'إغلاق' : 'Close'}</button>
                    </div>
                </body>
                </html>
            `;
            
            if (printWindow) {
                printWindow.document.open();
                printWindow.document.write(html);
                printWindow.document.close();
            }
        },

        async endSession() {
            // 1. Show Preview First
            try {
                this.loading = true;
                const termParam = this.selectedTerminalId ? '&terminal=' + this.selectedTerminalId : '';
                const prevRes = await fetch('/api/pos/orders/session_preview/?opco=' + this.activeOpcoId + termParam);
                if (prevRes.ok) {
                    const summary = await prevRes.json();
                    const ar = this.isArabic;
                    const expectedCash = Number(summary.expected_cash || 0);
                    const { value: actualBalance } = await Swal.fire({
                        title: ar ? 'إغلاق الوردية وتصفية الحساب' : 'Close Shift & Settlement',
                        html: `
                            <div style="text-align:${ar ? 'right' : 'left'}; font-size: 14px;" dir="${ar ? 'rtl' : 'ltr'}">
                                <p>${ar ? 'رصيد البداية' : 'Opening Balance'}: <b>${Number(summary.opening_balance).toFixed(2)}</b></p>
                                <div style="margin: 10px 0; padding: 10px; background:#f8fafc; border-radius: 10px; border: 1px solid #e2e8f0;">
                                    <p style="color:#059669">${ar ? 'مبيعات كاش (+)' : 'Cash Sales (+)'}: <b>${Number(summary.cash_sales).toFixed(2)}</b></p>
                                    <p style="color:#6366f1">${ar ? 'مبيعات إلكترونية (InstaPay)' : 'Electronic Sales (InstaPay)'}: <b>${Number(summary.instapay_sales).toFixed(2)}</b></p>
                                    <p style="color:#f43f5e">${ar ? 'مبيعات آجلة (Credit)' : 'Credit Sales'}: <b>${Number(summary.credit_sales).toFixed(2)}</b></p>
                                </div>
                                <p>${ar ? 'إجمالي المصاريف (-)' : 'Total Cash Out (-)'}: <b style="color:#dc2626">${Number(summary.total_expenses).toFixed(2)}</b></p>
                                <hr style="margin:10px 0;">
                                <p style="font-size:17px">${ar ? 'الرصيد النقدي المتوقع' : 'Expected Cash in Drawer'}: <b style="color:#0f172a">${expectedCash.toFixed(2)}</b></p>
                                <p style="font-size:11px; color:#64748b">${ar ? '*(لا يشمل البطاقات أو التحويل الإلكتروني)*' : '*(Excludes card and electronic transfers)*'}</p>
                                <br>
                                <label style="font-weight:700;">${ar ? 'أدخل المبلغ الفعلي الموجود في الدرج الآن:' : 'Enter actual counted cash in drawer:'}</label>
                            </div>
                        `,
                        input: 'number',
                        inputAttributes: { step: '0.01', min: '0' },
                        inputValue: Math.max(0, expectedCash).toFixed(2),
                        showCancelButton: true,
                        cancelButtonText: ar ? 'إلغاء' : 'Cancel',
                        confirmButtonText: ar ? 'تأكيد الإغلاق' : 'Confirm Close'
                    });

                    if (actualBalance === undefined || actualBalance === null) return;
                    const diff = Number((parseFloat(actualBalance || 0) - expectedCash).toFixed(2));
                    if (Math.abs(diff) >= 0.01) {
                        const confirmDiff = await Swal.fire({
                            icon: 'warning',
                            title: ar ? 'يوجد فرق نقدي بالدرج' : 'Cash Variance Detected',
                            text: ar
                                ? `الفرق بين الفعلي والمتوقع هو ${diff.toFixed(2)}. هل تريد المتابعة وإغلاق الوردية؟`
                                : `Difference between counted and expected cash is ${diff.toFixed(2)}. Proceed with closing shift?`,
                            showCancelButton: true,
                            confirmButtonText: ar ? 'متابعة الإغلاق' : 'Proceed & Close',
                            cancelButtonText: ar ? 'مراجعة العد' : 'Recount'
                        });
                        if (!confirmDiff.isConfirmed) return;
                    }
                    
                    const res = await fetch('/api/pos/orders/close_session/', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'X-CSRFToken': this.getCookie('csrftoken')
                        },
                        body: JSON.stringify({ 
                            opco: this.activeOpcoId,
                            actual_balance: actualBalance,
                            terminal: this.selectedTerminalId
                        })
                    });

                    if (res.ok) {
                        const data = await res.json();
                        this.activePOSSession = null;
                        this.showToast(this.isArabic ? "تم إغلاق الوردية" : "Shift closed");
                    } else {
                        const errData = await res.json().catch(() => ({}));
                        const errMsg = errData.error || (this.isArabic ? "حدث خطأ أثناء إغلاق الوردية" : "Error closing session");
                        Swal.fire({
                            icon: 'error',
                            title: this.isArabic ? 'لا يمكن إغلاق الوردية' : 'Cannot Close Shift',
                            text: errMsg,
                            confirmButtonText: this.isArabic ? 'حسناً' : 'OK',
                            confirmButtonColor: '#ef4444'
                        });
                    }
                }
            } catch (e) {
                this.showToast(this.isArabic ? "حدث خطأ أثناء إغلاق الوردية" : "Error closing session", "error");
            } finally {
                this.loading = false;
            }
        },

        async addCashTransaction(defaultType = 'OUT') {
            if (!this.activePOSSession) {
                this.showToast(this.isArabic ? "برجاء فتح وردية أولاً!" : "Please start a session first!", "error");
                return;
            }
            const ar = this.isArabic;
            const initialType = (defaultType === 'IN') ? 'IN' : 'OUT';

            const { value: formValues } = await Swal.fire({
                title: ar ? 'إدارة النقدية بالخزينة' : 'Cash Drawer Management',
                html: `
                    <div style="text-align:${ar ? 'right' : 'left'}" dir="${ar ? 'rtl' : 'ltr'}" class="space-y-4">
                        <div class="mb-3">
                            <label style="font-weight:bold; font-size:12px; color:#666; display:block; margin-bottom:5px;">${ar ? 'نوع العملية' : 'Transaction Type'}</label>
                            <select id="swal-type" class="swal2-input" style="margin: 0; width: 100%;">
                                <option value="OUT" ${initialType === 'OUT' ? 'selected' : ''}>${ar ? 'صرف / سحب نقدي' : 'Cash Out'}</option>
                                <option value="IN" ${initialType === 'IN' ? 'selected' : ''}>${ar ? 'إيداع / توريد نقدي' : 'Cash In'}</option>
                            </select>
                        </div>
                        <div class="mb-3">
                            <label style="font-weight:bold; font-size:12px; color:#666; display:block; margin-bottom:5px;">${ar ? 'المبلغ' : 'Amount'}</label>
                            <input id="swal-amount" class="swal2-input" type="number" step="0.01" min="0.01" placeholder="0.00" style="margin: 0; width: 100%;">
                        </div>
                        <div class="mb-3">
                            <label style="font-weight:bold; font-size:12px; color:#666; display:block; margin-bottom:5px;">${ar ? 'السبب / البيان' : 'Reason / Notes'}</label>
                            <input id="swal-reason" class="swal2-input" type="text" placeholder="${ar ? 'مثلاً: مصاريف تشغيل، توريد عهدة...' : 'e.g. Operating expense, drawer top-up...'}" style="margin: 0; width: 100%;">
                        </div>
                    </div>
                `,
                focusConfirm: false,
                showCancelButton: true,
                confirmButtonText: this.isArabic ? 'تأكيد وحفظ' : 'Confirm & Save',
                cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel',
                preConfirm: () => {
                    const type = document.getElementById('swal-type').value;
                    const amount = document.getElementById('swal-amount').value;
                    const reason = document.getElementById('swal-reason').value;
                    if (!amount || amount <= 0) {
                        Swal.showValidationMessage(this.isArabic ? 'برجاء إدخال مبلغ صحيح' : 'Please enter a valid amount');
                        return false;
                    }
                    if (!reason) {
                        Swal.showValidationMessage(this.isArabic ? 'برجاء إدخال سبب العملية' : 'Please enter a reason');
                        return false;
                    }
                    return { type, amount, reason };
                }
            });

            if (!formValues) return;

            try {
                this.loading = true;
                const res = await fetch('/api/pos/orders/add_transaction/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({
                        opco: this.activeOpcoId,
                        type: formValues.type,
                        amount: formValues.amount,
                        reason: formValues.reason,
                        terminal: this.selectedTerminalId
                    })
                });
                
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم تسجيل العملية وطباعة الإيصال" : "Transaction recorded & Receipt printed", "success");
                    
                    // 🚀 طباعة إيصال النقدية
                    this.printExpenseReceipt({
                        type: formValues.type,
                        amount: formValues.amount,
                        reason: formValues.reason,
                        cashier: this.user.name || 'Admin',
                        session_id: this.activePOSSession.id
                    });
                    
                    this.refreshAllData();
                } else {
                    const err = await res.json();
                    this.showToast(err.error || "Error", "error");
                }
            } catch (e) {
                this.showToast("Network Error", "error");
            } finally {
                this.loading = false;
            }
        },

        printExpenseReceipt(data) {
            const date = new Date().toLocaleString();
            const currency = this.activeOpco ? this.activeOpco.currency : 'EGP';
            const companyName = this.activeOpco ? this.activeOpco.name : 'REDIVIO POS';
            
            const printWindow = window.open('', '_blank', 'width=450,height=500');
            const html = `
                <html>
                <head>
                    <title>${data.type === 'IN' ? 'Receipt Voucher' : 'Expense Voucher'}</title>
                    <style>
                        body { font-family: 'Courier New', Courier, monospace; padding: 20px; text-align: center; line-height: 1.4; }
                        .header { border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 20px; }
                        .title { font-size: 20px; font-weight: bold; text-transform: uppercase; margin: 10px 0; }
                        .detail-row { display: flex; justify-content: space-between; margin: 8px 0; font-size: 14px; }
                        .amount-box { border: 2px solid #000; padding: 15px; font-size: 24px; font-weight: bold; margin: 20px 0; }
                        .footer { margin-top: 30px; font-size: 12px; border-top: 1px dashed #000; padding-top: 10px; }
                        .signature { margin-top: 40px; display: flex; justify-content: space-between; }
                        .sig-line { border-top: 1px solid #000; width: 100px; padding-top: 5px; }
                    </style>
                </head>
                <body onload="window.print(); window.close();">
                    <div class="header">
                        <div class="title">${data.type === 'IN' ? (this.isArabic ? 'إيصال إيداع نقدية' : 'CASH IN VOUCHER') : (this.isArabic ? 'إيصال صرف نقدية' : 'CASH OUT VOUCHER')}</div>
                        <div>${companyName}</div>
                    </div>
                    
                    <div class="detail-row">
                        <span>Date / الوقت:</span>
                        <span>${date}</span>
                    </div>
                    <div class="detail-row">
                        <span>Session ID / الوردية:</span>
                        <span>#${data.session_id}</span>
                    </div>
                    <div class="detail-row">
                        <span>Cashier / الكاشير:</span>
                        <span>${data.cashier}</span>
                    </div>
                    
                    <div class="divider" style="border-top:1px dashed #000; margin:15px 0;"></div>
                    
                    <div style="text-align:left; margin-bottom:10px; font-weight:bold;">Reason / البيان:</div>
                    <div style="text-align:left; font-size:16px; margin-bottom:20px; padding:10px; background:#f9f9f9;">${data.reason}</div>
                    
                    <div class="amount-box">
                        ${Number(data.amount).toFixed(2)} ${currency}
                    </div>
                    
                    <div class="signature">
                        <div>
                            <div class="sig-line">Cashier</div>
                        </div>
                        <div>
                            <div class="sig-line">Supervisor</div>
                        </div>
                    </div>
                    
                    <div class="footer">
                        <p>REDIVIO POS System - Printed on ${date}</p>
                    </div>
                </body>
                </html>
            `;
            printWindow.document.write(html);
            printWindow.document.close();
        },

        exportReportToExcel(reportType) {
            let filename = '';
            let headers = [];
            let rows = [];
            
            const currency = this.activeOpco ? this.activeOpco.currency : 'EGP';

            if (reportType === 'detailed_sales') {
                filename = `Detailed_Sales_Report_${Date.now()}.csv`;
                headers = [
                    this.isArabic ? 'الاسم' : 'Item Name',
                    this.isArabic ? 'المجموعة' : 'Category',
                    this.isArabic ? 'الكمية المباعة' : 'Qty Sold',
                    this.isArabic ? 'إجمالي المبيعات' : 'Total Revenue',
                    this.isArabic ? 'إجمالي التكلفة' : 'Total Cost',
                    this.isArabic ? 'مجمل الربح' : 'Gross Profit'
                ];
                (this.posStats.top_items || []).forEach(item => {
                    const gross = item.total_sales - item.total_cost;
                    rows.push([
                        item.name,
                        item.category,
                        item.qty,
                        `${item.total_sales.toFixed(2)} ${currency}`,
                        `${item.total_cost.toFixed(2)} ${currency}`,
                        `${gross.toFixed(2)} ${currency}`
                    ]);
                });
            } else if (reportType === 'cash_log') {
                filename = `Cash_Drawer_Log_${Date.now()}.csv`;
                headers = [
                    this.isArabic ? 'التاريخ والوقت' : 'Date & Time',
                    this.isArabic ? 'نوع العملية' : 'Type',
                    this.isArabic ? 'المبلغ' : 'Amount',
                    this.isArabic ? 'السبب والبيان' : 'Reason / Description',
                    this.isArabic ? 'الكاشير' : 'Cashier'
                ];
                (this.posStats.cash_transactions || []).forEach(t => {
                    rows.push([
                        t.created_at,
                        t.type === 'IN' ? (this.isArabic ? 'إيداع' : 'Deposit') : (this.isArabic ? 'سحب / مصروفات' : 'Withdrawal'),
                        `${t.amount.toFixed(2)} ${currency}`,
                        t.reason,
                        t.cashier
                    ]);
                });
            } else if (reportType === 'pl_summary') {
                filename = `Profit_Loss_Summary_${Date.now()}.csv`;
                headers = [
                    this.isArabic ? 'البند' : 'Account Description',
                    this.isArabic ? 'المبلغ' : 'Amount'
                ];
                const stats = this.posStats;
                rows = [
                    [this.isArabic ? 'إجمالي الإيرادات مبيعات' : 'Total Sales Revenue', `${stats.total_revenue.toFixed(2)} ${currency}`],
                    [this.isArabic ? 'تكلفة البضاعة المباعة (COGS)' : 'Cost of Goods Sold (COGS)', `-${stats.total_cogs.toFixed(2)} ${currency}`],
                    [this.isArabic ? 'مجمل الربح' : 'Gross Profit', `${stats.gross_profit.toFixed(2)} ${currency}`],
                    [this.isArabic ? 'مشتريات مخزنية (-)' : 'Inventory Purchases (-)', `-${stats.total_purchases.toFixed(2)} ${currency}`],
                    [this.isArabic ? 'المصروفات التشغيلية والعمومية (-)' : 'Operational Expenses (-)', `-${stats.total_expenses.toFixed(2)} ${currency}`],
                    [this.isArabic ? 'التدفقات والمقبوضات النقدية (+)' : 'Cash Inflows (+)', `+${(stats.total_inflows || 0).toFixed(2)} ${currency}`],
                    [this.isArabic ? 'صافي الربح النهائي' : 'Final Net Profit', `${stats.net_profit.toFixed(2)} ${currency}`]
                ];
            }

            // Export to CSV with UTF-8 BOM
            let csvContent = "\uFEFF"; // UTF-8 BOM for Excel Arabic support
            csvContent += headers.join(",") + "\n";
            rows.forEach(row => {
                csvContent += row.map(val => {
                    const str = String(val === null || val === undefined ? '' : val).replace(/"/g, '""');
                    return `"${str}"`;
                }).join(",") + "\n";
            });
            const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
            const link = document.createElement("a");
            if (link.download !== undefined) {
                const url = URL.createObjectURL(blob);
                link.setAttribute("href", url);
                link.setAttribute("download", filename);
                link.style.visibility = 'hidden';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }
        },

        printReportPDF(reportType) {
            const dateStr = new Date().toLocaleString();
            const currency = this.activeOpco ? this.activeOpco.currency : 'EGP';
            const companyName = this.activeOpco ? this.activeOpco.name : 'REDIVIO POS';
            
            let reportTitle = '';
            let contentHtml = '';

            if (reportType === 'detailed_sales') {
                reportTitle = this.isArabic ? 'تقرير مبيعات الأصناف بالتفصيل' : 'Detailed Item Sales Report';
                let rowsHtml = '';
                (this.posStats.top_items || []).forEach(item => {
                    const gross = item.total_sales - item.total_cost;
                    rowsHtml += `
                        <tr>
                            <td>${item.name}</td>
                            <td>${item.category}</td>
                            <td class="text-center">${item.qty}</td>
                            <td class="text-right">${item.total_sales.toFixed(2)} ${currency}</td>
                            <td class="text-right">${item.total_cost.toFixed(2)} ${currency}</td>
                            <td class="text-right ${gross >= 0 ? 'text-green' : 'text-red'}">${gross.toFixed(2)} ${currency}</td>
                        </tr>
                    `;
                });
                
                contentHtml = `
                    <table>
                        <thead>
                            <tr>
                                <th>${this.isArabic ? 'اسم الصنف' : 'Item Name'}</th>
                                <th>${this.isArabic ? 'المجموعة' : 'Category'}</th>
                                <th class="text-center">${this.isArabic ? 'الكمية' : 'Qty'}</th>
                                <th class="text-right">${this.isArabic ? 'الإيراد' : 'Revenue'}</th>
                                <th class="text-right">${this.isArabic ? 'التكلفة' : 'Cost'}</th>
                                <th class="text-right">${this.isArabic ? 'مجمل الربح' : 'Gross Profit'}</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHtml || `<tr><td colspan="6" class="text-center">${this.isArabic ? 'لا توجد بيانات' : 'No data available'}</td></tr>`}
                        </tbody>
                    </table>
                `;
            } else if (reportType === 'cash_log') {
                reportTitle = this.isArabic ? 'سجل التدفق النقدي وحركة الخزينة' : 'Cash Drawer Transactions Log';
                let rowsHtml = '';
                (this.posStats.cash_transactions || []).forEach(t => {
                    rowsHtml += `
                        <tr>
                            <td>${t.created_at}</td>
                            <td>${t.type === 'IN' ? `<span class="badge badge-green">${this.isArabic ? 'إيداع نقدية' : 'Cash In'}</span>` : `<span class="badge badge-red">${this.isArabic ? 'صرف مصروفات' : 'Cash Out'}</span>`}</td>
                            <td class="text-right font-bold">${t.amount.toFixed(2)} ${currency}</td>
                            <td>${t.reason}</td>
                            <td>${t.cashier}</td>
                        </tr>
                    `;
                });

                contentHtml = `
                    <table>
                        <thead>
                            <tr>
                                <th>${this.isArabic ? 'التاريخ والوقت' : 'Date & Time'}</th>
                                <th>${this.isArabic ? 'نوع الحركة' : 'Type'}</th>
                                <th class="text-right">${this.isArabic ? 'المبلغ' : 'Amount'}</th>
                                <th>${this.isArabic ? 'السبب والبيان' : 'Reason / Description'}</th>
                                <th>${this.isArabic ? 'الكاشير' : 'Cashier'}</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHtml || `<tr><td colspan="5" class="text-center">${this.isArabic ? 'لا توجد بيانات' : 'No data available'}</td></tr>`}
                        </tbody>
                    </table>
                `;
            } else if (reportType === 'pl_summary') {
                reportTitle = this.isArabic ? 'قائمة الدخل وتلخيص الأرباح والخسائر' : 'Income Statement Summary';
                const stats = this.posStats;
                contentHtml = `
                    <div style="max-width: 500px; margin: 0 auto;">
                        <div class="pl-line">
                            <span>${this.isArabic ? 'إجمالي الإيرادات المبيعات (+)' : 'Total Sales Revenue (+)'}</span>
                            <span class="font-bold">${stats.total_revenue.toFixed(2)} ${currency}</span>
                        </div>
                        <div class="pl-line" style="border-bottom: 1px solid #ddd; padding-bottom: 8px;">
                            <span>${this.isArabic ? 'تكلفة البضاعة المباعة COGS (-)' : 'Cost of Goods Sold COGS (-)'}</span>
                            <span class="text-red font-bold">-${stats.total_cogs.toFixed(2)} ${currency}</span>
                        </div>
                        <div class="pl-line" style="font-size: 18px; font-weight: bold; margin: 10px 0;">
                            <span>${this.isArabic ? 'مجمل الربح (Gross Profit)' : 'Gross Profit'}</span>
                            <span class="text-green">${stats.gross_profit.toFixed(2)} ${currency}</span>
                        </div>
                        <div class="pl-line">
                            <span>${this.isArabic ? 'مشتريات مخزنية (-)' : 'Inventory Purchases (-)'}</span>
                            <span class="text-red">-${stats.total_purchases.toFixed(2)} ${currency}</span>
                        </div>
                        <div class="pl-line">
                            <span>${this.isArabic ? 'المصروفات التشغيلية والعمومية (-)' : 'Operational Expenses (-)'}</span>
                            <span class="text-red">-${stats.total_expenses.toFixed(2)} ${currency}</span>
                        </div>
                        <div class="pl-line" style="border-bottom: 2px double #333; padding-bottom: 12px; margin-bottom: 10px;">
                            <span>${this.isArabic ? 'التدفقات والمقبوضات النقدية (+)' : 'Cash Inflows (+)'}</span>
                            <span class="text-green">+${(stats.total_inflows || 0).toFixed(2)} ${currency}</span>
                        </div>
                        <div class="pl-line font-bold" style="font-size: 22px; color: #1e3a8a;">
                            <span>${this.isArabic ? 'صافي الربح النهائي (Net Profit)' : 'Final Net Profit'}</span>
                            <span class="${stats.net_profit >= 0 ? 'text-green' : 'text-red'}">${stats.net_profit.toFixed(2)} ${currency}</span>
                        </div>
                    </div>
                `;
            }

            const printWindow = window.open('', '_blank', 'width=800,height=700');
            const isRtl = this.isArabic;
            const html = `
                <html>
                <head>
                    <title>${reportTitle}</title>
                    <style>
                        @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap');
                        body { 
                            font-family: 'Cairo', sans-serif; 
                            padding: 40px; 
                            color: #334155; 
                            direction: ${isRtl ? 'rtl' : 'ltr'}; 
                            text-align: ${isRtl ? 'right' : 'left'};
                        }
                        .header { text-align: center; border-bottom: 2px solid #cbd5e1; padding-bottom: 20px; margin-bottom: 30px; }
                        .company { font-size: 20px; font-weight: bold; color: #1e293b; }
                        .title { font-size: 24px; font-weight: 900; color: #dc2626; margin: 10px 0; }
                        .date { font-size: 12px; color: #64748b; }
                        
                        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                        th, td { padding: 12px 15px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
                        th { background-color: #f8fafc; font-weight: bold; color: #0f172a; text-align: ${isRtl ? 'right' : 'left'}; }
                        tr:hover { background-color: #f8fafc; }
                        
                        .text-right { text-align: right; }
                        .text-center { text-align: center; }
                        .font-bold { font-weight: bold; }
                        
                        .text-green { color: #10b981; }
                        .text-red { color: #ef4444; }
                        
                        .badge { padding: 4px 8px; border-radius: 6px; font-size: 11px; font-weight: bold; }
                        .badge-green { background-color: #d1fae5; color: #065f46; }
                        .badge-red { background-color: #fee2e2; color: #991b1b; }
                        
                        .pl-line { display: flex; justify-content: space-between; margin: 12px 0; font-size: 14px; }
                        
                        .footer { margin-top: 50px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #cbd5e1; padding-top: 20px; }
                        @media print {
                            body { padding: 0; }
                            button { display: none; }
                        }
                    </style>
                </head>
                <body onload="window.print();">
                    <div class="header">
                        <div class="company">${companyName}</div>
                        <div class="title">${reportTitle}</div>
                        <div class="date">${this.isArabic ? 'تاريخ استخراج التقرير' : 'Generated on'}: ${dateStr}</div>
                    </div>
                    
                    <div class="content">
                        ${contentHtml}
                    </div>
                    
                    <div class="footer">
                        REDIVIO ERP • Restaurant Management & Intelligence System
                    </div>
                </body>
                </html>
            `;
            printWindow.document.write(html);
            printWindow.document.close();
        },

        async fetchPOSDashboard() {
            try {
                this.loading = true;
                let url = `/api/pos/orders/dashboard_stats/?opco=${this.activeOpcoId}`;
                if (this.posDashboardFilters.from) url += `&from=${this.posDashboardFilters.from}`;
                if (this.posDashboardFilters.to) url += `&to=${this.posDashboardFilters.to}`;
                if (this.posDashboardFilters.terminal) url += `&terminal=${this.posDashboardFilters.terminal}`;
                
                const res = await fetch(url);
                if (res.ok) {
                    this.posStats = await res.json();
                }
            } catch (e) {
                this.showToast("Error fetching stats", "error");
            } finally {
                this.loading = false;
            }
        },

        async selectPOSDateRange() {
            const { value: formValues } = await Swal.fire({
                title: this.isArabic ? 'اختر الفترة الزمنية' : 'Select Date Range',
                html: `
                    <div style="text-align:right" dir="rtl">
                        <label>من تاريخ:</label>
                        <input id="swal-from" class="swal2-input" type="date" value="${this.posDashboardFilters.from}">
                        <label>إلى تاريخ:</label>
                        <input id="swal-to" class="swal2-input" type="date" value="${this.posDashboardFilters.to}">
                    </div>
                `,
                focusConfirm: false,
                showCancelButton: true,
                confirmButtonText: this.isArabic ? 'تطبيق الفلتر' : 'Apply Filter',
                cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel',
                preConfirm: () => {
                    return {
                        from: document.getElementById('swal-from').value,
                        to: document.getElementById('swal-to').value
                    }
                }
            });

            if (formValues) {
                this.posDashboardFilters.from = formValues.from;
                this.posDashboardFilters.to = formValues.to;
                this.fetchPOSDashboard();
            }
        },

        async fetchSessionsHistory() {
            try {
                this.loading = true;
                let url = '/api/pos/orders/session_history/?opco=' + this.activeOpcoId;
                if (this.posSessionsFilters.terminal) url += '&terminal=' + this.posSessionsFilters.terminal;
                if (this.posSessionsFilters.from) url += '&from=' + this.posSessionsFilters.from;
                if (this.posSessionsFilters.to) url += '&to=' + this.posSessionsFilters.to;
                
                const res = await fetch(url);
                if (res.ok) {
                    this.posSessionsHistory = await res.json();
                }
            } catch (e) {
                console.error("Fetch Sessions Error:", e);
            } finally {
                this.loading = false;
            }
        },

        async viewSessionDetails(session) {
            this.selectedSession = session;
            try {
                this.loading = true;
                // جلب الطلبات والمصروفات لنفس الجلسة
                const [ordersRes, transRes] = await Promise.all([
                    fetch(`/api/pos/orders/?opco=${this.activeOpcoId}&session=${session.id}`),
                    fetch(`/api/pos/orders/cash_transactions/?opco=${this.activeOpcoId}&session=${session.id}`)
                ]);

                let orders = [];
                let trans = [];

                if (ordersRes.ok) orders = await ordersRes.json();
                if (transRes.ok) trans = await transRes.json();

                // دمج القائمتين مع تمييز النوع
                this.posOrdersHistory = [
                    ...orders.map(o => ({ ...o, is_order: true })),
                    ...trans.map(t => ({ ...t, is_transaction: true, order_ref: 'CASH-OUT', total_amount: t.amount, status: 'paid', customer_name: t.reason }))
                ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

            } catch (e) {
                console.error("Fetch Session Details Error:", e);
            } finally {
                this.loading = false;
            }
        },

        async refundOrder(order) {
            const { isConfirmed } = await Swal.fire({
                title: this.isArabic ? 'هل أنت متأكد؟' : 'Are you sure?',
                text: this.isArabic ? `سيتم إرجاع مبلغ ${order.total_amount} وخصمه من الدرج` : `Amount of ${order.total_amount} will be refunded and deducted from drawer`,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText: this.isArabic ? 'تأكيد الإرجاع' : 'Confirm Refund'
            });

            if (!isConfirmed) return;

            try {
                this.loading = true;
                const res = await fetch(`/api/pos/orders/${order.id}/refund_order/`, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') }
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم إرجاع الطلب بنجاح" : "Order refunded successfully", "success");
                    this.fetchOrdersHistory();
                }
            } catch (e) {
                this.showToast("Error refunding order", "error");
            } finally {
                this.loading = false;
            }
        },

        async fetchOrdersHistory() {
            try {
                this.loading = true;
                const [ordersRes, transRes] = await Promise.all([
                    fetch('/api/pos/orders/?opco=' + this.activeOpcoId),
                    fetch('/api/pos/orders/cash_transactions/?opco=' + this.activeOpcoId)
                ]);

                let orders = [];
                let trans = [];

                if (ordersRes.ok) orders = await ordersRes.json();
                if (transRes.ok) trans = await transRes.json();

                this.posOrdersHistory = [
                    ...orders.map(o => ({ ...o, is_order: true })),
                    ...trans.map(t => ({ ...t, is_transaction: true, order_ref: 'CASH-OUT', total_amount: t.amount, status: 'paid', customer_name: t.reason }))
                ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

            } catch (e) {
                console.error("Fetch Orders Error:", e);
            } finally {
                this.loading = false;
            }
        },

        async checkActivePOSSession() {
            try {
                let url = '/api/pos/orders/active_session/?opco=' + this.activeOpcoId;
                if (this.selectedTerminalId) {
                    url += '&terminal=' + this.selectedTerminalId;
                }
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    if (data && data.id) {
                        this.activePOSSession = data;
                        this.posMode = data.terminal_type === 'DIRECT' ? 'direct' : 'restaurant';
                    } else {
                        this.activePOSSession = null;
                    }
                } else if (res.status === 403) {
                    const data = await res.json().catch(() => ({}));
                    this.showToast(data.error || (this.isArabic ? "ليس لديك صلاحية للدخول لنقطة البيع هذه" : "Unauthorized for this terminal"), "error");
                    this.activePOSSession = null;
                    this.selectedTerminalId = '';
                    localStorage.removeItem('selected_terminal_id');
                }
            } catch (e) { console.error("Session Check Error", e); }
        },

        async startPOSSession() {
            if (!this.selectedTerminalId) {
                this.showToast(this.isArabic ? "برجاء اختيار جهاز نقطة البيع" : "Please select a POS Terminal", "warning");
                return;
            }
            if (!this.posActiveCashierId) {
                this.showToast(this.isArabic ? "برجاء اختيار الكاشير" : "Please select a cashier", "warning");
                return;
            }

            // --- Password Verification Logic ---
            const selectedUser = this.companyUsers.find(u => u.id === this.posActiveCashierId) || (this.posActiveCashierId === 'OWNER' ? { user_details: { email: this.user.email } } : null);
            
            const { value: password } = await Swal.fire({
                title: this.isArabic ? 'التحقق من الهوية' : 'Security Check',
                input: 'password',
                inputLabel: (this.isArabic ? 'كلمة المرور لـ ' : 'Password for ') + (selectedUser?.user_details.email || selectedUser?.user_details.username || 'Admin'),
                inputPlaceholder: '********',
                showCancelButton: true,
                confirmButtonText: this.isArabic ? 'تأكيد' : 'Verify'
            });

            if (!password) return;

            try {
                this.loading = true;
                const verifyRes = await fetch('/api/company-users/verify_password/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({
                        user_id: this.posActiveCashierId,
                        password: password
                    })
                });

                if (!verifyRes.ok) {
                    this.showToast(this.isArabic ? "كلمة المرور غير صحيحة" : "Invalid Password", "error");
                    return;
                }
            } catch (e) {
                this.showToast("Connection Error", "error");
                return;
            } finally {
                this.loading = false;
            }
            // --- End Password Verification ---

            const openingBalance = parseFloat(this.posOpeningBalance) || 0;

            try {
                this.loading = true;
                const res = await fetch('/api/pos/orders/start_session/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({
                        opco: this.activeOpcoId,
                        cashier_name: this.companyUsers.find(u => u.id === this.posActiveCashierId)?.user_details.email || this.user.email || 'Admin',
                        cashier_id: this.posActiveCashierId,
                        opening_balance: openingBalance,
                        terminal: this.selectedTerminalId
                    })
                });
                
                if (res.ok) {
                    const session = await res.json();
                    this.activePOSSession = session;
                    this.posMode = session.terminal_type === 'DIRECT' ? 'direct' : 'restaurant';
                    this.showToast(this.isArabic ? "تم فتح الوردية بنجاح" : "Session started successfully", "success");
                } else {
                    const err = await res.json();
                    this.showToast(err.error || (this.isArabic ? "خطأ في بدء الوردية" : "Error starting session"), "error");
                }
            } catch (e) {
                this.showToast("Error starting session", "error");
            } finally {
                this.loading = false;
            }
        },

        async fetchPOSTerminals() {
            try {
                this.loading = true;
                // Fetch company users in parallel to ensure lock screen lists load correctly
                this.fetchCompanyUsers();
                const res = await fetch(`/api/pos/terminals/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.posTerminals = await res.json();
                    
                    if (!this.selectedTerminalId && this.posTerminals.length > 0) {
                        this.selectedTerminalId = this.posTerminals[0].id;
                        localStorage.setItem('selected_terminal_id', this.selectedTerminalId);
                    }
                    
                    if (this.selectedTerminalId) {
                        this.onTerminalSelectionChange();
                    }
                }
            } catch (e) {
                console.error("Error fetching terminals:", e);
            } finally {
                this.loading = false;
            }
        },

        async onTerminalSelectionChange() {
            if (!this.selectedTerminalId) return;
            localStorage.setItem('selected_terminal_id', this.selectedTerminalId);
            
            try {
                this.loading = true;
                const res = await fetch(`/api/pos/orders/active_session/?opco=${this.activeOpcoId}&terminal=${this.selectedTerminalId}`);
                if (res.ok) {
                    const session = await res.json();
                    if (session && session.id) {
                        this.activePOSSession = session;
                        this.posMode = session.terminal_type === 'DIRECT' ? 'direct' : 'restaurant';
                    } else {
                        this.activePOSSession = null;
                        const term = this.posTerminals.find(t => t.id === parseInt(this.selectedTerminalId));
                        if (term) {
                            this.posMode = term.terminal_type === 'DIRECT' ? 'direct' : 'restaurant';
                        }
                        // 💰 Auto-fill opening balance from last closed session FOR THIS TERMINAL
                        try {
                            const termParam = this.selectedTerminalId ? `&terminal=${this.selectedTerminalId}` : '';
                            const balRes = await fetch(`/api/pos/orders/last_session_balance/?opco=${this.activeOpcoId}${termParam}`);
                            if (balRes.ok) {
                                const balData = await balRes.json();
                                if (balData.last_balance !== undefined) {
                                    this.posOpeningBalance = parseFloat(balData.last_balance) || 0;
                                }
                            }
                        } catch (e) {
                            console.warn('Could not fetch last session balance:', e);
                        }
                    }
                } else if (res.status === 403) {
                    const data = await res.json().catch(() => ({}));
                    this.showToast(data.error || (this.isArabic ? "ليس لديك صلاحية للدخول لنقطة البيع هذه" : "Unauthorized for this terminal"), "error");
                    this.activePOSSession = null;
                    this.selectedTerminalId = '';
                    localStorage.removeItem('selected_terminal_id');
                } else {
                    this.activePOSSession = null;
                }
            } catch (e) {
                console.error("Error checking terminal session:", e);
                this.activePOSSession = null;
            } finally {
                this.loading = false;
            }
        },

        addDeliveryServiceItem() {
            // Find delivery item in materials list
            const deliveryItem = (this.materials_list || []).find(item => 
                item.sku === 'DELIVERY' || 
                (item.sku && item.sku.toLowerCase() === 'delivery') ||
                (item.name && item.name.toLowerCase().includes('delivery')) || 
                (item.name && item.name.includes('توصيل'))
            );
            if (deliveryItem) {
                // Check if it's already in the cart
                const exists = this.posCart.some(line => line.id === deliveryItem.id);
                if (!exists) {
                    this.addToCart(deliveryItem);
                }
            } else {
                this.showToast(this.isArabic ? 
                    "تنبيه: لم يتم العثور على صنف خدمة التوصيل في قائمة الأصناف. يرجى إضافة صنف خدمة التوصيل أولاً بسكيو DELIVERY." : 
                    "Warning: Delivery service product not found in the materials list. Please create a product with SKU 'DELIVERY' first.", 
                    "warning"
                );
            }
        },

        removeDeliveryServiceItem() {
            // Find delivery item in cart and remove it
            this.posCart = this.posCart.filter(line => {
                const isDelivery = line.sku === 'DELIVERY' || 
                                   (line.sku && line.sku.toLowerCase() === 'delivery') ||
                                   (line.name && line.name.toLowerCase().includes('delivery')) || 
                                   (line.name && line.name.includes('توصيل'));
                return !isDelivery;
            });
        },

        clearCart() {
            this.posCart = [];
            if (this.posOrderType === 'DELIVERY') {
                this.addDeliveryServiceItem();
            }
        },

        getAllowedCashiers() {
            return this.companyUsers.filter(u => {
                const isCurrentUser = this.user && u.user_details && u.user_details.id === this.user.id;
                const isAdmin = ['administrator', 'admin'].includes(u.role.toLowerCase());
                return isCurrentUser || isAdmin;
            });
        },

        openTerminalModal(term = null) {
            this.fetchCompanyUsers();
            if (term) {
                this.terminalForm = {
                    id: term.id,
                    code: term.code,
                    name: term.name,
                    terminal_type: term.terminal_type,
                    is_active: term.is_active,
                    allowed_users: term.allowed_users ? [...term.allowed_users] : []
                };
            } else {
                this.terminalForm = {
                    id: null,
                    code: 'POS-' + String(this.posTerminals.length + 1).padStart(2, '0'),
                    name: '',
                    terminal_type: 'DIRECT',
                    is_active: true,
                    allowed_users: []
                };
            }
            this.showTerminalFormModal = true;
        },

        async savePOSTerminal() {
            if (!this.terminalForm.code || !this.terminalForm.name) {
                this.showToast(this.isArabic ? "الكود والاسم مطلوبان" : "Code and Name are required", "error");
                return;
            }
            try {
                this.loading = true;
                const method = this.terminalForm.id ? 'PUT' : 'POST';
                const url = this.terminalForm.id ? `/api/pos/terminals/${this.terminalForm.id}/` : '/api/pos/terminals/';
                const res = await fetch(url, {
                    method,
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({
                        opco: this.activeOpcoId,
                        code: this.terminalForm.code,
                        name: this.terminalForm.name,
                        terminal_type: this.terminalForm.terminal_type,
                        is_active: this.terminalForm.is_active,
                        allowed_users: (this.terminalForm.allowed_users || []).filter(u => u && u !== 'None')
                    })
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم حفظ جهاز نقطة البيع" : "POS terminal saved successfully", "success");
                    this.showTerminalFormModal = false;
                    await this.fetchPOSTerminals();
                } else {
                    const err = await res.json();
                    this.showToast(JSON.stringify(err), "error");
                }
            } catch (e) {
                console.error("Error saving terminal:", e);
            } finally {
                this.loading = false;
            }
        },

        async toggleTerminalActive(term) {
            try {
                this.loading = true;
                const res = await fetch(`/api/pos/terminals/${term.id}/`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({ is_active: !term.is_active })
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم تحديث حالة جهاز نقطة البيع" : "Terminal status updated", "success");
                    await this.fetchPOSTerminals();
                }
            } catch (e) {
                console.error("Error toggling terminal:", e);
            } finally {
                this.loading = false;
            }
        },

        async fetchInventoryMoves() {
            this.loading = true;
            try {
                let url = `/api/wms/moves/?opco=${this.activeOpcoId || ''}`;
                if (this.reportFilters) {
                    if (this.reportFilters.material_id) url += `&material_id=${this.reportFilters.material_id}`;
                    if (this.reportFilters.location_id) url += `&location_id=${this.reportFilters.location_id}`;
                    if (this.reportFilters.date_from) url += `&date_from=${this.reportFilters.date_from}`;
                    if (this.reportFilters.date_to) url += `&date_to=${this.reportFilters.date_to}`;
                }
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    this.inventoryMoves = Array.isArray(data) ? data : (data.results || []);
                }
            } catch (e) { console.error("Moves Fetch Error", e); }
            finally { this.loading = false; }
        },

        printMove(move) {
            this.showToast(this.isArabic ? "جاري تحضير الطباعة..." : "Preparing Print...", "info");
            window.open(`/api/wms/moves/${move.id}/print/`, '_blank');
        },

        editMove(move) {
            this.isEditing = true;
            this.modalType = 'stock_entry';
            this.activeOperation = 'manual';
            this.forms.stock_entry = {
                id: move.id,
                receipt_type: move.move_type === 'IN' ? 'PURCHASE' : 'ISSUE',
                items: [{ 
                    material_id: move.material_id || move.material, 
                    material_name: move.material_name,
                    quantity: parseFloat(move.quantity) || 0, 
                    unit_cost: parseFloat(move.unit_cost) || 0,
                    sales_price: parseFloat(move.sales_price) || 0
                }],
                bin_id: move.dest_bin || move.source_bin || '',
                contact_id: (move.vendor && typeof move.vendor === 'object') ? move.vendor.id : (move.vendor || ''),
                manual_contact_name: move.vendor_name || '',
                reference: move.reference || '',
                payment_method: move.payment_method || 'CASH',
                tax_rate: parseFloat(move.tax_rate) || 15
            };
            this.showModal = true;
        },

        manualMoveSubtotal(item) {
            const price = this.forms.stock_entry.receipt_type === 'PURCHASE' ? (item.unit_cost || 0) : (item.sales_price || 0);
            return (item.quantity || 0) * price;
        },
        
        async fetchLastPrice(item) {
            if (!item.material_id) return;
            try {
                const moveType = this.forms.stock_entry.receipt_type === 'PURCHASE' ? 'IN' : 'OUT';
                const url = `/api/wms/moves/last_price/?material_id=${item.material_id}&move_type=${moveType}&opco=${this.activeOpcoId}`;
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    if (this.forms.stock_entry.receipt_type === 'PURCHASE') {
                        item.unit_cost = data.price;
                    } else {
                        item.sales_price = data.price;
                    }
                }
            } catch (e) { console.error("Last Price Error:", e); }
        },

        getCurrency() {
            if (this.activeOpco && this.activeOpco.currency) {
                return this.activeOpco.currency.toUpperCase();
            }
            return 'EGP';
        },

        formatCurrency(value) {
            const currency = this.getCurrency();
            return new Intl.NumberFormat(this.isArabic ? 'ar-EG' : 'en-EG', {
                style: 'currency',
                currency: currency,
                maximumFractionDigits: 2
            }).format(value || 0);
        },

        formatCompactCurrency(value) {
            const num = parseFloat(value) || 0;
            const currency = this.isArabic ? 'ج.م' : 'EGP';
            if (Math.abs(num) >= 1000000) {
                return (num / 1000000).toFixed(1).replace(/\.0$/, '') + (this.isArabic ? ' مليون ' : 'M ') + currency;
            }
            if (Math.abs(num) >= 1000) {
                return (num / 1000).toFixed(1).replace(/\.0$/, '') + (this.isArabic ? ' ألف ' : 'K ') + currency;
            }
            return new Intl.NumberFormat(this.isArabic ? 'ar-EG' : 'en-EG', {
                maximumFractionDigits: 0
            }).format(num) + ' ' + currency;
        },

        refreshKpis() {
            // 📦 1. حسابات المخزون (Inventory)
            this.kpis.inventory.total_items = (this.materials_list || []).length;
            this.kpis.inventory.stock_qty = (this.inventoryList || []).reduce((acc, item) => acc + (parseFloat(item.quantity) || 0), 0);
            
            this.kpis.inventory.critical_items = (this.inventoryList || []).filter(item => {
                const material = (this.materials_list || []).find(m => m.id === item.material_id);
                return material && ((parseFloat(item.quantity) || 0) < (parseFloat(material.reorder_level) || 5));
            }).length;
            
            this.kpis.inventory.dead_stock = (this.inventoryList || []).filter(item => (parseFloat(item.quantity) || 0) > 500).length;

            // 💰 2. حسابات المبيعات (Sales)
            const soData = this.salesOrders || [];
            this.kpis.sales.total = soData.reduce((acc, so) => acc + (parseFloat(so.grand_total || so.total_amount) || 0), 0);
            this.kpis.sales.delivered = soData.filter(so => so.status === 'DELIVERED').reduce((acc, so) => acc + (parseFloat(so.grand_total) || 0), 0);
            this.kpis.sales.remaining_delivery = this.kpis.sales.total - this.kpis.sales.delivered;
            
            const invData = this.salesInvoices || [];
            this.kpis.sales.invoiced = invData.reduce((acc, inv) => acc + (parseFloat(inv.total_amount) || 0), 0);
            this.kpis.sales.remaining_invoice = this.kpis.sales.total - this.kpis.sales.invoiced;

            // 🛒 3. حسابات المشتريات (Procurement)
            const poData = this.purchase_orders || [];
            this.kpis.procurement.total = poData.reduce((acc, po) => acc + (parseFloat(po.total_amount) || 0), 0);
            this.kpis.procurement.received = poData.filter(po => po.status === 'RECEIVED').reduce((acc, po) => acc + (parseFloat(po.total_amount) || 0), 0);
            this.kpis.procurement.invoiced = this.kpis.procurement.received * 0.9; 
            this.kpis.procurement.paid = this.kpis.procurement.invoiced * 0.8;

            // 🏦 4. حسابات المالية (Finance)
            this.kpis.finance.invoices = this.kpis.sales.invoiced;
            this.kpis.finance.collected = invData.reduce((acc, inv) => acc + (parseFloat(inv.paid_amount || 0)), 0);
            this.kpis.finance.remaining = this.kpis.finance.invoices - this.kpis.finance.collected;

            // 👥 عدادات إضافية
            this.kpis.vendors = (this.vendors || []).length;
            this.kpis.customers_count = (this.customers || []).length;
        },
        ...utils.methods,
        ...itemMasterModule.methods,

        // داخل methods في main.js
        // ابحث عن generateItemReport واستبدلها بهذا الكود
        // داخل قسم methods في ملف main.js
        startOperation(type) {
            // 1. تحديد التابة النشطة في المودال
            this.activeOperation = type;

            // 2. مصفوفة العمليات التي تعتبر "إضافة" (Incoming)
            const incomingOps = ['po_receipt', 'mrp_receipt', 'so_return', 'incoming_transfer'];

            // 3. تهيئة كائن الـ stock_entry وتحديد نوع الحركة فوراً
            if (!this.forms.stock_entry) {
                this.forms.stock_entry = { items: [], po_id: '' };
            }

            // هنا السر: لو العملية في قائمة الإضافة، النوع IN، غير كدة OUT
            this.forms.stock_entry.move_type = incomingOps.includes(type) ? 'IN' : 'OUT';

            // تصفير البيانات للبدء في عملية جديدة
            this.forms.stock_entry.items = [{ material_id: '', quantity: 1, unit_cost: 0, sales_price: 0 }];
            this.forms.stock_entry.po_id = '';
            this.forms.stock_entry.payment_method = 'CASH';
            this.forms.stock_entry.tax_rate = 15;

            // لو العملية شراء، نجهز أوامر التوريد
            if (type === 'po_receipt') {
                this.fetchPendingPOs();
            }

            // لو العملية مبيعات، نجهز أوامر البيع القابلة للصرف
            if (type === 'so_delivery') {
                this.fetchSalesOrders();
            }
            
            this.showModal = true;
            this.modalType = 'stock_entry';
        },

        async generateItemReport() {
            // 1. التحقق من اختيار صنف أولاً
            if (!this.reportFilters.material_id) {
                alert(this.isArabic ? 'برجاء اختيار الصنف أولاً' : 'Please select a material first');
                return;
            }

            this.loading = true; // تشغيل علامة التحميل (Spinner)

            try {
                // 2. تجهيز روابط البحث (Query Parameters)
                const params = new URLSearchParams({
                    material_id: this.reportFilters.material_id,
                    date_from: this.reportFilters.date_from || '',
                    date_to: this.reportFilters.date_to || '',
                    location_id: this.reportFilters.location_id || ''
                });

                // 3. طلب البيانات من السيرفر (تأكد أن الرابط مطابق لـ urls.py)
                const response = await fetch(`/api/wms/moves/?${params.toString()}`);

                if (!response.ok) throw new Error('Network response was not ok');

                const data = await response.json();

                // 4. وضع البيانات في المصفوفة لعرضها في الجدول
                this.inventoryMoves = data;

            } catch (error) {
                console.error("Error generating report:", error);
                alert(this.isArabic ? 'حدث خطأ أثناء جلب البيانات' : 'Error fetching report data');
            } finally {
                this.loading = false; // إيقاف علامة التحميل
            }
        },


        async fetchPurchaseOrders() {
            try {
                const url = this.activeOpcoId
                    ? `/api/orders/?opco=${this.activeOpcoId}`
                    : '/api/orders/';
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    // 🚀 التعديل هنا: إضافة showDetails لكل أمر توريد عشان الـ Expand يشتغل
                    const list = Array.isArray(data) ? data : (data.results || []);
                    this.purchase_orders = list.map(po => ({
                        ...po,
                        showDetails: false // الحالة الافتراضية للتفاصيل إنها مقفولة
                    }));
                }
            } catch (e) {
                console.error("Error fetching POs:", e);
            }
        },

        // --- Sales Module Methods ---
        async fetchSalesData() {
            this.loading = true;
            await Promise.all([
                this.fetchCustomers(),
                this.fetchSalesOrders(),
                this.fetchSalesInvoices(),
                this.fetchPayments()
            ]);
            this.loading = false;
        },
        async fetchCustomers() {
            const url = this.activeOpcoId ? `/api/customers/?opco=${this.activeOpcoId}` : '/api/customers/';
            try {
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    this.customers = Array.isArray(data) ? data : (data.results || []);
                }
            } catch (e) { console.error("Error fetching customers:", e); }
        },

        async fetchSalesOrders() {
            const url = this.activeOpcoId ? `/api/sales-orders/?opco=${this.activeOpcoId}` : '/api/sales-orders/';
            try {
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    const list = Array.isArray(data) ? data : (data.results || []);
                    // 🚀 إضافة الخاصية هنا ضروري جداً
                    this.salesOrders = list.map(so => ({
                        ...so,
                        lines: so.lines || [],
                        showDetails: false
                    }));
                }
            } catch (e) { console.error("Error fetching SOs:", e); }
        },

        async fetchSalesInvoices() {
            const url = this.activeOpcoId ? `/api/sales-invoices/?opco=${this.activeOpcoId}` : '/api/sales-invoices/';
            try {
                const res = await fetch(url);
                if (res.ok) this.salesInvoices = await res.json();
            } catch (e) { console.error("Error fetching sales invoices:", e); }
        },

        hasUnbilledLines(so) {
            if (!so) return false;
            if (Array.isArray(so.lines) && so.lines.length > 0) {
                return so.lines.some(l => {
                    const qty = parseFloat(l.quantity || 0);
                    const billed = parseFloat(l.billed_quantity || 0);
                    return (qty - billed) > 0.0001;
                });
            }
            return !(so.invoices_count > 0 || (so.invoices && so.invoices.length > 0));
        },

        async generateInvoice(so) {
            this.showToast(this.isArabic ? "جاري إصدار الفاتورة..." : "Generating invoice...", "success");
            try {
                const res = await fetch(`/api/sales-orders/${so.id}/generate_invoice/`, {
                    method: 'POST',
                    headers: {
                        'X-CSRFToken': this.getCookie('csrftoken'),
                        'Content-Type': 'application/json'
                    }
                });
                const data = await res.json();
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم إصدار الفاتورة بنجاح" : "Invoice generated successfully", "success");
                    await this.fetchSalesOrders();
                    await this.fetchSalesInvoices();
                    await this.fetchCustomers(); // لتحديث أرصدة العملاء فوراً
                    // تحديث النافذة المفتوحة فوراً بدون الحاجة لإعادة فتحها
                    if (this.showModal && this.modalType === 'salesorder' && this.forms.salesorder && Number(this.forms.salesorder.id) === Number(so.id)) {
                        const updated = (this.salesOrders || []).find(o => Number(o.id) === Number(so.id));
                        if (updated) {
                            const activeTab = this.forms.salesorder.activeTab || 'items';
                            this.forms.salesorder = { ...JSON.parse(JSON.stringify(updated)), activeTab };
                        }
                    }
                } else {
                    this.showToast(data.error || (this.isArabic ? "فشل إصدار الفاتورة" : "Failed to generate invoice"), "error");
                }
            } catch (e) {
                console.error("Error generating invoice:", e);
                this.showToast("Network Error", "error");
            }
        },

        async fetchPayments() {
            try {
                const res = await fetch('/api/customer-payments/');
                if (res.ok) this.customerPayments = await res.json();
            } catch (e) {
                console.error("Error fetching payments:", e);
            }
        },
        translateStatus(status) {
            const key = String(status || '').trim().toUpperCase();
            if (!key) return '';
            const map = {
                DRAFT: this.isArabic ? 'مسودة' : 'Draft',
                CONFIRMED: this.isArabic ? 'مؤكد' : 'Confirmed',
                RELEASED: this.isArabic ? 'معتمد' : 'Released',
                APPROVED: this.isArabic ? 'معتمد' : 'Approved',
                PARTIAL_RECEIVED: this.isArabic ? 'استلام جزئي' : 'Partially Received',
                RECEIVED: this.isArabic ? 'تم الاستلام' : 'Received',
                SHIPPED: this.isArabic ? 'تم الشحن' : 'Shipped',
                DELIVERED: this.isArabic ? 'تم التسليم' : 'Delivered',
                UNPAID: this.isArabic ? 'غير مدفوعة' : 'Unpaid',
                PARTIAL: this.isArabic ? 'سداد جزئي' : 'Partial',
                PAID: this.isArabic ? 'مدفوعة' : 'Paid',
                POSTED: this.isArabic ? 'مرحّل' : 'Posted',
                SUBMITTED: this.isArabic ? 'معتمد' : 'Submitted',
                CANCELLED: this.isArabic ? 'ملغى' : 'Cancelled',
                IN_PROGRESS: this.isArabic ? 'قيد التنفيذ' : 'In Progress',
                COMPLETED: this.isArabic ? 'مكتمل' : 'Completed',
                ACTIVE: this.isArabic ? 'نشط' : 'Active',
                CLOSED: this.isArabic ? 'مغلق' : 'Closed',
                CONNECTED: this.isArabic ? 'متصل' : 'Connected',
                UNVERIFIED: this.isArabic ? 'غير متحقق' : 'Unverified',
                DISCONNECTED: this.isArabic ? 'غير متصل' : 'Disconnected',
                ERROR: this.isArabic ? 'خطأ اتصال' : 'Error',
                PENDING: this.isArabic ? 'قيد الانتظار' : 'Pending',
                PROCESSING: this.isArabic ? 'قيد التجهيز' : 'Processing',
                NEW: this.isArabic ? 'جديد' : 'New',
                PACKED: this.isArabic ? 'تم التغليف' : 'Packed',
                RETURNED: this.isArabic ? 'مرتجع' : 'Returned',
                SUCCESS: this.isArabic ? 'ناجح' : 'Success',
                FAILED: this.isArabic ? 'فشل' : 'Failed'
            };
            return map[key] || status;
        },

        // ==================== E-COMMERCE & OMNICHANNEL METHODS ====================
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
                const res = await fetch(url, {
                    method: isEdit ? 'PATCH' : 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCsrfToken() },
                    body: JSON.stringify(payload)
                });
                if (res.ok) {
                    this.showEcommerceChannelModal = false;
                    this.showToast(this.isArabic ? 'تم حفظ قناة البيع بنجاح' : 'Sales channel saved successfully', 'success');
                    await this.fetchEcommerceData();
                } else {
                    const err = await res.json().catch(() => ({}));
                    this.showToast(err.detail || JSON.stringify(err), 'error');
                }
            } catch (e) {
                this.showToast(this.isArabic ? 'تعذر حفظ القناة' : 'Failed to save channel', 'error');
            }
        },
        async deleteEcommerceChannel(id) {
            if (!confirm(this.isArabic ? 'هل أنت متأكد من حذف هذه القناة؟' : 'Are you sure you want to delete this channel?')) return;
            try {
                const res = await fetch(`/api/ecommerce/channels/${id}/`, {
                    method: 'DELETE',
                    headers: { 'X-CSRFToken': this.getCsrfToken() }
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? 'تم حذف القناة' : 'Channel deleted', 'success');
                    await this.fetchEcommerceData();
                }
            } catch (e) {}
        },
        async testEcommerceChannel(ch) {
            this.ecommerceSyncingId = ch.id;
            try {
                const res = await fetch(`/api/ecommerce/channels/${ch.id}/test-connection/`, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCsrfToken() }
                });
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
                const res = await fetch(`/api/ecommerce/channels/${ch.id}/sync-orders/`, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCsrfToken() }
                });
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
                const res = await fetch(`/api/ecommerce/channels/${ch.id}/push-inventory/`, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCsrfToken() }
                });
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
                const res = await fetch('/api/ecommerce/mappings/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCsrfToken() },
                    body: JSON.stringify(payload)
                });
                if (res.ok) {
                    this.showEcommerceMappingModal = false;
                    this.showToast(this.isArabic ? 'تم حفظ ربط الصنف بنجاح' : 'Product mapping saved', 'success');
                    await this.fetchEcommerceData();
                } else {
                    const err = await res.json().catch(() => ({}));
                    this.showToast(JSON.stringify(err), 'error');
                }
            } catch (e) {}
        },
        async deleteEcommerceMapping(id) {
            if (!confirm(this.isArabic ? 'حذف ربط هذا الصنف؟' : 'Delete this SKU mapping?')) return;
            try {
                const res = await fetch(`/api/ecommerce/mappings/${id}/`, {
                    method: 'DELETE',
                    headers: { 'X-CSRFToken': this.getCsrfToken() }
                });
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
            const total = unitPrice * qty;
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
                subtotal: total,
                grand_total: total,
                lines: mat ? [{
                    material: mat.id,
                    external_sku: mat.sku || mat.code || '',
                    product_name: mat.name,
                    quantity: qty,
                    unit_price: unitPrice,
                    line_total: total
                }] : []
            };
            try {
                const res = await fetch('/api/ecommerce/orders/', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCsrfToken() },
                    body: JSON.stringify(payload)
                });
                if (res.ok) {
                    this.showEcommerceOrderModal = false;
                    this.showToast(this.isArabic ? 'تم تسجيل الطلب الإلكتروني' : 'E-Commerce order created', 'success');
                    await this.fetchEcommerceData();
                } else {
                    const err = await res.json().catch(() => ({}));
                    this.showToast(JSON.stringify(err), 'error');
                }
            } catch (e) {}
        },
        async convertEcommerceOrderToSO(ord) {
            try {
                const res = await fetch(`/api/ecommerce/orders/${ord.id}/convert-to-so/`, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCsrfToken() }
                });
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
        },

        getStatusClass(status) {
            const classes = {
                'DRAFT': 'bg-slate-50 text-slate-500 border-slate-200',
                'CONFIRMED': 'bg-blue-50 text-blue-600 border-blue-200',
                'DELIVERED': 'bg-emerald-50 text-emerald-600 border-emerald-200',
                'SHIPPED': 'bg-indigo-50 text-indigo-600 border-indigo-200',
                'UNPAID': 'bg-rose-50 text-rose-600 border-rose-200',
                'PAID': 'bg-emerald-50 text-emerald-600 border-emerald-200',
                'PARTIAL': 'bg-amber-50 text-amber-600 border-amber-200',
                'CANCELLED': 'bg-red-50 text-red-600 border-red-200'
            };
            return classes[status] || 'bg-slate-50 text-slate-400 border-slate-200';
        },
        formatNumber(num) {
            return parseFloat(num || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        },

        async fetchVendors() {
            try {
                const url = this.activeOpcoId
                    ? `/api/vendors/?opco=${this.activeOpcoId}`
                    : '/api/vendors/';
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    this.vendors = Array.isArray(data) ? data : (data.results || []);
                }
            } catch (e) {
                console.error("Error fetching vendors:", e);
            }
        },

        async fetchVendorLedger(vendor) {
            this.loading = true;
            try {
                const res = await fetch(`/api/vendors/${vendor.id}/ledger/`);
                if (res.ok) {
                    this.vendorLedger = await res.json();
                    this.selectedVendor = vendor;
                    this.view = 'vendor_ledger';
                }
            } catch (e) {
                console.error("Error fetching ledger:", e);
                this.showToast(this.isArabic ? "خطأ في جلب كشف الحساب" : "Error fetching ledger", 'error');
            } finally {
                this.loading = false;
            }
        },

        viewContactLedger() {
            if (this.forms.stock_entry.receipt_type === 'PURCHASE' && this.forms.stock_entry.contact_id) {
                const vendor = this.vendors.find(v => v.id === this.forms.stock_entry.contact_id);
                if (vendor) {
                    this.vendorsListBackView = 'restaurant_pos_module';
                    this.showModal = false;
                    this.fetchVendorLedger(vendor);
                }
            }
        },

        calculatePOTotal(po) {
            if (!po.lines || po.lines.length === 0) return '0.00';
            const total = po.lines.reduce((sum, line) => sum + (line.quantity * line.unit_price), 0);
            return total.toFixed(2);
        },

        // 🚀 إضافة دالة الطباعة (Print)
        printPO(poId) {
            this.showToast(this.isArabic ? "جاري تحضير ملف الطباعة..." : "Preparing document...", "success");
            window.open(`/api/print/po/${poId}/`, '_blank');
        },

        printSO(id) {
            window.open(`/api/print/so/${id}/`, '_blank');
        },

        printGRN(receiptId) {
            this.showToast(this.isArabic ? "جاري تجهيز إذن الاستلام للطباعة..." : "Preparing GRN document...", "success");
            window.open(`/api/print/grn/${receiptId}/`, '_blank');
        },

        printDirectMove(moveId) {
            this.showToast(this.isArabic ? "جاري تجهيز إذن الحركة للطباعة..." : "Preparing Stock Move document...", "success");
            window.open(`/api/wms/moves/${moveId}/print/`, '_blank');
        },

        printDelivery(deliveryId) {
            if (!deliveryId || deliveryId === 'undefined') {
                this.showToast(this.isArabic ? "خطأ: رقم الإذن غير موجود" : "Error: Delivery ID is missing", 'error');
                return;
            }
            this.showToast(this.isArabic ? "جاري تجهيز إذن الصرف للطباعة..." : "Preparing Delivery Note...", "success");
            window.open(`/api/print/delivery/${deliveryId}/`, '_blank');
        },

        printInvoice(invoiceId) {
            if (!invoiceId || invoiceId === 'undefined') {
                this.showToast(this.isArabic ? "خطأ: رقم الفاتورة غير موجود" : "Error: Invoice ID is missing", 'error');
                return;
            }
            this.showToast(this.isArabic ? "جاري تجهيز فاتورة المبيعات للطباعة..." : "Preparing Invoice Document...", "success");
            window.open(`/api/print/invoice/${invoiceId}/`, '_blank');
        },

        openDeliveryNoteModal(del, so = null) {
            if (!del) return;
            this.selectedDeliveryNote = del;
            this.selectedDeliveryNoteSO = so;
            this.deliveryActiveTab = 'operations';
            this.showDeliveryNoteModal = true;
        },

        closeDeliveryNoteModal() {
            this.showDeliveryNoteModal = false;
            this.selectedDeliveryNote = null;
            this.selectedDeliveryNoteSO = null;
        },

        navigateToInventoryDelivery(del) {
            this.showDeliveryNoteModal = false;
            this.showModal = false;
            this.view = 'inventory_module';
            this.inventoryTab = 'moves';
            this.showToast(this.isArabic ? `الانتقال إلى سجل حركات المستودع` : `Navigating to Warehouse Moves`, 'info');
        },

        openSalesInvoiceModal(inv, so = null) {
            if (!inv) return;
            this.selectedSalesInvoice = inv;
            this.selectedSalesInvoiceSO = so;
            this.invoiceActiveTab = 'lines';
            this.showSalesInvoiceModal = true;
        },

        closeSalesInvoiceModal() {
            this.showSalesInvoiceModal = false;
            this.selectedSalesInvoice = null;
            this.selectedSalesInvoiceSO = null;
        },

        openSODeliveries(so) {
            if (!so) return;
            let dels = so.deliveries || [];
            if ((!dels || dels.length === 0) && so.id) {
                const found = (this.salesOrders || []).find(o => o.id === so.id);
                if (found && found.deliveries && found.deliveries.length) {
                    dels = found.deliveries;
                    so.deliveries = dels;
                }
            }
            if (dels && dels.length > 0) {
                this.openDeliveryNoteModal(dels[0], so);
            } else {
                if (so.status === 'CONFIRMED' || so.status === 'SHIPPED') {
                    this.startDelivery(so);
                } else {
                    this.showToast(this.isArabic ? "لا توجد أذون صرف بعد. يجب اعتماد أمر البيع أولاً" : "No delivery notes yet. Order must be confirmed first", "info");
                }
            }
        },

        openSOInvoices(so) {
            if (!so) return;
            let invs = so.invoices || [];
            if ((!invs || invs.length === 0) && so.id) {
                const found = (this.salesOrders || []).find(o => o.id === so.id);
                if (found && found.invoices && found.invoices.length) {
                    invs = found.invoices;
                    so.invoices = invs;
                }
            }
            if (invs && invs.length > 0) {
                this.openSalesInvoiceModal(invs[0], so);
            } else {
                if (so.status === 'CONFIRMED' || so.status === 'SHIPPED') {
                    this.generateInvoice(so);
                } else {
                    this.showToast(this.isArabic ? "لا توجد فواتير بعد. يمكنك إصدار فاتورة الآن" : "No invoices yet. You can generate one now", "info");
                }
            }
        },

        async postInvoiceToGL(inv) {
            if (!inv) return;
            try {
                this.loading = true;
                const res = await fetch(`/api/sales-invoices/${inv.id}/post-gl/`, {
                    method: 'POST',
                    headers: {
                        'X-CSRFToken': this.getCookie('csrftoken'),
                        'Content-Type': 'application/json'
                    }
                });
                const data = await res.json();
                if (res.ok) {
                    this.showToast(data.message || (this.isArabic ? "تم ترحيل الفاتورة للدفتر العام بنجاح" : "Invoice posted to GL successfully"), "success");
                    inv.is_posted = true;
                    if (this.selectedSalesInvoice) this.selectedSalesInvoice.is_posted = true;
                    await this.fetchSalesOrders();
                    await this.fetchSalesInvoices();
                } else {
                    this.showToast(data.error || (this.isArabic ? "فشل الترحيل للدفتر العام" : "Failed to post to GL"), "error");
                }
            } catch (e) {
                console.error("Error posting invoice to GL:", e);
                this.showToast("Network Error", "error");
            } finally {
                this.loading = false;
            }
        },

        // 🚀 1. الدالة اللي كانت مفقودة وعاملة الإيرور (ربط الانتر)
        processBarcodeManual() {
            if (!this.barcodeQuery) return;
            this.processScannedBarcode(this.barcodeQuery.trim());
        },

        // 🚀 2. دالة تشغيل الكاميرا (النسخة الذكية لـ EAN-13)
        startCameraScan() {
            if (typeof Html5Qrcode === 'undefined') {
                this.showToast(this.isArabic ? "مكتبة قارئ الباركود غير محملة" : "Barcode scanner library not available", 'error');
                return;
            }
            this.isScanning = true;
            this.$nextTick(() => {
                const readerElem = document.getElementById("reader");
                if (!readerElem) {
                    this.showToast(this.isArabic ? "عنصر الكاميرا غير متوفر في هذه الشاشة" : "Camera element not found", 'error');
                    this.isScanning = false;
                    return;
                }

                if (this.scannerInstance) {
                    try { this.scannerInstance.clear(); } catch (e) { }
                }

                try {
                    const formats = typeof Html5QrcodeSupportedFormats !== 'undefined' ? [Html5QrcodeSupportedFormats.EAN_13] : undefined;
                    this.scannerInstance = new Html5Qrcode("reader", formats ? { formatsToSupport: formats } : undefined);

                    const config = {
                        fps: 10,
                        qrbox: { width: 300, height: 120 },
                        experimentalFeatures: {
                            useBarCodeDetectorIfSupported: true
                        }
                    };

                    this.scannerInstance.start(
                        { facingMode: "environment" },
                        config,
                        (decodedText) => {
                            if (this.scannerInstance && typeof Html5QrcodeScannerState !== 'undefined' && this.scannerInstance.getState() === Html5QrcodeScannerState.SCANNING) {
                                this.scannerInstance.pause();
                            }
                            this.processScannedBarcode(decodedText);
                        }
                    ).catch(err => {
                        console.error("Camera Error:", err);
                        this.showToast(this.isArabic ? "تعذر تشغيل الكاميرا" : "Could not start camera", 'error');
                        this.isScanning = false;
                    });
                } catch (err) {
                    console.error("Scanner Initialization Error:", err);
                    this.isScanning = false;
                }
            });
        },

        // 🚀 3. الدالة الذكية للبحث في قاعدة البيانات ثم أمر التوريد
        processScannedBarcode(barcode) {
            if (!barcode) return;
            const cleanCode = barcode.toString().trim();

            if (!this.forms.stock_entry.items) {
                this.forms.stock_entry.items = [];
            }

            const matchedMaterial = (this.materials_list || []).find(
                m => (m.barcode && m.barcode.toString().trim() === cleanCode) ||
                    (m.sku && m.sku.toString().trim().toLowerCase() === cleanCode.toLowerCase()) ||
                    (m.id && m.id.toString() === cleanCode)
            );

            if (!matchedMaterial) {
                this.showToast(this.isArabic ? `الباركود (${cleanCode}) غير مسجل في بيانات الأصناف!` : `Barcode (${cleanCode}) not registered!`, 'error');
                this.barcodeQuery = '';
                if (this.scannerInstance && this.isScanning) {
                    setTimeout(() => this.scannerInstance.resume(), 1500);
                }
                return;
            }

            const foundItemInPO = this.forms.stock_entry.items.find(
                item => item.material_id === matchedMaterial.id || item.sku === matchedMaterial.sku || (item.material && Number(item.material) === Number(matchedMaterial.id))
            );

            if (foundItemInPO) {
                this.scannedItemData = {
                    material_id: foundItemInPO.material_id || matchedMaterial.id,
                    material_name: foundItemInPO.material_name || matchedMaterial.name,
                    sku: foundItemInPO.sku || matchedMaterial.sku,
                    ordered_qty: foundItemInPO.ordered_qty || 999,
                    scan_qty: 1
                };
                this.showQtyModal = true;
                this.barcodeQuery = '';

                setTimeout(() => {
                    if (this.$refs.qtyInput) {
                        this.$refs.qtyInput.focus();
                        this.$refs.qtyInput.select();
                    }
                }, 400);

            } else {
                this.forms.stock_entry.items.push({
                    material_id: matchedMaterial.id,
                    material: matchedMaterial.id,
                    material_name: matchedMaterial.name,
                    sku: matchedMaterial.sku,
                    ordered_qty: 1,
                    received_qty: 1,
                    unit_cost: matchedMaterial.standard_price || 0
                });
                this.showToast(this.isArabic ? `تم إضافة الصنف: ${matchedMaterial.name}` : `Added item: ${matchedMaterial.name}`, 'success');
                this.barcodeQuery = '';
                if (this.scannerInstance && this.isScanning) {
                    setTimeout(() => this.scannerInstance.resume(), 1000);
                }
            }
        },

        // 🚀 4. تأكيد الكمية
        confirmScannedQty() {
            const itemIndex = this.forms.stock_entry.items.findIndex(
                i => i.material_id === this.scannedItemData.material_id
            );

            if (itemIndex !== -1) {
                const item = this.forms.stock_entry.items[itemIndex];
                const balance = item.ordered_qty - (item.received_before || 0);
                const addedQty = parseFloat(this.scannedItemData.scan_qty) || 1;
                const currentInForm = parseFloat(item.received_qty) || 0;

                // 🛡️ صمام الأمان: منع استلام كمية أكبر من المتبقي
                if ((currentInForm + addedQty) > balance) {
                    this.showToast(
                        this.isArabic
                            ? `خطأ: الكمية المتبقية هي ${balance} فقط!`
                            : `Error: Remaining balance is only ${balance}!`,
                        'error'
                    );
                    return; // وقف العملية
                }

                item.received_qty = currentInForm + addedQty;
                this.showToast(this.isArabic ? `تم إضافة ${addedQty}` : `Added ${addedQty}`, 'success');
            }

            this.closeQtyModal();
        },

        // 🚀 5. إغلاق النافذة
        closeQtyModal() {
            this.showQtyModal = false;
            if (this.scannerInstance && this.isScanning) {
                if (this.scannerInstance.getState() === Html5QrcodeScannerState.PAUSED) {
                    this.scannerInstance.resume();
                }
            }
        },

        // 🚀 6. إيقاف الكاميرا
        async stopScanner() {
            if (this.scannerInstance) {
                try {
                    await this.scannerInstance.stop();
                    this.scannerInstance = null;
                    this.isScanning = false;
                } catch (err) {
                    console.warn("Stop failed:", err);
                }
            }
        },

        // 🚀 دالة تحميل قالب الاستيراد (Template)
        downloadTemplate() {
            // أسماء الأعمدة (لازم الباك-إند يكون متبرمج يقرأ الأسماء دي بالظبط)
            const headers = ['SKU*', 'Name*', 'Category', 'Base_UOM', 'Barcode', 'Tracking'];

            // صف تجريبي عشان المستخدم يفهم الفورمات
            const exampleRow = ['ITEM-001', 'مثال: أسمنت بورتلاندي', 'Raw Materials', 'BAG', '123456789012', 'none'];

            // تجميع الملف
            let csvContent = "data:text/csv;charset=utf-8,\uFEFF"
                + headers.join(",") + "\n"
                + exampleRow.join(",");

            // إنشاء الرابط وتنزيل الملف
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", `Item_Import_Template.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();

            this.showToast(this.isArabic ? "تم تحميل قالب الاستيراد" : "Template downloaded", "success");
        },

        // 1. دوال التحكم في سطور أمر التوريد
        addPOLine() {
            if (!this.forms.po.lines) this.forms.po.lines = [];
            this.forms.po.lines.push({ material: '', uom: 'Unit', quantity: 1, unit_price: 0, discount_rate: 0, tax_rate: 15 });
        },
        removePOLine(index) {
            if (this.forms.po.lines && this.forms.po.lines.length > 1) {
                this.forms.po.lines.splice(index, 1);
            } else {
                this.showToast(this.isArabic ? "يجب أن يحتوي الأمر على صنف واحد على الأقل" : "PO must have at least one line", 'error');
            }
        },
        calculatePOLineTotal(line) {
            const qty = parseFloat(line.quantity) || 0;
            const rate = parseFloat(line.unit_price) || 0;
            const gross = qty * rate;
            const discRate = parseFloat(line.discount_rate) || 0;
            const discAmt = (gross * discRate) / 100;
            const net = Math.max(0, gross - discAmt);
            const taxRate = parseFloat(line.tax_rate !== undefined ? line.tax_rate : 15) || 0;
            const tax = (net * taxRate) / 100;
            return net + tax;
        },
        calculatePOSubtotal() {
            const lines = this.forms.po.lines || [];
            return lines.reduce((acc, l) => acc + ((parseFloat(l.quantity) || 0) * (parseFloat(l.unit_price) || 0)), 0);
        },
        calculatePODiscounts() {
            const lines = this.forms.po.lines || [];
            return lines.reduce((acc, l) => {
                const gross = (parseFloat(l.quantity) || 0) * (parseFloat(l.unit_price) || 0);
                const discRate = parseFloat(l.discount_rate) || 0;
                return acc + ((gross * discRate) / 100);
            }, 0);
        },
        calculatePOTax() {
            const lines = this.forms.po.lines || [];
            return lines.reduce((acc, l) => {
                const gross = (parseFloat(l.quantity) || 0) * (parseFloat(l.unit_price) || 0);
                const discRate = parseFloat(l.discount_rate) || 0;
                const net = Math.max(0, gross - (gross * discRate) / 100);
                const taxRate = parseFloat(l.tax_rate !== undefined ? l.tax_rate : 15) || 0;
                return acc + ((net * taxRate) / 100);
            }, 0);
        },
        calculatePOGrandTotal() {
            return this.calculatePOSubtotal() - this.calculatePODiscounts() + this.calculatePOTax();
        },
        onPOMaterialChange(line) {
            if (!line.material) return;
            const mat = (this.materials || this.materials_list || []).find(m => m.id === line.material);
            if (mat) {
                line.unit_price = mat.standard_price || mat.sales_price || 0;
                line.uom = mat.base_uom || 'Unit';
                line.tax_rate = mat.tax_rate !== undefined ? mat.tax_rate : 15;
            }
        },

        // --- Sales Order Line Management & Odoo Calculations ---
        addSalesOrderLine() {
            this.forms.salesorder.lines.push({ material: '', uom: 'Unit', quantity: 1, unit_price: 0, discount_rate: 0, tax_rate: 15 });
        },
        removeSalesOrderLine(index) {
            if (this.forms.salesorder.lines.length > 1) {
                this.forms.salesorder.lines.splice(index, 1);
            } else {
                this.showToast(this.isArabic ? "يجب أن يحتوي الأمر على صنف واحد على الأقل" : "SO must have at least one line", 'error');
            }
        },
        calculateLineTotal(line) {
            const qty = parseFloat(line.quantity) || 0;
            const rate = parseFloat(line.unit_price) || 0;
            const gross = qty * rate;
            const discRate = parseFloat(line.discount_rate) || 0;
            const discAmt = (gross * discRate) / 100;
            const net = Math.max(0, gross - discAmt);
            const taxRate = parseFloat(line.tax_rate) || 0;
            const tax = (net * taxRate) / 100;
            return net + tax;
        },
        calculateOrderSubtotal() {
            const lines = this.forms.salesorder.lines || [];
            return lines.reduce((acc, l) => acc + ((parseFloat(l.quantity) || 0) * (parseFloat(l.unit_price) || 0)), 0);
        },
        calculateOrderDiscounts() {
            const lines = this.forms.salesorder.lines || [];
            return lines.reduce((acc, l) => {
                const gross = (parseFloat(l.quantity) || 0) * (parseFloat(l.unit_price) || 0);
                const discRate = parseFloat(l.discount_rate) || 0;
                return acc + ((gross * discRate) / 100);
            }, 0);
        },
        calculateOrderTax() {
            const lines = this.forms.salesorder.lines || [];
            return lines.reduce((acc, l) => {
                const gross = (parseFloat(l.quantity) || 0) * (parseFloat(l.unit_price) || 0);
                const discRate = parseFloat(l.discount_rate) || 0;
                const net = Math.max(0, gross - (gross * discRate) / 100);
                const taxRate = parseFloat(l.tax_rate) || 0;
                return acc + ((net * taxRate) / 100);
            }, 0);
        },
        calculateOrderGrandTotal() {
            return this.calculateOrderSubtotal() - this.calculateOrderDiscounts() + this.calculateOrderTax();
        },
        onMaterialChange(line) {
            if (!line.material) return;
            const mat = (this.materials || this.materials_list || []).find(m => m.id === line.material || m.id === parseInt(line.material));
            if (mat) {
                line.unit_price = mat.sales_price || mat.standard_price || 0;
                line.uom = mat.base_uom || 'Unit';
                line.tax_rate = mat.tax_rate !== undefined ? mat.tax_rate : 15;
            }
        },
        async addCustomField(targetForm) {
            if (!targetForm.extra_data) targetForm.extra_data = {};
            if (typeof Swal !== 'undefined') {
                const { value: formValues } = await Swal.fire({
                    title: this.isArabic ? 'إضافة حقل مخصص جديد' : 'Add Custom Field',
                    html:
                        `<input id="swal-custom-key" class="swal2-input" placeholder="${this.isArabic ? 'اسم الحقل (مثال: مندوب المبيعات)' : 'Field Name (e.g. Sales Rep)'}">` +
                        `<input id="swal-custom-val" class="swal2-input" placeholder="${this.isArabic ? 'القيمة الافتراضية' : 'Default Value'}">`,
                    focusConfirm: false,
                    showCancelButton: true,
                    cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel',
                    confirmButtonText: this.isArabic ? 'إضافة' : 'Add',
                    preConfirm: () => {
                        return [
                            document.getElementById('swal-custom-key').value,
                            document.getElementById('swal-custom-val').value
                        ];
                    }
                });
                if (formValues && formValues[0]) {
                    const key = formValues[0].trim();
                    const val = formValues[1] ? formValues[1].trim() : '';
                    targetForm.extra_data[key] = val;
                    this.showToast(this.isArabic ? `تمت إضافة الحقل: ${key}` : `Added field: ${key}`, 'success');
                }
            } else {
                const key = prompt(this.isArabic ? 'اسم الحقل المخصص:' : 'Custom Field Name:');
                if (key) {
                    const val = prompt(this.isArabic ? 'القيمة:' : 'Value:') || '';
                    targetForm.extra_data[key] = val;
                }
            }
        },

        // --- Odoo Chatter & Collaboration Methods ---
        async fetchChatterMessages(model, objectId) {
            const m = model || this.activeChatterModel || (this.forms.po && this.forms.po.id ? 'purchaseorder' : '');
            const oid = objectId || this.activeChatterId || (this.forms.po && this.forms.po.id);
            if (!oid) return;
            try {
                const res = await fetch(`/api/chatter/?model=${m}&object_id=${oid}`);
                if (res.ok) {
                    const data = await res.json();
                    this.activeChatterMessages = Array.isArray(data) ? data : (data.results || []);
                }
            } catch (e) {
                console.error("Error fetching chatter messages:", e);
            }
        },

        async postChatterMessage(model, objectId, messageType = 'comment') {
            const m = model || this.activeChatterModel || (this.forms.po && this.forms.po.id ? 'purchaseorder' : '');
            const oid = objectId || this.activeChatterId || (this.forms.po && this.forms.po.id);
            if (!this.newChatterNote || this.newChatterNote.trim() === '') return;
            if (!oid) {
                this.showToast(this.isArabic ? "يرجى حفظ المستند أولاً قبل تسجيل الملاحظات" : "Please save document first before logging notes", 'warning');
                return;
            }
            try {
                this.loading = true;
                const csrf = this.getCookie('csrftoken');

                let metadata = {};
                if (this.chatterNotifyUserId) {
                    const cu = (this.companyUsers || []).find(u => u.user == this.chatterNotifyUserId || u.id == this.chatterNotifyUserId);
                    const userName = cu ? (cu.user_details ? (cu.user_details.first_name ? (cu.user_details.first_name + ' ' + (cu.user_details.last_name || '')) : cu.user_details.username) : ('User #' + cu.user)) : '';
                    metadata = {
                        notified_user_id: this.chatterNotifyUserId,
                        notified_user_name: userName
                    };
                }

                const res = await fetch('/api/chatter/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': csrf
                    },
                    body: JSON.stringify({
                        model: m,
                        object_id: oid,
                        message_type: messageType,
                        body: this.newChatterNote,
                        metadata: metadata,
                        opco: this.activeOpcoId
                    })
                });
                if (res.ok) {
                    this.newChatterNote = '';
                    this.chatterNotifyUserId = '';
                    this.showToast(this.isArabic ? "تم تسجيل الملاحظة بنجاح" : "Note logged successfully", 'success');
                    await this.fetchChatterMessages(m, oid);
                } else {
                    const err = await res.json().catch(() => ({}));
                    const msg = err.error || err.detail || Object.values(err)[0] || (this.isArabic ? "فشل تسجيل الملاحظة" : "Failed to log note");
                    this.showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
                }
            } catch (e) {
                console.error("Error posting chatter note:", e);
                this.showToast(this.isArabic ? "خطأ في الاتصال بالسيرفر" : "Network error", 'error');
            } finally {
                this.loading = false;
            }
        },

        async fetchActivities(model, objectId) {
            const m = model || this.activeChatterModel || (this.forms.po && this.forms.po.id ? 'purchaseorder' : '');
            const oid = objectId || this.activeChatterId || (this.forms.po && this.forms.po.id);
            if (!oid) return;
            try {
                const res = await fetch(`/api/activities/?model=${m}&object_id=${oid}`);
                if (res.ok) {
                    const data = await res.json();
                    this.activeActivities = (Array.isArray(data) ? data : (data.results || [])).filter(a => a.status === 'pending');
                }
            } catch (e) {
                console.error("Error fetching activities:", e);
            }
        },

        async scheduleActivity(model, objectId) {
            const m = model || this.activeChatterModel || (this.forms.po && this.forms.po.id ? 'purchaseorder' : '');
            const oid = objectId || this.activeChatterId || (this.forms.po && this.forms.po.id);
            if (!this.newActivity.summary || !this.newActivity.due_date) {
                this.showToast(this.isArabic ? "يرجى تحديد الملخص وتاريخ الاستحقاق" : "Please provide summary and due date", 'error');
                return;
            }
            if (!oid) {
                this.showToast(this.isArabic ? "يرجى حفظ المستند أولاً قبل جدولة الأنشطة" : "Please save document first before scheduling activities", 'warning');
                return;
            }
            try {
                this.loading = true;
                const csrf = this.getCookie('csrftoken');
                const res = await fetch('/api/activities/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': csrf
                    },
                    body: JSON.stringify({
                        model: m,
                        object_id: oid,
                        activity_type: this.newActivity.type || 'todo',
                        due_date: this.newActivity.due_date,
                        summary: this.newActivity.summary,
                        assigned_to: this.newActivity.assigned_to || null,
                        opco: this.activeOpcoId
                    })
                });
                if (res.ok) {
                    this.chatterMode = null;
                    this.newActivity = { type: 'todo', due_date: '', summary: '', note: '', assigned_to: null };
                    this.showToast(this.isArabic ? "تمت جدولة النشاط بنجاح" : "Activity scheduled", 'success');
                    await this.fetchActivities(m, oid);
                    await this.fetchMyActivities();
                } else {
                    const err = await res.json().catch(() => ({}));
                    const msg = err.error || err.detail || Object.values(err)[0] || (this.isArabic ? "فشل جدولة النشاط" : "Failed to schedule activity");
                    this.showToast(Array.isArray(msg) ? msg[0] : msg, 'error');
                }
            } catch (e) {
                console.error("Error scheduling activity:", e);
                this.showToast(this.isArabic ? "خطأ في الاتصال بالسيرفر" : "Network error", 'error');
            } finally {
                this.loading = false;
            }
        },
        async markActivityDone(actId) {
            try {
                const csrf = this.getCookie('csrftoken');
                const res = await fetch(`/api/activities/${actId}/`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': csrf
                    },
                    body: JSON.stringify({
                        status: 'done',
                        completed_at: new Date().toISOString()
                    })
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم إنجاز المهمة بنجاح" : "Activity marked as done", 'success');
                    await this.fetchMyActivities();
                    if (this.activeChatterModel && this.activeChatterId) {
                        await this.fetchActivities(this.activeChatterModel, this.activeChatterId);
                    }
                }
            } catch (e) {
                console.error("Error marking activity done:", e);
            }
        },

        async fetchMyActivities() {
            try {
                const res = await fetch('/api/activities/?my=1&status=pending');
                if (res.ok) {
                    const data = await res.json();
                    this.myPendingActivities = Array.isArray(data) ? data : (data.results || []);
                }
            } catch (e) {
                console.error("Error fetching my activities:", e);
            }
        },

        openActivityDocument(act) {
            if (!act || !act.object_id) return;
            this.showNotificationsDropdown = false;
            const model = (act.model_name || '').toLowerCase();
            if (model === 'purchaseorder' || model === 'po') {
                const targetPo = (this.purchase_orders || []).find(p => p.id === act.object_id || p.po_number === act.document_ref);
                if (targetPo) {
                    this.view = 'purchases';
                    this.openEditModal('po', targetPo);
                } else {
                    fetch(`/api/purchase-orders/${act.object_id}/`)
                        .then(r => r.json())
                        .then(poData => {
                            this.view = 'purchases';
                            this.openEditModal('po', poData);
                        }).catch(() => {
                            this.showToast(this.isArabic ? "تعذر فتح أمر الشراء" : "Cannot open PO", "error");
                        });
                }
            } else if (model === 'salesorder' || model === 'so') {
                const targetSo = (this.sales_orders || []).find(s => s.id === act.object_id);
                if (targetSo) {
                    this.view = 'sales';
                    this.openEditModal('salesorder', targetSo);
                }
            } else if (model === 'purchaseinvoice' || model === 'bill') {
                this.view = 'accounting';
                this.activeAccountingTab = 'purchase_invoices';
                this.openPurchaseInvoiceDetails({ id: act.object_id, invoice_number: act.document_ref });
            }
        },


        exportToExcel() {
            const list = this.filteredMaterials || [];
            if (list.length === 0) {
                this.showToast(this.isArabic ? "لا توجد بيانات لتصديرها" : "No data to export", "error");
                return;
            }

            const headers = this.isArabic
                ? ['المعرف', 'الكود (SKU)', 'اسم الصنف', 'التصنيف', 'وحدة القياس']
                : ['ID', 'SKU', 'Name', 'Category', 'UOM'];

            const rows = list.map(item => [
                item.id,
                item.sku || '---',
                item.name || '---',
                item.category || '---',
                item.base_uom || 'PCS'
            ]);

            let csvContent = "data:text/csv;charset=utf-8,\uFEFF"
                + headers.join(",") + "\n"
                + rows.map(e => e.join(",")).join("\n");

            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", `Items_Export.csv`);
            document.body.appendChild(link);
            link.click();
            link.remove();

            this.showToast(this.isArabic ? "تم التصدير بنجاح" : "Exported successfully", "success");
        },

        triggerImport() {
            this.$refs.excelInput.click();
        },

        async handleExcelImport(event) {
            const file = event.target.files[0];
            if (!file) return;

            const formData = new FormData();
            formData.append('file', file);
            formData.append('opco_id', this.activeOpcoId);

            try {
                this.loading = true;
                this.showToast(this.isArabic ? "جاري المعالجة..." : "Processing...", "success");

                const res = await fetch('/api/materials/import/', {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: formData
                });

                if (res.ok) {
                    await this.fetchMaterialsList(); // تحديث الداتا
                    this.showToast(this.isArabic ? "تم الاستيراد بنجاح" : "Imported successfully", "success");
                } else {
                    this.showToast(this.isArabic ? "فشل الاستيراد، تأكد من الملف" : "Import failed", "error");
                }
            } catch (e) {
                this.showToast("Network Error", "error");
            } finally {
                this.loading = false;
                event.target.value = '';
            }
        },

        getOpcoName(opcoId) {
            const opco = this.allOpcos.find(o => o.id === opcoId);
            return opco ? opco.name : '...';
        },

        getOperationTitle() {
            const titles = {
                'po_receipt': this.isArabic ? 'إضافة من أمر توريد' : 'Purchase Receipt',
                'mrp_receipt': this.isArabic ? 'إضافة من أمر تصنيع' : 'Production Receipt',
                'so_return': this.isArabic ? 'مرتجع من أمر بيع' : 'Sales Return',
                'incoming_transfer': this.isArabic ? 'استلام تحويل مخزني' : 'Incoming Transfer',
                'so_delivery': this.isArabic ? 'صرف لأمر بيع' : 'Sales Delivery',
                'internal_transfer': this.isArabic ? 'تحويل مخزني داخلي' : 'Internal Transfer',
                'mrp_issue': this.isArabic ? 'صرف لأمر تصنيع' : 'Material Issue for Production',
                'scrap': this.isArabic ? 'تسجيل هالك' : 'Scrap Entry',
                'po_return': this.isArabic ? 'مردودات مشتريات' : 'Purchase Return'
            };
            return titles[this.activeOperation] || (this.isArabic ? 'عملية مخزنية' : 'Stock Operation');
        },

        startOperation(type) {
            this.activeOperation = type;
            // 🚀 لو العملية هي استلام من مورد، نادي أوامر التوريد فوراً
            if (type === 'po_receipt') {
                this.fetchPendingPOs();
            }
            // 🚚 لو العملية هي صرف لبيع، نادي أوامر البيع فوراً
            if (type === 'so_delivery') {
                this.fetchPendingSOs();
            }

            if (!this.forms.stock_entry) {
                this.forms.stock_entry = { items: [], po_id: '', so_id: '' };
            } else {
                this.forms.stock_entry.items = [];
                this.forms.stock_entry.po_id = '';
                this.forms.stock_entry.so_id = '';
            }
        },

        goBackToOperations() {
            // 1. إيقاف الكاميرا فوراً وبشكل صحيح
            if (this.isScanning) {
                // بننادي على المكتبة عشان توقف المسح وتنظف الـ DOM
                const html5QrCode = new Html5Qrcode("reader");
                if (html5QrCode.isScanning) {
                    html5QrCode.stop().then(() => {
                        console.log("Camera Stopped");
                    }).catch(err => {
                        console.warn("Stop failed:", err);
                    });
                }
            }

            // 2. تصفير كل الحالات (الـ Variables)
            this.activeOperation = null;
            this.isScanning = false;
            this.barcodeQuery = '';

            // تصفير بيانات الاستلام عشان لو فتحت أمر توريد تاني ميبقاش فيه داتا قديمة
            this.forms.stock_entry = {
                po_id: '',
                items: []
            };

            // إخفاء أي رسائل Toast قديمة
            this.loading = false;
        },

        // 🚀 إضافة اللوجيك الذكي لجلب الـ PO وتحديد الرف بناءً على الشركة وتعبئة البيانات بالكامل
        async fetchPODetails() {
            const poId = this.forms.stock_entry.po_id;
            if (!poId) return;

            try {
                this.loading = true;
                const res = await fetch(`/api/orders/${poId}/`);
                const data = await res.json();
                const currentOpcoId = parseInt(this.activeOpcoId);

                // 🚀 تحديد نوع الحركة "إضافة" فور اختيار الأمر
                this.forms.stock_entry.move_type = 'IN';

                this.forms.stock_entry.items = (data.lines || []).map(i => {
                    const materialId = typeof i.material === 'object' ? i.material.id : i.material;
                    const material = (this.materials_list || []).find(m => m.id === materialId);

                    // استخراج الرف الافتراضي
                    let autoSelectedBin = i.default_bin || '';
                    if (!autoSelectedBin && material?.company_assignments) {
                        const assign = material.company_assignments.find(a => parseInt(a.opco_id) === currentOpcoId);
                        autoSelectedBin = assign?.primary_bin || (assign?.bins?.length > 0 ? assign.bins[0] : '');
                    }
                    if (!autoSelectedBin && this.bins && this.bins.length > 0) {
                        const opcoBins = this.bins.filter(b => !b.plant_details || !b.plant_details.opco || Number(b.plant_details.opco) === currentOpcoId);
                        autoSelectedBin = (opcoBins.length > 0 ? opcoBins[0].id : this.bins[0].id);
                    }

                    const ordered = parseFloat(i.quantity || 0);
                    const recBefore = parseFloat(i.received_qty !== undefined ? i.received_qty : (i.received_quantity || 0));
                    const remaining = i.remaining_quantity !== undefined ? parseFloat(i.remaining_quantity) : Math.max(0, ordered - recBefore);

                    return {
                        material_id: materialId,
                        material_name: i.material_name || material?.name || 'Unknown',
                        sku: i.material_sku || material?.sku || 'N/A',
                        ordered_qty: ordered,          // الطلب الأصلي
                        received_before: recBefore,    // المستلم سابقاً (من السيرفر)
                        received_qty: remaining > 0 ? remaining : ordered, // 🚀 تعبئة الكمية الحالية بالكمية المتبقية تلقائياً لتكون الداتا كاملة وجاهزة
                        bin_id: autoSelectedBin
                    };
                });

                this.showToast(this.isArabic ? "تم تحميل تفاصيل الأمر والكميات المتبقية بالكامل" : "PO details and remaining quantities loaded", 'success');
            } catch (e) {
                this.showToast(this.isArabic ? "خطأ في جلب البيانات" : "Fetch error", 'error');
            } finally {
                this.loading = false;
            }
        },

        // 🚀 دالة جلب تفاصيل أمر البيع للصرف (SO Delivery)
        async fetchSODetailsForDelivery() {
            const soId = this.forms.stock_entry.so_id;
            if (!soId) return;

            try {
                this.loading = true;
                const res = await fetch(`/api/wms/sales-orders/${soId}/`);
                const data = await res.json();
                const currentOpcoId = parseInt(this.activeOpcoId);

                // تحديد نوع الحركة "صرف" فور اختيار الأمر
                this.forms.stock_entry.move_type = 'OUT';

                this.forms.stock_entry.items = (data.items || []).map(i => {
                    const materialId = typeof i.material_id === 'object' ? i.material_id.id : (i.material_id || i.material);
                    const material = (this.materials_list || []).find(m => m.id === materialId);

                    // استخراج الرف الرئيسي لجلبه كافتراضي للصرف
                    let autoSelectedBin = '';
                    if (material?.company_assignments) {
                        const assign = material.company_assignments.find(a => parseInt(a.opco_id) === currentOpcoId);
                        autoSelectedBin = assign?.primary_bin || (assign?.bins?.length > 0 ? assign.bins[0] : '');
                    }
                    if (!autoSelectedBin && this.bins && this.bins.length > 0) {
                        const opcoBins = this.bins.filter(b => !b.plant_details || !b.plant_details.opco || Number(b.plant_details.opco) === currentOpcoId);
                        autoSelectedBin = (opcoBins.length > 0 ? opcoBins[0].id : this.bins[0].id);
                    }

                    const ordered = parseFloat(i.ordered_qty || 0);
                    const recBefore = parseFloat(i.received_qty || 0);
                    const remaining = Math.max(0, ordered - recBefore);

                    return {
                        material_id: materialId,
                        material_name: i.material_name || material?.name || 'Unknown',
                        sku: i.sku || material?.sku || 'N/A',
                        ordered_qty: ordered,          // الطلب الأصلي
                        received_before: recBefore,    // المصروف سابقاً (من السيرفر)
                        received_qty: remaining > 0 ? remaining : ordered, // تعبئة المتبقي تلقائياً
                        bin_id: autoSelectedBin
                    };
                });

                this.showToast(this.isArabic ? "تم تحميل تفاصيل أمر البيع والكميات المنصرفة" : "SO details and delivery history loaded", 'success');
            } catch (e) {
                this.showToast(this.isArabic ? "خطأ في جلب البيانات" : "Fetch error", 'error');
            } finally {
                this.loading = false;
            }
        },

        onPurchaseInvoiceVendorChange() {
            const selectedVendorId = this.forms.purchase_invoice.vendor;
            const currentPoId = this.forms.purchase_invoice.purchase_order;
            if (selectedVendorId && currentPoId) {
                const po = (this.purchase_orders || []).find(p => p.id === currentPoId) || (this.pending_pos || []).find(p => p.id === currentPoId);
                if (po) {
                    const vId = po.vendor && (typeof po.vendor === 'object' ? po.vendor.id : po.vendor);
                    if (String(vId) !== String(selectedVendorId)) {
                        this.forms.purchase_invoice.purchase_order = null;
                        this.forms.purchase_invoice.items = [];
                        this.forms.purchase_invoice.subtotal = 0;
                        this.forms.purchase_invoice.tax_amount = 0;
                        this.forms.purchase_invoice.grand_total = 0;
                    }
                }
            }
        },

        recalcInvoiceTotals() {
            const sub = parseFloat(this.forms.purchase_invoice.subtotal) || 0;
            const tax = parseFloat((sub * 0.15).toFixed(2));
            this.forms.purchase_invoice.tax_amount = tax;
            this.forms.purchase_invoice.grand_total = parseFloat((sub + tax).toFixed(2));
        },

        async onPurchaseInvoicePOSelected() {
            const poId = this.forms.purchase_invoice.purchase_order;
            if (!poId) {
                this.forms.purchase_invoice.items = [];
                return;
            }

            try {
                this.loading = true;
                let po = (this.purchase_orders || []).find(p => p.id === poId) || (this.pending_pos || []).find(p => p.id === poId);
                
                let lines = (po && po.lines) || [];
                if (!lines || lines.length === 0) {
                    const res = await fetch(`/api/orders/${poId}/`);
                    if (res.ok) {
                        po = await res.json();
                        lines = po.lines || [];
                    }
                }

                if (po && po.vendor) {
                    const vId = po.vendor && (typeof po.vendor === 'object' ? po.vendor.id : po.vendor);
                    this.forms.purchase_invoice.vendor = vId || po.vendor;
                }

                // حساب الكميات المستلمة فعلياً فقط
                const mappedItems = lines.map(l => {
                    const ordered = parseFloat(l.quantity || 0);
                    const received = parseFloat(l.received_qty !== undefined ? l.received_qty : (l.received_quantity !== undefined ? l.received_quantity : 0));
                    const unitPrice = parseFloat(l.unit_price || 0);
                    const billedTotal = parseFloat((received * unitPrice).toFixed(2));

                    return {
                        material: l.material,
                        material_name: l.material_name || (this.materials_list && this.materials_list.find(m => m.id === l.material)?.name) || 'Unknown Item',
                        sku: l.material_sku || (this.materials_list && this.materials_list.find(m => m.id === l.material)?.sku) || 'N/A',
                        ordered_qty: ordered,
                        received_qty: received,
                        unit_price: unitPrice,
                        line_total: billedTotal
                    };
                });

                this.forms.purchase_invoice.items = mappedItems;

                const subtotal = mappedItems.reduce((acc, curr) => acc + curr.line_total, 0);
                this.forms.purchase_invoice.subtotal = parseFloat(subtotal.toFixed(2));
                this.recalcInvoiceTotals();

                this.forms.purchase_invoice.extra_data = this.forms.purchase_invoice.extra_data || {};
                this.forms.purchase_invoice.extra_data.items = mappedItems;
                if (po) {
                    this.forms.purchase_invoice.extra_data.po_number = po.po_number;
                    this.forms.purchase_invoice.extra_data.po_id = po.id;
                    this.forms.purchase_invoice.po_number = po.po_number;
                }

                if (mappedItems.every(i => i.received_qty <= 0)) {
                    this.showToast(
                        this.isArabic 
                            ? "تنبيه: لم يتم تسجيل استلام مخزني لهذا الأمر بعد (الكميات المستلمة = 0)" 
                            : "Notice: No items have been received in the warehouse yet for this PO (Received = 0)", 
                        "warning"
                    );
                } else {
                    this.showToast(
                        this.isArabic 
                            ? `تم تحميل بيانات الأمر واحتساب الفاتورة على الكميات المستلمة ($${this.forms.purchase_invoice.grand_total})` 
                            : `PO loaded: Invoice calculated on received quantities ($${this.forms.purchase_invoice.grand_total})`, 
                        "success"
                    );
                }
            } catch (err) {
                console.error("Error loading PO for invoice:", err);
            } finally {
                this.loading = false;
            }
        },

        onPurchaseInvoicePOSelect() {
            return this.onPurchaseInvoicePOSelected();
        },

        async fetchPendingPOs() {
            try {
                const url = this.activeOpcoId
                    ? `/api/orders/?has_remaining=1&opco=${this.activeOpcoId}`
                    : '/api/orders/?has_remaining=1';
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    this.pending_pos = Array.isArray(data) ? data : (data.results || []);
                }
            } catch (e) {
                console.error("Error fetching POs:", e);
            }
        },

        async fetchPendingSOs() {
            try {
                const url = this.activeOpcoId
                   ? `/api/sales-orders/?status=CONFIRMED&opco=${this.activeOpcoId}`
                   : '/api/sales-orders/?status=CONFIRMED';
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    this.salesOrders = Array.isArray(data) ? data : (data.results || []);
                }
            } catch (e) {
                console.error("Error fetching SOs:", e);
            }
        },

        async fetchStockMoves() {
            try {
                const response = await fetch('/api/wms/moves/');
                if (response.ok) {
                    const data = await response.json();
                    this.inventoryMoves = data;
                }
            } catch (error) {
                console.error("Failed to load moves:", error);
            }
        },

        async validateReceipt() {
            const entry = this.forms.stock_entry;
            const isDelivery = this.activeOperation === 'so_delivery';

            // 1. التحقق من اختيار أمر التوريد / البيع
            if (!isDelivery && !entry.po_id) {
                this.showToast(this.isArabic ? "برجاء اختيار أمر توريد" : "Please select a PO", 'error');
                return;
            }
            if (isDelivery && !entry.so_id) {
                this.showToast(this.isArabic ? "برجاء اختيار أمر بيع" : "Please select a SO", 'error');
                return;
            }

            // 2. فلترة الأصناف المستلمة / المصروفة
            const itemsToProcess = entry.items.filter(i => parseFloat(i.received_qty) > 0);

            if (itemsToProcess.length === 0) {
                this.showToast(this.isArabic ? (isDelivery ? "يجب إدخال كمية صرف واحدة على الأقل" : "يجب إدخال كمية استلام واحدة على الأقل") : "Enter at least one quantity", 'error');
                return;
            }

            // 🚀 التحقق من الكميات المستلمة/المصروفة سابقا والمتبقية
            for (const item of itemsToProcess) {
                const balance = item.ordered_qty - (item.received_before || 0); // المتبقي الحقيقي
                if (item.received_qty > balance) {
                    this.showToast(
                        this.isArabic
                            ? `خطأ: الكمية المكتوبة لـ (${item.material_name}) وهي ${item.received_qty} أكبر من المتبقي في الأمر (${balance})`
                            : `Error: Quantity for ${item.material_name} exceeds remaining balance`,
                        'error'
                    );
                    return; // وقف العملية فوراً ومنع الإرسال للسيرفر
                }
            }

            // 3. التحقق من الرفوف
            const missingBins = itemsToProcess.filter(i => !i.bin_id);
            if (missingBins.length > 0) {
                this.showToast(this.isArabic ? "برجاء تحديد الرف لكل صنف" : "Select bins", 'error');
                return;
            }

            try {
                this.loading = true;

                // التمييز بين الاستلام والصرف (استخدام الروابط الموحدة الجديدة)
                const apiEndpoint = isDelivery ? '/api/stock-deliveries/' : '/api/stock-receipts/';
                const payload = {
                    opco: this.activeOpcoId,
                    items: itemsToProcess.map(item => ({
                        material: item.material_id, // تغيير material_id إلى material
                        quantity: item.received_qty,
                        storage_bin: item.bin_id    // تغيير bin_id إلى storage_bin
                    }))
                };

                if (isDelivery) {
                    payload.so = entry.so_id;
                } else {
                    payload.po = entry.po_id;
                }

                const response = await fetch(apiEndpoint, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify(payload)
                });

                const data = await response.json();

                if (response.ok) {
                    const docNumber = data.receipt_number || data.delivery_number || "NEW-DOC";

                    this.showToast(
                        this.isArabic ? `تم حفظ الإذن رقم ${docNumber} بنجاح` : `Document ${docNumber} saved`,
                        'success'
                    );

                    // طباعة الإذن فوراً
                    const printMsg = isDelivery ? "هل تريد طباعة إذن الصرف الآن؟" : "هل تريد طباعة إذن الإضافة الآن؟";
                    const printMsgEn = isDelivery ? "Print Delivery Note now?" : "Print GRN now?";
                    const { isConfirmed } = await Swal.fire({
                        title: this.isArabic ? 'طباعة المستند' : 'Print Document',
                        text: this.isArabic ? printMsg : printMsgEn,
                        icon: 'question',
                        showCancelButton: true,
                        confirmButtonColor: '#10b981',
                        cancelButtonColor: '#6c757d',
                        confirmButtonText: this.isArabic ? 'نعم، طباعة' : 'Yes, print',
                        cancelButtonText: this.isArabic ? 'لا' : 'No'
                    });
                    if (isConfirmed) {
                        if (isDelivery) {
                            this.printDelivery(data.id);
                        } else {
                            this.printGRN(data.id);
                        }
                    }

                    this.goBackToOperations();
                    await this.refreshAllData();

                } else {
                    throw new Error(data.error || "Server Error");
                }
            } catch (e) {
                console.error("Move Error:", e);
                this.showToast(e.message, 'error');
            } finally {
                this.loading = false;
            }
        },


        async quickAddVendor() {
            const vendorName = prompt(this.isArabic ? "أدخل اسم المورد الجديد:" : "Enter new vendor name:");
            if (!vendorName) return;

            // إنشاء كود مبدئي للمورد
            const vendorCode = "V-" + Math.floor(Math.random() * 3000);

            try {
                this.loading = true;
                const res = await fetch('/api/vendors/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ name: vendorName, code: vendorCode, opco: this.activeOpcoId })
                });

                if (res.ok) {
                    const newVendor = await res.json();
                    this.vendors.push(newVendor); // إضافته للقائمة فوراً
                    this.forms.po.vendor = newVendor.id; // اختياره تلقائياً في الفورم
                    this.showToast(this.isArabic ? "تم إضافة المورد بنجاح" : "Vendor added", "success");
                }
            } catch (e) {
                this.showToast("Error adding vendor", "error");
            } finally {
                this.loading = false;
            }
        },

        // 🚀 دالة تنسيق التاريخ عشان الجدول يظهر بشكل شيك وميضربش إيرور
        formatDate(dateStr) {
            if (!dateStr) return '---';
            const date = new Date(dateStr);
            return date.toLocaleDateString(this.isArabic ? 'ar-EG' : 'en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
        },
        formatTime(dateStr) {
            if (!dateStr) return '---';
            const date = new Date(dateStr);
            return date.toLocaleTimeString(this.isArabic ? 'ar-EG' : 'en-US', {
                hour: '2-digit',
                minute: '2-digit'
            });
        },

        // أضف هذه الدوال داخل methods
        addCompanyRow() {
            // التأكد من وجود الكائن والمصفوفة أولاً لتجنب الـ TypeError
            if (!this.forms.material.company_assignments) {
                this.forms.material.company_assignments = [];
            }

            this.forms.material.company_assignments.push({
                opco_id: '',
                bins: [],
                primary_bin: null
            });
        },

        getBinsByOpco(opcoId) {
            if (!opcoId) return [];
            return this.bins.filter(bin => {
                const plant = this.plants.find(p => p.id === bin.plant);
                return plant && parseInt(plant.opco) === parseInt(opcoId);
            });
        },

        addBinToRow(index, event) {
            const binId = parseInt(event.target.value);
            if (!binId) return;
            const row = this.forms.material.company_assignments[index];
            if (!row.bins.includes(binId)) {
                row.bins.push(binId);
            }
            event.target.value = ""; // تصفير الاختيار بعد الإضافة
        },

        removeBinFromRow(rowIndex, binId) {
            const row = this.forms.material.company_assignments[rowIndex];
            row.bins = row.bins.filter(id => id !== binId);
            if (row.primary_bin === binId) row.primary_bin = null;
        },

        getBinCodeById(binId) {
            const bin = this.bins.find(b => b.id === binId);
            return bin ? bin.code : '...';
        },

        // 🏗️ Component & BOM Integration Methods
        fetchHeaderMaterials() {
            fetch('/api/item-master/materials/header-materials/')
                .then(res => res.json())
                .then(data => {
                    this.headerMaterials = Array.isArray(data) ? data : [];
                })
                .catch(err => {
                    console.error('Error fetching header materials:', err);
                    this.headerMaterials = [];
                });
        },

        onToggleIsComponent() {
            if (this.forms.material.is_component) {
                if (!this.forms.material.component_definitions || this.forms.material.component_definitions.length === 0) {
                    this.addComponentRow();
                }
                this.fetchHeaderMaterials();
            }
        },

        addComponentRow() {
            if (!this.forms.material.component_definitions) {
                this.forms.material.component_definitions = [];
            }
            this.forms.material.component_definitions.push({
                header_material_id: '',
                bom_qty: 1.0,
                alternative_header_bom_no: 1
            });
            if (!this.headerMaterials || this.headerMaterials.length === 0) {
                this.fetchHeaderMaterials();
            }
        },

        removeComponentRow(index) {
            if (this.forms.material.component_definitions) {
                this.forms.material.component_definitions.splice(index, 1);
            }
        },

        onHeaderMaterialChange(row) {
            if (!row || !row.header_material_id || !this.headerMaterials) return;
            const selected = this.headerMaterials.find(m => String(m.id) === String(row.header_material_id));
            if (selected) {
                row.alternative_header_bom_no = selected.alternative_bom_no || 1;
            }
        },

        // 🚀 نظام التنبيهات الاحترافي (Item 15: رسائل الخطأ والتحذيرات لا تختفي إلا بعد الإقرار Acknowledgment)
        showToast(message, type = 'success') {
            console.log("Toast Triggered:", message, type);
            document.querySelectorAll('.custom-toast').forEach(el => el.remove());
            const isPersistent = (type === 'error' || type === 'warning');
            const toast = document.createElement('div');
            toast.className = `custom-toast ${type}`;
            toast.style.cssText = "position:fixed; top:50%; left:50%; transform:translate(-50%, -50%); z-index:99999; padding:22px 28px; color:white; border-radius:16px; text-align:center; min-width:280px; max-width:480px; box-shadow: 0 20px 45px rgba(0,0,0,0.35); font-family:inherit;";
            toast.style.backgroundColor = type === 'success' ? '#059669' : (type === 'warning' ? '#d97706' : '#dc2626');

            const ackButtonHtml = isPersistent ? `
                <div style="margin-top:16px;">
                    <button onclick="this.closest('.custom-toast').remove()" style="background:rgba(255,255,255,0.25); border:1px solid rgba(255,255,255,0.6); color:white; padding:7px 20px; border-radius:10px; font-weight:800; font-size:12px; cursor:pointer; transition:all 0.2s; box-shadow:0 2px 6px rgba(0,0,0,0.15);" onmouseover="this.style.background='rgba(255,255,255,0.4)'" onmouseout="this.style.background='rgba(255,255,255,0.25)'">
                        <i class="fas fa-check" style="margin-left:5px;"></i> ${this.isArabic ? 'إقرار / إغلاق' : 'Acknowledge'}
                    </button>
                </div>
            ` : '';

            toast.innerHTML = `
                <div class="toast-content">
                    <i class="fas ${type === 'success' ? 'fa-check-circle' : 'fa-exclamation-triangle'}" style="font-size: 2.5rem; margin-bottom:8px; display:inline-block;"></i>
                    <div style="margin-top:6px; font-weight:700; font-size:13px; line-height:1.6; word-break:break-word;">${message}</div>
                    ${ackButtonHtml}
                </div>
            `;
            document.body.appendChild(toast);

            if (!isPersistent) {
                setTimeout(() => {
                    toast.style.opacity = '0';
                    toast.style.transition = 'opacity 0.4s ease';
                    setTimeout(() => toast.remove(), 400);
                }, 3000);
            }
        },

        async switchCompany(companyId) {
            try {
                this.loading = true;
                const response = await fetch('/api/switch-company/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ company_id: companyId })
                });

                const data = await response.json();

                if (data.success) {
                    this.activeOpcoId = companyId;
                    window.location.reload();
                } else {
                    // ✅ استخدام التنبيه الاحترافي
                    this.showToast(this.isArabic ? "عذراً، لا تملك صلاحية الوصول لهذه الشركة" : "Access denied for this company", 'error');
                }
            } catch (error) {
                console.error("Switch Company Error:", error);
                this.showToast(this.isArabic ? "حدث خطأ أثناء التبديل" : "Error while switching", 'error');
            } finally {
                this.loading = false;
            }
        },

        getPlantNameByBin(binId) {
            const bin = this.bins.find(b => b.id === binId);
            if (!bin) return '...';
            const plant = this.plants.find(p => p.id === bin.plant);
            return plant ? plant.name : '...';
        },

        fixImagePath(path) {
            if (!path) return null;
            
            // If it's already a full URL or data URI, return as is
            if (path.startsWith('http') || path.startsWith('data:')) {
                return path;
            }

            // Clean up localhost paths from dev environments
            if (path.includes('localhost') || path.includes('127.0.0.1')) {
                const parts = path.split('/media/');
                if (parts.length > 1) path = parts[1];
            }

            // Ensure it starts with /media/
            let cleanPath = path;
            if (cleanPath.startsWith('/')) cleanPath = cleanPath.substring(1);
            if (!cleanPath.startsWith('media/')) {
                cleanPath = 'media/' + cleanPath;
            }
            
            return '/' + cleanPath;
        },

        getCookie(name) {
            let cookieValue = null;
            if (document.cookie && document.cookie !== '') {
                const cookies = document.cookie.split(';');
                for (let i = 0; i < cookies.length; i++) {
                    const cookie = cookies[i].trim();
                    if (cookie.substring(0, name.length + 1) === (name + '=')) {
                        cookieValue = decodeURIComponent(cookie.substring(name.length + 1));
                        break;
                    }
                }
            }
            return cookieValue;
        },

        getCsrfToken() {
            return this.getCookie('csrftoken');
        },

        syncGlobalConfig(opcoId) {
            if (!opcoId || this.allOpcos.length === 0) return;

            const active = this.allOpcos.find(o => o.id === parseInt(opcoId));
            if (active) {
                const finalLogo = this.fixImagePath(active.logo);
                let pModules = active.purchased_modules || [];
                if (typeof pModules === 'string') {
                    try { pModules = JSON.parse(pModules); } catch(e) { pModules = []; }
                }
                const parsedModules = Array.isArray(pModules) ? pModules : [];
                this.config = {
                    company_name: active.name || '',
                    is_holding: !!active.is_holding,
                    tax_id: active.tax_id || '',
                    cr_number: active.cr_number || '',
                    logo: finalLogo,
                    system_mode: active.system_mode || 'modular',
                    purchased_modules: parsedModules
                };
                this.systemMode = active.system_mode || 'modular';
                this.purchasedModules = parsedModules;
            }
        },

        async switchCompany(companyId) {
            if (!companyId) return;
            this.activeOpcoId = parseInt(companyId);
            this.syncGlobalConfig(this.activeOpcoId);
            await this.onOpcoChange();
            await this.refreshAllData();
            this.showToast(this.isArabic ? `تم التبديل إلى: ${this.config.company_name}` : `Switched to: ${this.config.company_name}`, 'success');
        },

        getMaterialDisplayName(m) {
            if (!m) return '';
            let name = m.name || '';
            if (m.variant_name && !name.includes(m.variant_name)) {
                name = `${name} (${m.variant_name})`;
            }
            if (m.sku) {
                name = this.isArabic ? `${name} — [ كود: ${m.sku} ]` : `${name} — [ SKU: ${m.sku} ]`;
            }
            return name;
        },

        getSelectedMaterial(id) {
            if (!id) return null;
            return (this.materials_list || []).find(m => Number(m.id) === Number(id)) || null;
        },

        getMaterialAssignedBins(material) {
            if (!material) return [];
            let binIds = [];
            if (material.company_assignments && material.company_assignments.length > 0) {
                material.company_assignments.forEach(ca => {
                    if (ca.bins && Array.isArray(ca.bins)) {
                        binIds.push(...ca.bins);
                    }
                });
            }
            if (material.stock_details && Array.isArray(material.stock_details)) {
                material.stock_details.forEach(st => {
                    if (st.bin_id) binIds.push(st.bin_id);
                });
            }
            const uniqueIds = [...new Set(binIds)];
            const allBins = (this.bins || []).filter(b => b.is_active !== false);
            if (uniqueIds.length === 0) return allBins;
            return allBins.filter(b => uniqueIds.includes(b.id)).map(b => {
                const plant = (this.allPlants || []).find(p => p.id === b.plant);
                return {
                    ...b,
                    plant_code: plant ? plant.code : '',
                    plant_name: plant ? plant.name : ''
                };
            });
        },

        getBinPlantName(binId) {
            if (!binId) return '-';
            const bin = (this.bins || []).find(b => b.id === binId);
            if (!bin) return '-';
            const plant = (this.allPlants || []).find(p => p.id === bin.plant);
            return plant ? `${plant.name} (${plant.code})` : '-';
        },

        openStockAdjustment(st = null) {
            if (st) {
                this.stockAdjustForm = {
                    bin_id: st.bin_id,
                    bin_code: st.bin,
                    current_quantity: parseFloat(st.quantity) || 0,
                    new_quantity: parseFloat(st.quantity) || 0,
                    reason: '',
                    is_new_bin: false
                };
            } else {
                this.stockAdjustForm = {
                    bin_id: '',
                    bin_code: '',
                    current_quantity: 0,
                    new_quantity: 0,
                    reason: '',
                    is_new_bin: true
                };
            }
            this.showStockAdjustModal = true;
        },

        async submitStockAdjustment() {
            const form = this.stockAdjustForm;
            if (!form.bin_id) {
                this.showToast(this.isArabic ? "برجاء اختيار الرف" : "Please select a bin", "error");
                return;
            }
            
            const diff = parseFloat(form.new_quantity) - parseFloat(form.current_quantity);
            if (diff === 0) {
                this.showToast(this.isArabic ? "لم تقم بتغيير الكمية" : "No quantity change detected", "info");
                this.showStockAdjustModal = false;
                return;
            }

            const moveType = diff > 0 ? 'IN' : 'OUT';
            const adjustQty = Math.abs(diff);

            // Construct payload for StockMove API
            const payload = {
                opco: this.activeOpcoId,
                receipt_type: 'ADJUSTMENT',
                move_type: moveType,
                manual_contact_name: form.reason || (this.isArabic ? "تسوية مخزنية" : "Stock Adjustment"),
                items: [
                    {
                        material_id: this.forms.material.id,
                        quantity: adjustQty,
                        bin_id: form.bin_id,
                        unit_cost: 0,
                        sales_price: 0
                    }
                ]
            };

            this.loading = true;
            try {
                const res = await fetch('/api/wms/moves/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify(payload)
                });

                if (res.ok) {
                    this.showToast(this.isArabic ? "تم تحديث الرصيد بنجاح" : "Stock adjusted successfully", "success");
                    this.showStockAdjustModal = false;
                    
                    // Reload active material stock details in the modal
                    await this.reloadMaterialStockDetails();
                    await this.refreshAllData();
                } else {
                    const errorText = await res.text();
                    this.showToast(this.isArabic ? "فشل التحديث: " + errorText : "Adjustment failed: " + errorText, "error");
                }
            } catch (e) {
                console.error("Stock adjustment error:", e);
                this.showToast(this.isArabic ? "حدث خطأ أثناء الاتصال بالسيرفر" : "Network error during adjustment", "error");
            } finally {
                this.loading = false;
            }
        },

        async reloadMaterialStockDetails() {
            const materialId = this.forms.material.id;
            if (!materialId) return;
            try {
                const res = await fetch(`/api/materials/${materialId}/`);
                if (res.ok) {
                    const updatedMaterial = await res.json();
                    this.forms.material.on_hand = updatedMaterial.on_hand || 0;
                    this.forms.material.stock_details = updatedMaterial.stock_details || [];
                }
            } catch (e) {
                console.error("Error reloading stock details:", e);
            }
        },

        startClock() { utils.methods.startClock(this); },
        triggerReadySystem() { utils.methods.triggerReadySystem(this); },

        handleImageUpload(event) {
            const file = event.target.files[0];
            if (!file) return;

            this.selectedFile = file;
            const reader = new FileReader();
            reader.onload = (e) => {
                this.imagePreview = e.target.result;
            };
            reader.readAsDataURL(file);

            if (this.modalType === 'material' || this.view === 'item_master') {
                itemMasterModule.methods.handleImageUpload(event, this);
            }
        },

        handleLogoUpload(event) {
            const file = event.target.files[0];
            if (file) {
                this.newLogoFile = file;
                const previewUrl = URL.createObjectURL(file);
                this.imagePreview = previewUrl;
                this.config.logo = previewUrl;
            }
        },

        async openItemCard(item) { await inventoryModule.methods.openItemCard(item, this); },
        async submitInternalTransfer() { await inventoryModule.methods.submitInternalTransfer(this); },
        addItemRow() { inventoryModule.methods.addItemRow(this); },
        removeItemRow(index) { inventoryModule.methods.removeItemRow(index, this); },
        async fetchSODetails() { await inventoryModule.methods.fetchSODetails(this); },
        onSOMaterialSelect() { inventoryModule.methods.onSOMaterialSelect(this); },

        getPlantsForOpco(id) { return orgModule.methods.getPlantsForOpco(this, id); },
        getLocationsForPlant(id) { return orgModule.methods.getLocationsForPlant(this, id); },
        getBinsForPlant(id) { return orgModule.methods.getBinsForPlant(this, id); },
        getBinsCount(id) { return orgModule.methods.getBinsCount(this, id); },
        handleDrop(targetType, parentId) { orgModule.methods.handleDrop(this, targetType, parentId); },
        onDragStart(type) { this.draggedType = type; },
        startDrag(type) { this.onDragStart(type); },

        toggleOrgItem(type, id) {
            const key = `${type}-${id}`;
            this.orgExpandedItems[key] = !this.orgExpandedItems[key];
            this.orgExpandedItems = { ...this.orgExpandedItems };
        },

        isOrgItemExpanded(type, id) {
            const key = `${type}-${id}`;
            if ((this.orgSearchQuery || '').trim() !== '') {
                return true;
            }
            if (this.orgExpandedItems[key] !== undefined) {
                return this.orgExpandedItems[key];
            }
            return type === 'opco';
        },

        editMaterial(material) {
            itemMasterModule.methods.editMaterial(material, this);
        },

        addRecipeLine() {
            itemMasterModule.methods.addRecipeLine(this);
        },

        addComboLine() {
            itemMasterModule.methods.addComboLine(this);
        },

        addVariantLine() {
            itemMasterModule.methods.addVariantLine(this);
        },

        editItem(type, item) {

            this.isEditing = true;
            this.modalType = type;
            this.showModal = true;

            if (type === 'category') {
                return this.openCategoryModal(item);
            } else if (type === 'material') {
                const itemData = JSON.parse(JSON.stringify(item));

                this.forms.material = {
                    id: itemData.id,
                    sku: itemData.sku,
                    name: itemData.name,
                    item_type: itemData.item_type || 'GOODS',
                    category: itemData.category,
                    item_type: itemData.item_type || 'GOODS',
                    base_uom: itemData.base_uom,
                    barcode: itemData.barcode,
                    tracking: itemData.tracking || 'none',
                    reorder_level: itemData.reorder_level || 0,
                    max_level: itemData.max_level || 0,
                    standard_price: itemData.standard_price || 0,
                    sales_price: itemData.sales_price || 0,
                    tax_rate: itemData.tax_rate || 15,
                    is_pos_item: itemData.is_pos_item || false,
                    is_ecommerce_item: itemData.is_ecommerce_item || false,
                    ecommerce_price: itemData.ecommerce_price !== null && itemData.ecommerce_price !== undefined ? itemData.ecommerce_price : '',
                    recipe_lines: itemData.recipe_lines || [],
                    // 🚀 POS & Recipe & Combo & Variants
                    is_combo: itemData.is_combo || false,
                    sale_group: itemData.sale_group || '',
                    expiry_date: itemData.expiry_date || null,
                    combo_lines: itemData.combo_lines || [],
                    allowed_terminals: itemData.allowed_terminals ? [...itemData.allowed_terminals] : [],
                    has_variants: itemData.has_variants || false,
                    variants: itemData.variants ? JSON.parse(JSON.stringify(itemData.variants)) : [],
                    // 🛒 Procurement & Vendor Integration
                    default_vendor: itemData.default_vendor || null,
                    vendor_part_number: itemData.vendor_part_number || '',
                    lead_time_days: itemData.lead_time_days !== undefined ? itemData.lead_time_days : 1,
                    // 🏗️ BOM & Component Integration
                    has_bom: itemData.has_bom || false,
                    alternative_bom_no: itemData.alternative_bom_no || 1,
                    is_component: itemData.is_component || false,
                    component_definitions: itemData.component_definitions ? JSON.parse(JSON.stringify(itemData.component_definitions)) : [],
                    // 🚀 التعديل الجوهري هنا لملء الجدول الديناميكي عند التعديل
                    // نحول البيانات المسطحة القادمة من السيرفر إلى مصفوفة الـ Assignments
                    company_assignments: itemData.company_assignments || [
                        {
                            opco_id: itemData.opco,
                            bins: itemData.plants_ids || [],
                            primary_bin: itemData.current_primary_bin || null
                        }
                    ]
                };
                this.fetchHeaderMaterials();

                if (item.image) {
                    this.imagePreview = this.fixImagePath(item.image);
                } else {
                    this.imagePreview = null;
                }
            } else if (type === 'salesorder') {
                const itemData = JSON.parse(JSON.stringify(item));
                this.forms.salesorder = {
                    ...itemData,
                    activeTab: 'items',
                    extra_data: itemData.extra_data || {},
                    lines: (itemData.lines && itemData.lines.length > 0) ? itemData.lines : [{ material: '', uom: 'Unit', quantity: 1, unit_price: 0, discount_rate: 0, tax_rate: 15 }]
                };
                this.activeChatterModel = 'salesorder';
                this.activeChatterId = itemData.id;
                this.fetchChatterMessages('salesorder', itemData.id);
                this.fetchActivities('salesorder', itemData.id);
            } else if (type === 'po') {
                const itemData = JSON.parse(JSON.stringify(item));
                this.forms.po = {
                    ...itemData,
                    activeTab: 'items',
                    extra_data: itemData.extra_data || {},
                    lines: (itemData.lines && itemData.lines.length > 0) ? itemData.lines : [{ material: '', uom: 'Unit', quantity: 1, unit_price: 0, discount_rate: 0, tax_rate: 15 }]
                };
                this.activeChatterModel = 'purchaseorder';
                this.activeChatterId = itemData.id;
                this.fetchChatterMessages('purchaseorder', itemData.id);
                this.fetchActivities('purchaseorder', itemData.id);
            } else if (type === 'rfq') {
                const itemData = JSON.parse(JSON.stringify(item));
                this.forms.rfq = {
                    ...itemData,
                    title: itemData.title || itemData.notes || '',
                    lines: (itemData.lines || []).map(l => ({
                        ...l,
                        selected: true,
                        quantity: parseFloat(l.quantity) || 1,
                        target_price: parseFloat(l.target_price) || 0
                    }))
                };
            } else if (type === 'sq') {
                const itemData = JSON.parse(JSON.stringify(item));
                this.forms.sq = {
                    ...itemData,
                    lines: (itemData.lines || []).map(l => ({
                        ...l,
                        quantity: parseFloat(l.quantity) || 1,
                        unit_price: parseFloat(l.unit_price) || 0,
                        discount_rate: parseFloat(l.discount_rate) || 0,
                        tax_rate: parseFloat(l.tax_rate !== undefined ? l.tax_rate : 15) || 0
                    }))
                };
                this.sqAttachmentFile = null;
            } else {
                this.forms[type] = JSON.parse(JSON.stringify(item));
            }
        },

        setPrimaryBin(binId) {
            // 1. تحديث قيمة الرف الرئيسي في نموذج الصنف
            this.forms.material.primary_bin = binId;

            // 2. التأكد من أن الرف المختار كـ Primary موجود أصلاً في قائمة الرفوف المختارة
            if (!this.forms.material.assigned_bins.includes(binId)) {
                this.forms.material.assigned_bins.push(binId);
            }

            // 3. تنبيه بصرى سريع للمستخدم
            this.showToast(
                this.isArabic ? "تم تحديد الرف كوجهة افتراضية للاستلام" : "Primary bin set for Putaway",
                'success'
            );
        },

        // دالة محسنة لاختيار/إلغاء اختيار الرفوف
        toggleBinSelection(binId) {
            const index = this.forms.material.assigned_bins.indexOf(binId);
            if (index > -1) {
                // إذا كان المستخدم يلغي اختيار رف هو أصلاً الرف الرئيسي
                if (this.forms.material.primary_bin === binId) {
                    this.forms.material.primary_bin = null;
                }
                this.forms.material.assigned_bins.splice(index, 1);
            } else {
                this.forms.material.assigned_bins.push(binId);
            }
        },

        async deleteItem(type, id) {
            // 🛡️ صمام الأمان: حماية الكيان الأساسي من الحذف
            if (type === 'opco') {
                const targetOpco = (this.opcos || []).find(o => o.id === id);

                // منع حذف الشركة إذا كانت هي القابضة (Holding) أو الشركة الأم (التي ليس لها Parent)
                if (targetOpco && (targetOpco.is_holding || !targetOpco.parent)) {
                    this.showToast(
                        this.isArabic ? "لا يمكن حذف الشركة الأساسية للمنظومة" : "The primary entity cannot be deleted",
                        'error'
                    );
                    return; // إيقاف العملية فوراً
                }
            }

            // 1️⃣ إظهار المودال المخصص للتأكيد
            this.confirmModal.show = true;

            // 2️⃣ تعريف وظيفة "عند التأكيد" (Logic الحذف الفعلي)
            this.confirmModal.onConfirm = async () => {
                this.confirmModal.show = false; // إخفاء المودال فوراً
                try {
                    this.loading = true;
                    let deleteUrl = (type === 'category') ? `/api/categories/${id}/` : `/api/${type}s/${id}/`;
                    if (type === 'sq') deleteUrl = `/api/supplier-quotations/${id}/`;
                    else if (type === 'rfq') deleteUrl = `/api/rfqs/${id}/`;
                    else if (type === 'pr') deleteUrl = `/api/purchase-requisitions/${id}/`;
                    else if (type === 'matrix') deleteUrl = `/api/quotation-comparisons/${id}/`;
                    else if (type === 'rtv') deleteUrl = `/api/purchase-returns/${id}/`;

                    const res = await fetch(deleteUrl, {
                        method: 'DELETE',
                        headers: {
                            'X-CSRFToken': this.getCookie('csrftoken')
                        }
                    });

                    if (res.ok) {
                        // تحديث البيانات في الواجهة
                        await this.refreshAllData();
                        if (['sq', 'rfq', 'pr', 'matrix', 'rtv'].includes(type)) {
                            await this.fetchEnterpriseProcurementData();
                            if (this.selectedRFQ) {
                                const updatedRFQ = (this.rfqs || []).find(r => r.id === this.selectedRFQ.id);
                                if (updatedRFQ) this.selectedRFQ = JSON.parse(JSON.stringify(updatedRFQ));
                            }
                        }
                        // إظهار رسالة نجاح احترافية في منتصف الشاشة
                        this.showToast(this.isArabic ? "تم الحذف بنجاح" : "Deleted successfully", 'success');
                    } else {
                        // معالجة فشل الحذف (مثلاً لوجود بيانات مرتبطة)
                        const errorText = await res.text();
                        console.error("Delete Error:", errorText);
                        let errorMessage = "";
                        try {
                            const errJson = JSON.parse(errorText);
                            errorMessage = errJson.error || errJson.detail || "";
                        } catch (e) {}
                        
                        if (errorMessage) {
                            this.showToast(this.isArabic ? `فشل الحذف: ${errorMessage}` : `Delete failed: ${errorMessage}`, 'error');
                        } else {
                            this.showToast(this.isArabic ? "فشل الحذف: قد يكون العنصر مرتبطاً ببيانات أخرى" : "Delete failed: Item may be linked to other data", 'error');
                        }
                    }
                } catch (e) {
                    console.error("Network Error:", e);
                    this.showToast(this.isArabic ? "حدث خطأ في الشبكة أثناء الحذف" : "Network error during deletion", 'error');
                } finally {
                    this.loading = false;
                }
            };

            // 3️⃣ تعريف وظيفة "عند الإلغاء"
            this.confirmModal.onCancel = () => {
                this.confirmModal.show = false;
                // لا يتم اتخاذ أي إجراء آخر
            };
        },

        async submitForm() {
            // 1. التعامل مع حفظ الإعدادات العامة (خارج المودال)
            if (this.view === 'global_config' && !this.showModal) {
                return await this.saveGlobalConfig();
            }

            const type = this.modalType;
            if (!type || !this.forms[type]) return;

            // 1.5 Client-side validation for required fields before sending to server (Bug 40)
            const f = this.forms[type];
            const missing = [];
            if (type === 'material') {
                if (!String(f.sku || '').trim()) missing.push(this.isArabic ? 'كود الصنف (SKU)' : 'SKU');
                if (!String(f.name || '').trim()) missing.push(this.isArabic ? 'اسم الصنف' : 'Item Name');
                if (!String(f.base_uom || '').trim()) missing.push(this.isArabic ? 'وحدة القياس' : 'Base UOM');
            } else if (type === 'vendor') {
                if (!String(f.name || '').trim()) missing.push(this.isArabic ? 'اسم المورد' : 'Vendor Name');
            } else if (type === 'customer') {
                if (!String(f.name || '').trim()) missing.push(this.isArabic ? 'اسم العميل' : 'Customer Name');
            } else if (type === 'po') {
                if (!f.vendor) missing.push(this.isArabic ? 'المورد' : 'Vendor');
                if (!Array.isArray(f.lines) || !f.lines.some(l => l.material)) missing.push(this.isArabic ? 'صنف واحد على الأقل' : 'At least one item');
            } else if (type === 'salesorder') {
                if (!f.customer) missing.push(this.isArabic ? 'العميل' : 'Customer');
                if (!Array.isArray(f.lines) || !f.lines.some(l => l.material)) missing.push(this.isArabic ? 'صنف واحد على الأقل' : 'At least one item');
            } else if (type === 'payment_entry') {
                if (!(parseFloat(f.paid_amount) > 0)) missing.push(this.isArabic ? 'المبلغ (> 0)' : 'Amount (> 0)');
                if (!f.paid_from_account) missing.push(this.isArabic ? 'الحساب الدافع' : 'Paid From Account');
                if (!f.paid_to_account) missing.push(this.isArabic ? 'الحساب المستلم' : 'Paid To Account');
                if (f.paid_from_account && f.paid_to_account && String(f.paid_from_account) === String(f.paid_to_account)) {
                    this.showToast(this.isArabic ? 'لا يمكن أن يكون الحساب الدافع والمستلم نفس الحساب' : 'Paid From and Paid To accounts must be different', 'error');
                    return;
                }
            }
            if (missing.length > 0) {
                this.showToast(
                    this.isArabic
                        ? `يرجى استكمال الحقول المطلوبة: ${missing.join('، ')}`
                        : `Please complete required fields: ${missing.join(', ')}`,
                    'error'
                );
                return;
            }

            // 2. التحقق من منطق الشركات التابعة (Business Logic)
            if (type === 'opco' && this.forms.opco.parent) {
                const parentCompany = this.allOpcos.find(o => o.id === parseInt(this.forms.opco.parent));
                if (parentCompany && !parentCompany.is_holding) {
                    this.showToast(
                        this.isArabic ? "لا يمكن إضافة شركة تابعة إلا تحت شركة قابضة (Holding)" : "Subsidiaries can only be added under a Holding company",
                        'error'
                    );
                    return;
                }
            }

            const isEdit = this.isEditing;
            const id = this.forms[type].id;

            // 3. تحديد الرابط ونوع الطلب
            let url = isEdit ? `/api/${type}s/${id}/` : `/api/${type}s/`;
            let method = isEdit ? 'PATCH' : 'POST';
            const csrftoken = this.getCookie('csrftoken');

            // تصحيح مسارات الـ API الخاصة بكل موديل
            if (type === 'po') url = isEdit ? `/api/orders/${id}/` : `/api/orders/`;
            else if (type === 'category') url = isEdit ? `/api/categories/${id}/` : `/api/categories/`;
            else if (type === 'salesorder') url = isEdit ? `/api/sales-orders/${id}/` : `/api/sales-orders/`;
            else if (type === 'customer') url = isEdit ? `/api/customers/${id}/` : `/api/customers/`;
            else if (type === 'delivery') url = '/api/stock-deliveries/';
            else if (type === 'pr') url = isEdit ? `/api/purchase-requisitions/${id}/` : `/api/purchase-requisitions/`;
            else if (type === 'rfq') url = isEdit ? `/api/rfqs/${id}/` : `/api/rfqs/`;
            else if (type === 'sq') url = isEdit ? `/api/supplier-quotations/${id}/` : `/api/supplier-quotations/`;
            else if (type === 'matrix') url = isEdit ? `/api/quotation-comparisons/${id}/` : `/api/quotation-comparisons/`;
            else if (type === 'rtv') url = isEdit ? `/api/purchase-returns/${id}/` : `/api/purchase-returns/`;
            else if (type === 'transfer') url = isEdit ? `/api/transfers/${id}/` : `/api/transfers/`;
            else if (type === 'scrap') url = isEdit ? `/api/scraps/${id}/` : `/api/scraps/`;
            else if (type === 'stock_entry') {
                url = '/api/wms/moves/';
            }
            else if (type === 'account') url = isEdit ? `/api/accounting/accounts/${id}/` : `/api/accounting/accounts/`;
            else if (type === 'journal_entry') url = isEdit ? `/api/accounting/journal-entries/${id}/` : `/api/accounting/journal-entries/`;
            else if (type === 'purchase_invoice') url = isEdit ? `/api/accounting/purchase-invoices/${id}/` : `/api/accounting/purchase-invoices/`;
            else if (type === 'payment_entry') url = isEdit ? `/api/accounting/payment-entries/${id}/` : `/api/accounting/payment-entries/`;
            else if (type === 'contracting_project') url = isEdit ? `/api/contracting/projects/${id}/` : `/api/contracting/projects/`;
            else if (type === 'contracting_contract') url = isEdit ? `/api/contracting/contracts/${id}/` : `/api/contracting/contracts/`;
            else if (type === 'contracting_cost_sheet') url = isEdit ? `/api/contracting/cost-sheets/${id}/` : `/api/contracting/cost-sheets/`;
            else if (type === 'contracting_abstract') url = isEdit ? `/api/contracting/abstracts/${id}/` : `/api/contracting/abstracts/`;
            else if (type === 'contracting_check') url = isEdit ? `/api/contracting/checks/${id}/` : `/api/contracting/checks/`;
            else if (type === 'contracting_custody') url = isEdit ? `/api/contracting/custodies/${id}/` : `/api/contracting/custodies/`;
            else if (type === 'contracting_payment_request') url = isEdit ? `/api/contracting/payment-requests/${id}/` : `/api/contracting/payment-requests/`;
            else if (type === 'contracting_fabrication') url = isEdit ? `/api/contracting/fabrication-orders/${id}/` : `/api/contracting/fabrication-orders/`;
            else if (type === 'contracting_mo') url = isEdit ? `/api/contracting/manufacturing-orders/${id}/` : `/api/contracting/manufacturing-orders/`;
            else if (type === 'contracting_loading_note') url = isEdit ? `/api/contracting/loading-notes/${id}/` : `/api/contracting/loading-notes/`;

            try {
                this.loading = true;
                let payload;
                let headers = { 'X-CSRFToken': csrftoken };

                const useFormData = (type === 'material' || type === 'opco');

                if (useFormData) {
                    payload = new FormData();
                    const data = this.forms[type];

                    // 🚀 إضافة الـ opco لـ FormData
                    if (!data.opco && this.activeOpcoId) {
                        payload.append('opco', this.activeOpcoId);
                    }

                    Object.keys(data).forEach(key => {
                        if (type === 'material' && key === 'company_assignments') {
                            const validAssignments = data[key].filter(assign => assign.opco_id);
                            payload.append('company_assignments', JSON.stringify(validAssignments));
                        }
                        else if (type === 'material' && key === 'recipe_lines') {
                            payload.append('recipe_lines', JSON.stringify(data[key]));
                        }
                        else if (type === 'material' && key === 'combo_lines') {
                            payload.append('combo_lines', JSON.stringify(data[key]));
                        }
                        else if (type === 'material' && key === 'allowed_terminals') {
                            payload.append('allowed_terminals', JSON.stringify(data[key]));
                        }
                        else if (type === 'material' && key === 'variants') {
                            payload.append('variants', JSON.stringify(data[key]));
                        }
                        else if (data[key] !== null && data[key] !== undefined && !['logo', 'image', 'assigned_bins', 'primary_bin', 'company_assignments', 'recipe_lines', 'combo_lines', 'allowed_terminals', 'variants', 'stock_details', 'plant_prices', 'on_hand'].includes(key)) {
                            let val = data[key];
                            if (typeof val === 'boolean') val = val ? 'true' : 'false';
                            // 🚀 حظر إرسال السلاسل الفارغة للحقول المرتبطة وتواريخ الانتهاء وسعر التجارة الإلكترونية
                            if (['category', 'sale_group', 'parent_template', 'expiry_date', 'default_vendor', 'ecommerce_price'].includes(key) && (val === '' || val === 'null' || val === 'undefined' || val === null || val === undefined)) {
                                return;
                            }
                            if (Array.isArray(val)) {
                                payload.append(key, JSON.stringify(val));
                            } else {
                                payload.append(key, val);
                            }
                        }
                    });

                    if (this.selectedFile) {
                        const fileKey = (type === 'material') ? 'image' : 'logo';
                        payload.append(fileKey, this.selectedFile);
                    }
                }
                else {
                    headers['Content-Type'] = 'application/json';

                    // 🚀 🚀 التعديل الجوهري هنا لضمان إرسال opco مع الـ JSON
                    let finalData = { ...this.forms[type] };

                    // إذا كان الحقل opco فارغ، نستخدم الشركة النشطة حالياً
                    if (!finalData.opco && this.activeOpcoId) {
                        finalData.opco = this.activeOpcoId;
                    }

                    if (type === 'salesorder') {
                        finalData.subtotal = this.calculateOrderSubtotal();
                        finalData.discount_amount = this.calculateOrderDiscounts();
                        finalData.tax_amount = this.calculateOrderTax();
                        finalData.grand_total = this.calculateOrderGrandTotal();
                        delete finalData.activeTab;
                        if (!finalData.customer_po_date) finalData.customer_po_date = null;
                        if (!finalData.delivery_date) finalData.delivery_date = null;

                        // ضمان نظافة وهيكلية بنود أمر البيع قبل الإرسال
                        if (Array.isArray(finalData.lines)) {
                            finalData.lines = finalData.lines.map(l => {
                                let matId = l.material;
                                if (typeof matId === 'object' && matId) matId = matId.id;
                                matId = parseInt(matId);
                                return {
                                    material: isNaN(matId) ? null : matId,
                                    uom: l.uom || 'Unit',
                                    quantity: parseFloat(l.quantity) || 0,
                                    unit_price: parseFloat(l.unit_price) || 0,
                                    discount_rate: parseFloat(l.discount_rate) || 0,
                                    discount_amount: parseFloat(l.discount_amount) || 0,
                                    tax_rate: parseFloat(l.tax_rate !== undefined ? l.tax_rate : 15) || 0,
                                    total: this.calculateLineTotal(l)
                                };
                            }).filter(l => l.material && l.quantity > 0);
                        }
                    } else if (type === 'po') {
                        finalData.subtotal = this.calculatePOSubtotal();
                        finalData.discount_amount = this.calculatePODiscounts();
                        finalData.tax_amount = this.calculatePOTax();
                        finalData.grand_total = this.calculatePOGrandTotal();
                        delete finalData.activeTab;
                        if (!finalData.expected_delivery_date) {
                            finalData.expected_delivery_date = null;
                        }
                        delete finalData.expected_delivery;
                        if (!finalData.opco && this.activeOpcoId) {
                            finalData.opco = this.activeOpcoId;
                        }
                        if (finalData.vendor && typeof finalData.vendor === 'object') {
                            finalData.vendor = finalData.vendor.id;
                        }
                        if (Array.isArray(finalData.lines)) {
                            finalData.lines = finalData.lines.map(l => {
                                const matId = (l.material && typeof l.material === 'object') ? l.material.id : (parseInt(l.material) || null);
                                return {
                                    material: matId,
                                    uom: l.uom || 'Unit',
                                    quantity: parseFloat(l.quantity) || 1,
                                    unit_price: parseFloat(l.unit_price) || 0,
                                    discount_rate: parseFloat(l.discount_rate) || 0,
                                    discount_amount: parseFloat(l.discount_amount) || 0,
                                    tax_rate: parseFloat(l.tax_rate !== undefined ? l.tax_rate : 15) || 0,
                                    line_total: this.calculatePOLineTotal ? this.calculatePOLineTotal(l) : (parseFloat(l.quantity) * parseFloat(l.unit_price))
                                };
                            }).filter(l => l.material && l.quantity > 0);
                        }
                    } else if (type === 'journal_entry') {
                        const parity = this.calculateJVTotals();
                        if (!parity.isBalanced) {
                            this.showToast(this.isArabic ? "سند القيد غير متوازن، مجموع المدين يجب أن يساوي مجموع الدائن تماماً!" : "Journal entry is not balanced! Total debit must equal credit.", 'error');
                            this.loading = false;
                            return;
                        }
                        if (Array.isArray(finalData.lines)) {
                            finalData.lines = finalData.lines.map(l => ({
                                account: l.account ? parseInt(l.account) : null,
                                party_type: l.party_type || 'NONE',
                                party_id: l.party_id ? parseInt(l.party_id) : null,
                                party_name: l.party_name || '',
                                debit: parseFloat(l.debit) || 0,
                                credit: parseFloat(l.credit) || 0,
                                cost_center: l.cost_center ? parseInt(l.cost_center) : null,
                                remark: l.remark || ''
                            })).filter(l => l.account);
                        }
                    } else if (type === 'rfq') {
                        if (!finalData.opco && this.activeOpcoId) {
                            finalData.opco = this.activeOpcoId;
                        }
                        if (!finalData.pr || finalData.pr === '') {
                            finalData.pr = null;
                        }
                        if (finalData.title && !finalData.notes) {
                            finalData.notes = finalData.title;
                        }
                        delete finalData.title;
                        if (Array.isArray(finalData.vendors)) {
                            finalData.vendors = finalData.vendors.map(v => typeof v === 'object' ? v.id : parseInt(v)).filter(Boolean);
                        } else {
                            finalData.vendors = [];
                        }
                        if (Array.isArray(finalData.lines)) {
                            finalData.lines = finalData.lines
                                .filter(l => l.selected !== false && l.material)
                                .map(l => {
                                    const matId = typeof l.material === 'object' ? l.material.id : parseInt(l.material);
                                    return {
                                        material: matId,
                                        quantity: parseFloat(l.quantity) || 1,
                                        target_price: parseFloat(l.target_price) || 0
                                    };
                                });
                        }
                        if (!finalData.lines || finalData.lines.length === 0) {
                            this.showToast(this.isArabic ? "يرجى تحديد أو إضافة صنف واحد على الأقل لطلب السعر" : "Please select or add at least one line item for RFQ", 'error');
                            this.loading = false;
                            return;
                        }
                    } else if (type === 'sq') {
                        if (!finalData.opco && this.activeOpcoId) {
                            finalData.opco = this.activeOpcoId;
                        }
                        if (finalData.rfq) {
                            finalData.rfq = parseInt(finalData.rfq) || null;
                        }
                        if (finalData.vendor) {
                            finalData.vendor = typeof finalData.vendor === 'object' ? finalData.vendor.id : parseInt(finalData.vendor);
                        }
                        if (Array.isArray(finalData.lines)) {
                            finalData.lines = finalData.lines
                                .filter(l => l.material)
                                .map(l => {
                                    const matId = typeof l.material === 'object' ? l.material.id : parseInt(l.material);
                                    return {
                                        material: matId,
                                        quantity: parseFloat(l.quantity) || 1,
                                        unit_price: parseFloat(l.unit_price) || 0,
                                        discount_rate: parseFloat(l.discount_rate) || 0,
                                        tax_rate: parseFloat(l.tax_rate !== undefined ? l.tax_rate : 14) || 0
                                    };
                                });
                        }
                        if (!finalData.lines || finalData.lines.length === 0) {
                            this.showToast(this.isArabic ? "يرجى إضافة صنف واحد على الأقل في عرض السعر" : "Please add at least one line item in quote", 'error');
                            this.loading = false;
                            return;
                        }
                    } else if (type === 'purchase_invoice') {
                        if (!finalData.extra_data) finalData.extra_data = {};
                        if (finalData.items && finalData.items.length) {
                            finalData.extra_data.items = finalData.items;
                        }
                        if (finalData.purchase_order) {
                            const po = (this.purchase_orders || []).find(p => p.id == finalData.purchase_order);
                            if (po) {
                                finalData.extra_data.po_number = po.po_number;
                                finalData.extra_data.po_id = po.id;
                                finalData.po_id = po.id;
                            }
                        }
                    }

                    // تنظيف أي حقول تواريخ فارغة وتحويلها إلى null لتفادي أخطاء DRF
                    for (const key of Object.keys(finalData)) {
                        if (typeof finalData[key] === 'string' && finalData[key].trim() === '' && (key.includes('date') || key.includes('deadline') || key.includes('expiry') || key.includes('dob'))) {
                            finalData[key] = null;
                        }
                    }

                    if (type === 'sq' && this.sqAttachmentFile) {
                        const formData = new FormData();
                        for (const key of Object.keys(finalData)) {
                            if (key === 'lines') {
                                formData.append('lines', JSON.stringify(finalData.lines));
                            } else if (finalData[key] !== null && finalData[key] !== undefined) {
                                formData.append(key, finalData[key]);
                            }
                        }
                        formData.append('attachment', this.sqAttachmentFile);
                        payload = formData;
                        delete headers['Content-Type'];
                    } else {
                        payload = JSON.stringify(finalData);
                    }
                }

                // تنفيذ الطلب
                const response = await fetch(url, {
                    method: method,
                    headers: headers,
                    body: payload
                });

                if (response.ok) {
                    this.showModal = false;
                    this.selectedFile = null;
                    this.imagePreview = null;
                    this.sqAttachmentFile = null;
                    await this.refreshAllData();
                    if (['account', 'journal_entry', 'purchase_invoice', 'payment_entry'].includes(type)) {
                        await this.fetchAccountingData();
                        if (type === 'payment_entry') {
                            await this.fetchSalesInvoices();
                            await this.fetchPayments();
                        }
                    }
                    if (type.startsWith('contracting_')) {
                        await this.fetchContractingData();
                    }
                    this.showToast(this.isArabic ? "تم حفظ البيانات بنجاح" : "Data saved successfully", 'success');
                } else {
                    const errorText = await response.text();
                    let errorMessage = errorText;
                    try {
                        const errJson = JSON.parse(errorText);
                        const fieldLabels = {
                            customer_po_date: this.isArabic ? 'تاريخ أمر شراء العميل' : 'Customer PO Date',
                            customer_po_reference: this.isArabic ? 'رقم أمر شراء العميل المرجعي' : 'Customer PO Ref',
                            delivery_date: this.isArabic ? 'تاريخ التسليم المطلوب' : 'Expected Delivery Date',
                            expected_delivery: this.isArabic ? 'تاريخ التوريد المتوقع' : 'Expected Delivery Date',
                            customer: this.isArabic ? 'العميل' : 'Customer',
                            customer_name: this.isArabic ? 'اسم العميل' : 'Customer Name',
                            vendor: this.isArabic ? 'المورد' : 'Vendor',
                            vendor_name: this.isArabic ? 'اسم المورد' : 'Vendor Name',
                            so_number: this.isArabic ? 'رقم أمر البيع' : 'Sales Order Number',
                            po_number: this.isArabic ? 'رقم أمر الشراء' : 'Purchase Order Number',
                            payment_terms: this.isArabic ? 'شروط السداد' : 'Payment Terms',
                            shipping_terms: this.isArabic ? 'شروط الشحن والتسليم' : 'Shipping Terms',
                            shipping_address: this.isArabic ? 'عنوان الشحن والتسليم' : 'Shipping Address',
                            billing_address: this.isArabic ? 'عنوان الفوترة' : 'Billing Address',
                            terms_and_conditions: this.isArabic ? 'الشروط والأحكام' : 'Terms & Conditions',
                            notes: this.isArabic ? 'الملاحظات' : 'Notes',
                            material: this.isArabic ? 'الصنف المخزني' : 'Material / Item',
                            quantity: this.isArabic ? 'الكمية' : 'Quantity',
                            unit_price: this.isArabic ? 'سعر الوحدة' : 'Unit Price',
                            rate: this.isArabic ? 'سعر الوحدة' : 'Rate',
                            discount_rate: this.isArabic ? 'نسبة الخصم' : 'Discount Rate',
                            discount_amount: this.isArabic ? 'قيمة الخصم' : 'Discount Amount',
                            tax_rate: this.isArabic ? 'نسبة الضريبة' : 'Tax Rate',
                            tax_amount: this.isArabic ? 'مبلغ الضريبة' : 'Tax Amount',
                            subtotal: this.isArabic ? 'المجموع الفرعي' : 'Subtotal',
                            grand_total: this.isArabic ? 'الإجمالي النهائي' : 'Grand Total',
                            total_amount: this.isArabic ? 'المبلغ الإجمالي' : 'Total Amount',
                            posting_date: this.isArabic ? 'تاريخ الترحيل / الفاتورة' : 'Posting Date',
                            due_date: this.isArabic ? 'تاريخ الاستحقاق' : 'Due Date',
                            date: this.isArabic ? 'التاريخ' : 'Date',
                            account: this.isArabic ? 'الحساب المالي' : 'Account',
                            account_number: this.isArabic ? 'رقم الحساب' : 'Account Number',
                            account_name: this.isArabic ? 'اسم الحساب' : 'Account Name',
                            root_type: this.isArabic ? 'نوع الحساب الأساسي' : 'Root Type',
                            account_type: this.isArabic ? 'تصنيف الحساب' : 'Account Type',
                            entry_number: this.isArabic ? 'رقم القيد' : 'Entry Number',
                            reference_number: this.isArabic ? 'الرقم المرجعي' : 'Reference Number',
                            user_remark: this.isArabic ? 'البيان والملاحظات' : 'Remark',
                            name: this.isArabic ? 'الاسم' : 'Name',
                            full_name: this.isArabic ? 'الاسم الكامل' : 'Full Name',
                            tax_id: this.isArabic ? 'الرقم الضريبي' : 'Tax ID',
                            country: this.isArabic ? 'الدولة' : 'Country',
                            currency: this.isArabic ? 'العملة' : 'Currency',
                            exchange_rate: this.isArabic ? 'سعر الصرف' : 'Exchange Rate',
                            vendor_type: this.isArabic ? 'نوع الكيان' : 'Entity Type',
                            code: this.isArabic ? 'الكود' : 'Code',
                            sku: this.isArabic ? 'رمز الصنف (SKU)' : 'SKU',
                            category: this.isArabic ? 'المجموعة' : 'Category',
                            base_uom: this.isArabic ? 'وحدة القياس الأساسية' : 'Base UOM',
                            uom: this.isArabic ? 'وحدة القياس' : 'UOM',
                            opco: this.isArabic ? 'الشركة التابعة / المشغلة' : 'Company / OpCo',
                            plant: this.isArabic ? 'المنشأة / المستودع' : 'Facility / Plant',
                            location: this.isArabic ? 'موقع التخزين' : 'Storage Location',
                            bin: this.isArabic ? 'الرف / الحاوية' : 'Bin',
                            email: this.isArabic ? 'البريد الإلكتروني' : 'Email',
                            phone: this.isArabic ? 'رقم الهاتف' : 'Phone',
                            contact_name: this.isArabic ? 'اسم المسؤول' : 'Contact Person',
                            credit_limit: this.isArabic ? 'الحد الائتماني' : 'Credit Limit',
                            lines: this.isArabic ? 'سطور البنود' : 'Lines',
                            items: this.isArabic ? 'الأصناف' : 'Items',
                            project: this.isArabic ? 'المشروع' : 'Project',
                            contract: this.isArabic ? 'العقد' : 'Contract',
                            consultant_name: this.isArabic ? 'استشاري المشروع' : 'Consultant',
                            contract_value: this.isArabic ? 'قيمة العقد' : 'Contract Value',
                            paid_amount: this.isArabic ? 'المبلغ المسدد' : 'Paid Amount',
                            payment_method: this.isArabic ? 'طريقة السداد' : 'Payment Method',
                            reference: this.isArabic ? 'المرجع' : 'Reference',
                            non_field_errors: this.isArabic ? 'تنبيه النظام' : 'System Alert',
                            detail: this.isArabic ? 'التفاصيل' : 'Detail',
                            error: this.isArabic ? 'خطأ' : 'Error'
                        };
                        const formatErrorVal = (v) => {
                            if (!v) return '';
                            if (typeof v === 'string') {
                                let s = v;
                                if (s.includes('Date has wrong format') || s.includes('wrong format. Use one of these formats instead: YYYY-MM-DD')) {
                                    return this.isArabic 
                                        ? 'صيغة التاريخ غير صحيحة، يرجى كتابة أو اختيار التاريخ بصيغة (YYYY-MM-DD)'
                                        : 'Invalid date format. Please use YYYY-MM-DD.';
                                }
                                if (s.includes('This field is required')) {
                                    return this.isArabic ? 'هذا الحقل مطلوب ولا يمكن تركه فارغاً' : 'This field is required.';
                                }
                                if (s.includes('This field may not be blank') || s.includes('may not be blank')) {
                                    return this.isArabic ? 'لا يمكن ترك هذا الحقل فارغاً' : 'This field may not be blank.';
                                }
                                if (s.includes('This field may not be null') || s.includes('may not be null')) {
                                    return this.isArabic ? 'هذا الحقل إلزامي' : 'This field is required.';
                                }
                                if (s.includes('A valid integer is required') || s.includes('A valid number is required')) {
                                    return this.isArabic ? 'يرجى إدخال قيمة رقمية صحيحة' : 'A valid number is required.';
                                }
                                if (s.includes('Enter a valid email')) {
                                    return this.isArabic ? 'يرجى إدخال بريد إلكتروني صحيح' : 'Please enter a valid email address.';
                                }
                                if (s.includes('Invalid pk')) {
                                    return this.isArabic ? 'العنصر المحدد غير صالح أو غير موجود' : 'Selected item is invalid.';
                                }
                                return s;
                            }
                            if (Array.isArray(v)) {
                                return v.map(item => formatErrorVal(item)).filter(Boolean).join(' | ');
                            }
                            if (typeof v === 'object') {
                                return Object.entries(v)
                                    .map(([k, val]) => {
                                        const sub = formatErrorVal(val);
                                        const kLabel = fieldLabels[k] || k.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
                                        return sub ? `${kLabel}: ${sub}` : '';
                                    })
                                    .filter(Boolean)
                                    .join(' ، ');
                            }
                            return String(v);
                        };

                        const firstKey = Object.keys(errJson)[0];
                        if (firstKey) {
                            const val = errJson[firstKey];
                            const rawMsg = formatErrorVal(val);
                            const label = fieldLabels[firstKey] || firstKey.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
                            errorMessage = (firstKey === 'non_field_errors' || firstKey === 'detail' || firstKey === 'error')
                                ? rawMsg
                                : `[${label}]: ${rawMsg}`;
                        }
                    } catch (e) {
                        // Keep text as is
                    }
                    this.showToast(this.isArabic ? "فشل الحفظ: " + errorMessage : "Save failed: " + errorMessage, 'error');
                }
            } catch (error) {
                console.error("Network Error:", error);
                this.showToast(this.isArabic ? "حدث خطأ في الشبكة أو السيرفر" : "Network or Server error", 'error');
            } finally {
                this.loading = false;
            }
        },


        async onOpcoChange() {
            const opcoId = this.activeOpcoId;
            if (!opcoId) return;

            try {
                this.loading = true;
                this.syncGlobalConfig(opcoId);
                await this.getListData();
                await this.fetchVendors();
                await this.fetchCustomers();
                await this.fetchWMSStats();
            } catch (error) {
                console.error("Error during OpCo change:", error);
            } finally {
                this.loading = false;
            }
        },

        async saveGlobalConfig() {
            const targetId = this.activeOpcoId;
            if (!targetId) return;

            try {
                this.loading = true;
                const formData = new FormData();
                formData.append('name', this.config.company_name);
                formData.append('is_holding', this.config.is_holding ? 'true' : 'false');
                formData.append('tax_id', this.config.tax_id || '');
                formData.append('cr_number', this.config.cr_number || '');
                formData.append('system_mode', this.config.system_mode || 'modular');
                formData.append('purchased_modules', JSON.stringify(this.config.purchased_modules || []));

                if (this.newLogoFile instanceof File) {
                    formData.append('logo', this.newLogoFile);
                }

                const url = `/api/opcos/${targetId}/`;

                const response = await fetch(url, {
                    method: 'PATCH',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: formData
                });

                if (response.ok) {
                    const data = await response.json();
                    this.handleSaveSuccess(data);
                } else {
                    const errorText = await response.text();
                    let errorMessage = errorText;
                    try {
                        const errJson = JSON.parse(errorText);
                        const firstKey = Object.keys(errJson)[0];
                        if (firstKey) {
                            const val = errJson[firstKey];
                            errorMessage = Array.isArray(val) ? val[0] : (typeof val === 'object' ? JSON.stringify(val) : val);
                        }
                    } catch (e) {
                        // Keep text as is
                    }
                    this.showToast(this.isArabic ? "فشل حفظ الإعدادات: " + errorMessage : "Failed to save settings: " + errorMessage, 'error');
                }
            } catch (error) {
                console.error("Save Error:", error);
                this.showToast(this.isArabic ? "حدث خطأ أثناء الاتصال بالسيرفر" : "An error occurred while connecting to the server", 'error');
            } finally {
                this.loading = false;
            }
        },


        handleSaveSuccess(updatedData) {
            let logoUrl = updatedData.logo;
            if (logoUrl && !logoUrl.startsWith('http') && !logoUrl.startsWith('/')) {
                logoUrl = '/' + logoUrl;
            }

            const allIndex = this.allOpcos.findIndex(o => o.id === updatedData.id);
            if (allIndex !== -1) {
                this.allOpcos.splice(allIndex, 1, { ...updatedData, logo: logoUrl });
            }

            if (parseInt(this.activeOpcoId) === parseInt(updatedData.id)) {
                this.config = {
                    company_name: updatedData.name,
                    is_holding: updatedData.is_holding,
                    tax_id: updatedData.tax_id,
                    cr_number: updatedData.cr_number,
                    logo: logoUrl,
                    system_mode: updatedData.system_mode || 'modular',
                    purchased_modules: updatedData.purchased_modules || []
                };
                
                // Update active state in Vue memory
                this.systemMode = updatedData.system_mode || 'modular';
                this.purchasedModules = updatedData.purchased_modules || [];
                
                // If Stand Alone, jump directly to the single module and skip ECC
                if (this.systemMode === 'standalone') {
                    const defaultModule = this.sidebarGroups.operations.find(m => m.id !== 'org_builder' && this.isModulePurchased(m.id));
                    if (defaultModule) {
                        this.view = defaultModule.id;
                    }
                }
            }

            this.newLogoFile = null;
            // ✅ رسالة نجاح احترافية
            this.showToast(this.isArabic ? 'تم حفظ البيانات بنجاح' : 'Data saved successfully', 'success');
        },

        downloadPlantTemplate() {
            const isAr = this.isArabic;
            const headers = isAr ? 'الكود,الاسم' : 'Plant Code,Plant Name';
            const sample1 = isAr ? 'PL01,المنشأة الأولى' : 'PL01,First Plant';
            const sample2 = isAr ? 'PL02,المنشأة الثانية' : 'PL02,Second Plant';
            
            const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + headers + "\n" + sample1 + "\n" + sample2;
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", isAr ? "نموذج_المنشآت.csv" : "plant_template.csv");
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        },

        triggerPlantImport() {
            if (this.$refs.plantExcelFile) {
                this.$refs.plantExcelFile.click();
            } else {
                const el = document.querySelector('input[type="file"][ref="plantExcelFile"]');
                if (el) el.click();
            }
        },

        async uploadPlantExcel(event) {
            const file = event.target.files[0];
            if (!file) return;

            const formData = new FormData();
            formData.append('file', file);
            
            this.loading = true;
            try {
                const response = await fetch('/api/plants/import/', {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: formData
                });
                
                const result = await response.json();
                
                if (response.ok) {
                    this.showToast(this.isArabic 
                        ? `تم استيراد ${result.success_count} بنجاح، وتم تخطي ${result.skipped_count} مكررين.` 
                        : `Successfully imported ${result.success_count}, skipped ${result.skipped_count} duplicates.`, 
                        'success');
                    await this.refreshAllData();
                } else {
                    this.showToast(this.isArabic ? "فشل الاستيراد: " + (result.error || '') : "Import Failed: " + (result.error || ''), 'error');
                }
            } catch (e) {
                this.showToast(this.isArabic ? "حدث خطأ في الاتصال بالسيرفر" : "Server connection error", 'error');
            } finally {
                this.loading = false;
                event.target.value = ''; // Reset input
            }
        },

        downloadLocationTemplate() {
            const isAr = this.isArabic;
            const headers = isAr ? 'كود المنشأة,كود الموقع,اسم الموقع' : 'Plant Code,Location Code,Location Name';
            const sample1 = isAr ? 'PL01,LOC01,الموقع الأول' : 'PL01,LOC01,First Location';
            
            const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + headers + "\n" + sample1;
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", isAr ? "نموذج_المواقع.csv" : "location_template.csv");
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        },

        triggerLocationImport() {
            if (this.$refs.locationExcelFile) this.$refs.locationExcelFile.click();
            else {
                const el = document.querySelector('input[type="file"][ref="locationExcelFile"]');
                if (el) el.click();
            }
        },

        async uploadLocationExcel(event) {
            const file = event.target.files[0];
            if (!file) return;
            const formData = new FormData();
            formData.append('file', file);
            this.loading = true;
            try {
                const response = await fetch('/api/locations/import/', {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: formData
                });
                const result = await response.json();
                if (response.ok) {
                    this.showToast(this.isArabic 
                        ? `تم استيراد ${result.success_count} بنجاح، وتم تخطي ${result.skipped_count} مكررين.` 
                        : `Successfully imported ${result.success_count}, skipped ${result.skipped_count} duplicates.`, 'success');
                    await this.refreshAllData();
                } else {
                    this.showToast(this.isArabic ? "فشل الاستيراد: " + (result.error || '') : "Import Failed: " + (result.error || ''), 'error');
                }
            } catch (e) {
                this.showToast(this.isArabic ? "حدث خطأ في الاتصال بالسيرفر" : "Server connection error", 'error');
            } finally {
                this.loading = false;
                event.target.value = '';
            }
        },

        downloadBinTemplate() {
            const isAr = this.isArabic;
            const headers = isAr ? 'كود الموقع,كود الرف' : 'Location Code,Bin Code';
            const sample1 = isAr ? 'LOC01,BIN01' : 'LOC01,BIN01';
            
            const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + headers + "\n" + sample1;
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", isAr ? "نموذج_الأرفف.csv" : "bin_template.csv");
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        },

        triggerBinImport() {
            if (this.$refs.binExcelFile) this.$refs.binExcelFile.click();
            else {
                const el = document.querySelector('input[type="file"][ref="binExcelFile"]');
                if (el) el.click();
            }
        },

        async uploadBinExcel(event) {
            const file = event.target.files[0];
            if (!file) return;
            const formData = new FormData();
            formData.append('file', file);
            this.loading = true;
            try {
                const response = await fetch('/api/bins/import/', {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: formData
                });
                const result = await response.json();
                if (response.ok) {
                    this.showToast(this.isArabic 
                        ? `تم استيراد ${result.success_count} بنجاح، وتم تخطي ${result.skipped_count} مكررين.` 
                        : `Successfully imported ${result.success_count}, skipped ${result.skipped_count} duplicates.`, 'success');
                    await this.refreshAllData();
                } else {
                    this.showToast(this.isArabic ? "فشل الاستيراد: " + (result.error || '') : "Import Failed: " + (result.error || ''), 'error');
                }
            } catch (e) {
                this.showToast(this.isArabic ? "حدث خطأ في الاتصال بالسيرفر" : "Server connection error", 'error');
            } finally {
                this.loading = false;
                event.target.value = '';
            }
        },

        async refreshAllData() {
            if (this._refreshingPromise) return this._refreshingPromise;
            this.loading = true;
            this._refreshingPromise = (async () => {
                try {
                    await this.fetchAll();
                    // Guard against opco=null calls before activeOpcoId is ready
                    if (!this.activeOpcoId && this.opcos && this.opcos.length > 0) {
                        this.activeOpcoId = this.opcos[0].id;
                    }
                    const tasks = [
                        this.fetchDashboardData(),
                        this.getListData(),
                        this.fetchWMSStats(),
                        this.fetchMaterialsList(),
                        this.fetchCategories(),
                        this.fetchPurchaseOrders(),
                        this.fetchSalesOrders(),
                        this.fetchSalesInvoices(),
                        this.fetchPurchaseInvoices(),
                        this.fetchCustomers(),
                        this.fetchVendors(),
                        this.fetchCompanyUsers(),
                        this.fetchProjects(),
                        this.fetchPOSTerminals(),
                        this.checkInventoryFreezeStatus(),
                        this.fetchMyActivities()
                    ];
                    if (this.view === 'accounting_module') tasks.push(this.fetchAccountingData());
                    if (this.view === 'contracting_module') tasks.push(this.fetchContractingData());
                    if (this.view === 'restaurant_pos_module') {
                        tasks.push(this.fetchFloorsAndTables(), this.fetchPOSDashboard(), this.fetchSaleGroups());
                    }
                    await Promise.all(tasks);
                    this.refreshKpis();
                    if (this.activeOpcoId) this.syncGlobalConfig(this.activeOpcoId);
                } catch (e) {
                    console.error("Error in refreshAllData:", e);
                } finally {
                    this.loading = false;
                    this._refreshingPromise = null;
                }
            })();
            return this._refreshingPromise;
        },

        isModulePurchased(modId) {
            const aliases = {
                'inventory_module': ['wms', 'inventory', 'inventory_module'],
                'procurement_module': ['procurement', 'procurement_module'],
                'sales_module': ['sales', 'sales_module'],
                'accounting_module': ['accounting', 'finance', 'accounting_module'],
                'restaurant_pos_module': ['restaurant_pos', 'pos', 'restaurant_pos_module'],
                'contracting_module': ['contracting', 'rcms', 'contracting_module']
            };
            const matchKeys = aliases[modId] || [modId];

            if (this.systemMode === 'standalone') {
                let list = this.purchasedModules;
                if (typeof list === 'string') {
                    try { list = JSON.parse(list); } catch(e) { list = []; }
                }
                if (Array.isArray(list) && list.length > 0) {
                    return matchKeys.some(k => list.includes(k));
                }
                return modId === 'restaurant_pos_module';
            }

            // In modular mode, check the configured company purchased modules
            let list = this.purchasedModules;
            if (typeof list === 'string') {
                try { list = JSON.parse(list); } catch(e) { list = []; }
            }
            if (Array.isArray(list) && list.length > 0) {
                return matchKeys.some(k => list.includes(k));
            }

            // Fallback: if company has no specific purchased_modules configured yet
            return true;
        },

        isConfigModuleSelected(modId) {
            if (!this.config || !this.config.purchased_modules) return false;
            let list = this.config.purchased_modules;
            if (typeof list === 'string') {
                try { list = JSON.parse(list); } catch(e) { list = []; }
            }
            if (!Array.isArray(list)) return false;
            
            const aliases = {
                'inventory_module': ['wms', 'inventory', 'inventory_module'],
                'procurement_module': ['procurement', 'procurement_module'],
                'sales_module': ['sales', 'sales_module'],
                'accounting_module': ['accounting', 'finance', 'accounting_module'],
                'restaurant_pos_module': ['restaurant_pos', 'pos', 'restaurant_pos_module'],
                'contracting_module': ['contracting', 'rcms', 'contracting_module']
            };
            const matchKeys = aliases[modId] || [modId];
            return matchKeys.some(k => list.includes(k));
        },

        setConfigMode(mode) {
            const plan = (this.license && this.license.plan ? this.license.plan : '').toLowerCase();
            if (mode === 'modular' && (plan === 'starter' || plan === 'free')) {
                Swal.fire({
                    title: this.isArabic ? 'ترقية مطلوبة' : 'Upgrade Required',
                    text: this.isArabic 
                        ? 'الخطة الحالية (Starter) تدعم فقط نمط موديول مستقل (Stand Alone). يرجى الترقية إلى باقة أعلى للتبديل للكامل.'
                        : 'The current plan (Starter) only supports Stand Alone mode. Please upgrade to a higher plan to switch to Full Package.',
                    icon: 'warning',
                    background: '#0f172a',
                    color: '#fff',
                    confirmButtonColor: '#3b82f6'
                });
                return;
            }
            this.config.system_mode = mode;
            if (mode === 'standalone' && this.config.purchased_modules && this.config.purchased_modules.length > 1) {
                this.config.purchased_modules = [this.config.purchased_modules[0]];
            }
        },

        toggleConfigModule(modId) {
            if (!this.config.purchased_modules) {
                this.config.purchased_modules = [];
            }
            let list = this.config.purchased_modules;
            if (typeof list === 'string') {
                try { list = JSON.parse(list); } catch(e) { list = []; }
            }
            if (!Array.isArray(list)) list = [];
            
            const idMap = {
                'inventory_module': 'wms',
                'procurement_module': 'procurement',
                'sales_module': 'sales',
                'accounting_module': 'accounting',
                'restaurant_pos_module': 'restaurant_pos',
                'contracting_module': 'contracting'
            };
            const mappedId = idMap[modId] || modId;
            const aliases = {
                'inventory_module': ['wms', 'inventory', 'inventory_module'],
                'procurement_module': ['procurement', 'procurement_module'],
                'sales_module': ['sales', 'sales_module'],
                'accounting_module': ['accounting', 'finance', 'accounting_module'],
                'restaurant_pos_module': ['restaurant_pos', 'pos', 'restaurant_pos_module'],
                'contracting_module': ['contracting', 'rcms', 'contracting_module']
            };
            const matchKeys = aliases[modId] || [mappedId, modId];
            const isSelected = matchKeys.some(k => list.includes(k));

            if (isSelected) {
                if (list.length > 1) {
                    this.config.purchased_modules = list.filter(m => !matchKeys.includes(m));
                    this.showToast(this.isArabic ? 'تم إلغاء تحديد الموديول. اضغط حفظ التغييرات للاعتماد' : 'Module unselected. Click Save Settings to apply.', 'info');
                }
            } else {
                const plan = (this.license && this.license.plan ? this.license.plan : '').toLowerCase();
                if (this.config.system_mode === 'standalone') {
                    this.config.purchased_modules = [mappedId];
                } else {
                    if (plan === 'starter' || plan === 'free') {
                        Swal.fire({
                            title: this.isArabic ? 'ترقية مطلوبة' : 'Upgrade Required',
                            text: this.isArabic 
                                ? 'الخطة الحالية (Starter) تسمح بموديول واحد فقط في وضع التشغيل المستقل.'
                                : 'Starter plan only supports one active module in Stand Alone mode.',
                            icon: 'warning',
                            background: '#0f172a',
                            color: '#fff',
                            confirmButtonColor: '#3b82f6'
                        });
                        return;
                    } else if (plan === 'business' && list.length >= 3) {
                        Swal.fire({
                            title: this.isArabic ? 'ترقية مطلوبة' : 'Upgrade Required',
                            text: this.isArabic 
                                ? 'خطة الأعمال (Business) تسمح بتفعيل 3 موديولات كحد أقصى. يرجى الترقية إلى الباقة الاحترافية لتفعيل المزيد.'
                                : 'Business plan supports up to 3 active modules. Please upgrade to Professional to activate more.',
                            icon: 'warning',
                            background: '#0f172a',
                            color: '#fff',
                            confirmButtonColor: '#3b82f6'
                        });
                        return;
                    }
                    this.config.purchased_modules = [...list, mappedId];
                    this.showToast(this.isArabic ? 'تم تفعيل الموديول! اضغط حفظ التغييرات بالأعلى للاعتماد' : 'Module selected! Click Save Settings above to apply.', 'success');
                }
            }
        },

        async checkAuth() {
            try {
                const res = await fetch('/api/check-auth/');
                const data = await res.json();
                if (data.authenticated) {
                    this.user = {
                        id: data.user_id,
                        name: data.user,
                        is_superuser: data.is_superuser,
                        role: data.role
                    };

                    this.license = {
                        daysRemaining: data.days_remaining,
                        companyName: data.holding_name,
                        isExpired: data.days_remaining <= 0,
                        plan: data.plan || 'free',
                        skuLimit: data.sku_limit || 50,
                        daysLimit: data.days_limit || 15,
                        skuCount: data.sku_count || 0,
                        pendingPlan: data.pending_plan,
                        pendingStatus: data.pending_status,
                        pendingPaymentMethod: data.pending_payment_method
                    };
                    
                    this.systemMode = data.system_mode || 'modular';
                    this.purchasedModules = data.purchased_modules || [];
                    
                    // If Stand Alone, jump directly to the single module and skip Executive Command Center
                    if (this.systemMode === 'standalone') {
                        const defaultModule = this.sidebarGroups.operations.find(m => m.id !== 'org_builder' && this.isModulePurchased(m.id));
                        if (defaultModule) {
                            this.view = defaultModule.id;
                        }
                    }

                    await this.fetchAll();
                    this.activeOpcoId = data.company_id || (this.allOpcos[0] ? this.allOpcos[0].id : null);
                    this.syncGlobalConfig(this.activeOpcoId);
                    await this.refreshAllData();
                }
            } catch (e) { console.error("Auth Error", e); }
        },

        changePlan(planType) {
            if (this.license.plan === planType || (planType === 'starter' && this.license.plan === 'free')) {
                return;
            }
            
            this.checkoutPlan = planType;
            if (planType === 'starter') {
                Swal.fire({
                    title: this.isArabic ? 'تأكيد تغيير الخطة' : 'Confirm Plan Switch',
                    text: this.isArabic 
                        ? 'هل أنت متأكد من تغيير الخطة إلى المبتدئ (Starter)؟ سيتطلب هذا تأكيد إدارة النظام.'
                        : 'Are you sure you want to change to Starter plan? This will require admin confirmation.',
                    icon: 'warning',
                    showCancelButton: true,
                    background: '#0f172a',
                    color: '#fff',
                    confirmButtonColor: '#3b82f6',
                    cancelButtonColor: '#64748b',
                    confirmButtonText: this.isArabic ? 'نعم، أرسل الطلب' : 'Yes, send request',
                    cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel'
                }).then((result) => {
                    if (result.isConfirmed) {
                        this.submitUpgradeRequest();
                    }
                });
            } else {
                this.paymentScreen = true;
                this.paymentMethod = 'stripe';
                this.cardNum = '';
                this.cardName = '';
                this.cardExpiry = '';
                this.cardCvc = '';
                this.walletPhone = '';
            }
        },

        async submitUpgradeRequest() {
            if (this.checkoutPlan !== 'starter' && this.checkoutPlan !== 'enterprise') {
                if (this.paymentMethod === 'stripe') {
                    if (!this.cardNum || !this.cardName || !this.cardExpiry || !this.cardCvc) {
                        Swal.fire({
                            title: this.isArabic ? 'بيانات ناقصة' : 'Missing Information',
                            text: this.isArabic ? 'يرجى إدخال جميع بيانات بطاقة الدفع.' : 'Please enter all payment card details.',
                            icon: 'error',
                            background: '#0f172a',
                            color: '#fff',
                            confirmButtonColor: '#3b82f6'
                        });
                        return;
                    }
                } else if (this.paymentMethod === 'paymob') {
                    if (!this.walletPhone) {
                        Swal.fire({
                            title: this.isArabic ? 'بيانات ناقصة' : 'Missing Information',
                            text: this.isArabic ? 'يرجى إدخال رقم المحفظة الإلكترونية.' : 'Please enter your mobile wallet number.',
                            icon: 'error',
                            background: '#0f172a',
                            color: '#fff',
                            confirmButtonColor: '#3b82f6'
                        });
                        return;
                    }
                }
            }

            try {
                this.loading = true;
                const response = await fetch('/api/change-plan/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ 
                        plan: this.checkoutPlan,
                        payment_method: this.checkoutPlan === 'starter' ? 'free' : this.paymentMethod,
                        lang: this.isArabic ? 'ar' : 'en'
                    })
                });
                
                const data = await response.json();
                if (data.success) {
                    this.showSubscriptionModal = false;
                    this.paymentScreen = false;
                    Swal.fire({
                        title: this.isArabic ? 'تم إرسال الطلب بنجاح!' : 'Request Sent Successfully!',
                        text: data.message,
                        icon: 'success',
                        background: '#0f172a',
                        color: '#fff',
                        confirmButtonColor: '#3b82f6'
                    });
                    await this.checkAuth();
                } else {
                    Swal.fire({
                        title: this.isArabic ? 'حدث خطأ' : 'Error',
                        text: data.error || (this.isArabic ? 'فشل إرسال طلب الاشتراك.' : 'Failed to submit subscription request.'),
                        icon: 'error',
                        background: '#0f172a',
                        color: '#fff',
                        confirmButtonColor: '#3b82f6'
                    });
                }
            } catch (e) {
                console.error("Upgrade error", e);
                Swal.fire({
                    title: this.isArabic ? 'خطأ في الاتصال' : 'Connection Error',
                    text: this.isArabic ? 'تعذر الاتصال بالسيرفر. يرجى المحاولة لاحقاً.' : 'Unable to connect to server. Please try again later.',
                    icon: 'error',
                    background: '#0f172a',
                    color: '#fff',
                    confirmButtonColor: '#3b82f6'
                });
            } finally {
                this.loading = false;
            }
        },

        async fetchAll() {
            try {
                const endpoints = ['opcos', 'plants', 'locations', 'bins'];
                const [resAll, ...results] = await Promise.all([
                    fetch('/api/opcos/?all=true').then(r => r.json()),
                    ...endpoints.map(e => fetch(`/api/${e}/`).then(r => r.json()))
                ]);
                this.allOpcos = resAll;
                this.opcos = results[0];
                this.plants = results[1];
                this.locations = results[2];
                this.bins = results[3];
                if (typeof this.fetchEcommerceData === 'function') {
                    this.fetchEcommerceData();
                }
            } catch (e) {
                console.error("Core Data Fetch Error:", e);
            }
        },

        async getListData() {
            try {
                const url = this.activeOpcoId ? `/api/inventory/?opco=${this.activeOpcoId}` : '/api/inventory/';
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    this.inventoryList = Array.isArray(data) ? data : (data.results || []);
                }
            } catch (e) { console.error("Inventory Fetch Error", e); }
        },

        async fetchWMSStats() {
            try {
                const url = this.activeOpcoId ? `/api/wms/stats/?opco=${this.activeOpcoId}` : '/api/wms/stats/';
                const res = await fetch(url);
                if (res.ok) {
                    this.wms_stats = await res.json();
                    this.kpis.inventory.total_value = this.wms_stats.total_value || 0;
                    this.kpis.inventory.critical_items = this.wms_stats.low_stock || 0;

                    // 🚀 توليد الإشعارات ديناميكياً من بيانات المخزون المنخفض
                    this.notifications = [];
                    if (this.wms_stats.low_stock_list && this.wms_stats.low_stock_list.length > 0) {
                        this.wms_stats.low_stock_list.forEach(item => {
                            this.notifications.push({
                                type: 'low_stock',
                                title: this.isArabic ? 'انخفاض مخزون صنف' : 'Low Stock Alert',
                                message: this.isArabic 
                                    ? `الصنف #${item.sku} وصل للحد الأدنى (${item.current_qty})` 
                                    : `Item #${item.sku} reached minimum level (${item.current_qty})`,
                                time: this.isArabic ? 'الآن' : 'Now'
                            });
                        });
                    }
                }
            } catch (e) { console.error("Stats Error", e); }
        },

        async fetchDashboardData() {
            try {
                const res = await fetch('/api/dashboard-data/');
                const data = await res.json();
                if (data.kpis) {
                    // 🚀 التعديل: دمج البيانات بحذر للحفاظ على الهيكل
                    this.kpis.inventory.total_items = data.kpis.materials || 0;
                    this.kpis.inventory.stock_qty = data.kpis.stock_qty || 0;
                    this.kpis.procurement.total = data.kpis.pending_pos || 0;
                    this.kpis.vendors = data.kpis.vendors || 0;
                }
            } catch (e) { console.log("KPI fetch error"); }
        },
        // داخل methods في main.js
        async onMaterialSelect(item) {
            // 1. جلب بيانات الصنف شاملة الرفوف
            const res = await fetch(`/api/materials/${item.material_id}/`);
            const data = await res.json();

            // 2. البحث عن الرف اللي واخد تعليم "is_primary"
            const primary = data.material_bins.find(b => b.is_primary);

            if (primary) {
                this.forms.stock_entry.bin_id = primary.storage_bin;
                this.showToast(this.isArabic ? "تم تحديد الرف الافتراضي تلقائياً" : "Default bin selected", 'success');
            }
        },

        drillDownContact(agg) {
            // 1. Set the contact search filter
            this.forms.stock_entry.contact_search = agg.name;
            // 2. Switch back to "All" view to see individual moves
            this.forms.stock_entry.groupBy = 'none';
            // 3. Optional: Clear other filters if needed
            this.forms.stock_entry.filterType = 'ALL';
        },

        // 🚀 وظائف لوحة التحكم الحية وربط استلام أمر الشراء مع شاشة المخازن الرسمية
        async openReceiptModal(poId) {
            const numericPoId = Number(poId) || poId;

            // 1. إغلاق المودال المنبثق الحالي (سواء كان شاشة تعديل أمر الشراء أو غيره)
            this.showModal = false;
            this.modalType = null;

            // 2. الانتقال إلى موديول المستودعات RIMS وشاشة حركات المخزن وعملية استلام التوريد PO Receipt
            this.view = 'inventory_module';
            this.inventoryTab = 'item_ledger';
            this.activeOperation = 'po_receipt';
            this.poSearchQuery = '';

            // 3. تهيئة كائن stock_entry
            if (!this.forms.stock_entry) {
                this.forms.stock_entry = { items: [], po_id: '', so_id: '', move_type: 'IN', receipt_type: 'PURCHASE' };
            }
            this.forms.stock_entry.receipt_type = 'PURCHASE';
            this.forms.stock_entry.move_type = 'IN';
            this.forms.stock_entry.po_id = numericPoId;

            // 4. تحميل أوامر التوريد والتأكد من وجود الأمر الحالي ضمن القائمة
            await this.fetchPendingPOs();

            if (!Array.isArray(this.pending_pos)) {
                this.pending_pos = [];
            }
            
            // التأكد من أن الأمر الحالي مضاف لقائمة الاختيار حتى لو كانت حالته RECEIVED سابقاً
            if (numericPoId && !this.pending_pos.some(p => Number(p.id) === Number(numericPoId))) {
                if (this.forms.po && Number(this.forms.po.id) === Number(numericPoId)) {
                    this.pending_pos.unshift({
                        id: numericPoId,
                        po_number: this.forms.po.po_number,
                        vendor_name: this.forms.po.vendor_name || (this.forms.po.vendor && typeof this.forms.po.vendor === 'object' ? this.forms.po.vendor.name : 'Vendor'),
                        status: this.forms.po.status,
                        lines: this.forms.po.lines || []
                    });
                } else {
                    try {
                        const singleRes = await fetch(`/api/orders/${numericPoId}/`);
                        if (singleRes.ok) {
                            const singlePo = await singleRes.json();
                            this.pending_pos.unshift(singlePo);
                        }
                    } catch (_) {}
                }
            }

            // 5. جلب تفاصيل الأمر وتعبئة أصنافه والكميات المتبقية والأرفف كاملة
            await this.fetchPODetails();

            window.scrollTo({ top: 0, behavior: 'smooth' });
        },

        async openDeliveryModal(soId) {
            const numericSoId = Number(soId) || soId;
            this.showModal = false;
            this.modalType = null;
            this.view = 'inventory_module';
            this.inventoryTab = 'item_ledger';
            this.activeOperation = 'so_delivery';
            if (!this.forms.stock_entry) {
                this.forms.stock_entry = { items: [], po_id: '', so_id: '', move_type: 'OUT', receipt_type: 'DELIVERY' };
            }
            this.forms.stock_entry.move_type = 'OUT';
            this.forms.stock_entry.so_id = numericSoId;
            await this.fetchPendingSOs();
            await this.fetchSODetailsForDelivery();
            window.scrollTo({ top: 0, behavior: 'smooth' });
        },

        printInventoryReport() {
            this.showToast(this.isArabic ? "جاري تحضير تقرير الجرد..." : "Preparing Inventory Report...", 'info');
            window.open('/api/wms/inventory/print_audit/?pdf=1', '_blank');
        },

        viewStagnantStock() {
            this.view = 'inventory_module';
            this.inventoryTab = 'levels';
            this.showToast(this.isArabic ? "جاري عرض الأصناف الحالية" : "Viewing Current Stock Levels", 'info');
        },

        openModal(type, data = null) {
            const plan = this.license.plan;
            if (type === 'plant') {
                const count = this.plants.length;
                if ((plan === 'starter' || plan === 'free') && count >= 1) {
                    Swal.fire({
                        title: this.isArabic ? 'ترقية مطلوبة' : 'Upgrade Required',
                        text: this.isArabic 
                            ? 'خطة المبتدئ تسمح بإنشاء منشأة واحدة فقط. يرجى ترقية باقتك لإضافة المزيد.'
                            : 'Starter plan only supports 1 facility. Please upgrade to add more.',
                        icon: 'warning',
                        background: '#0f172a',
                        color: '#fff',
                        confirmButtonColor: '#3b82f6'
                    });
                    return;
                } else if (plan === 'business' && count >= 3) {
                    Swal.fire({
                        title: this.isArabic ? 'ترقية مطلوبة' : 'Upgrade Required',
                        text: this.isArabic 
                            ? 'خطة الأعمال تسمح بإنشاء 3 منشآت كحد أقصى. يرجى ترقية باقتك لإضافة المزيد.'
                            : 'Business plan supports up to 3 facilities. Please upgrade to add more.',
                        icon: 'warning',
                        background: '#0f172a',
                        color: '#fff',
                        confirmButtonColor: '#3b82f6'
                    });
                    return;
                }
            } else if (type === 'location') {
                const count = this.locations.length;
                if ((plan === 'starter' || plan === 'free') && count >= 1) {
                    Swal.fire({
                        title: this.isArabic ? 'ترقية مطلوبة' : 'Upgrade Required',
                        text: this.isArabic 
                            ? 'خطة المبتدئ تسمح بموقع تخزين واحد فقط. يرجى ترقية باقتك لإضافة المزيد.'
                            : 'Starter plan only supports 1 storage location. Please upgrade to add more.',
                        icon: 'warning',
                        background: '#0f172a',
                        color: '#fff',
                        confirmButtonColor: '#3b82f6'
                    });
                    return;
                } else if (plan === 'business' && count >= 10) {
                    Swal.fire({
                        title: this.isArabic ? 'ترقية مطلوبة' : 'Upgrade Required',
                        text: this.isArabic 
                            ? 'خطة الأعمال تسمح بـ 10 مواقع تخزين كحد أقصى. يرجى ترقية باقتك لإضافة المزيد.'
                            : 'Business plan supports up to 10 storage locations. Please upgrade to add more.',
                        icon: 'warning',
                        background: '#0f172a',
                        color: '#fff',
                        confirmButtonColor: '#3b82f6'
                    });
                    return;
                }
            } else if (type === 'user') {
                const count = this.companyUsers.length;
                if ((plan === 'starter' || plan === 'free') && count >= 2) {
                    Swal.fire({
                        title: this.isArabic ? 'ترقية مطلوبة' : 'Upgrade Required',
                        text: this.isArabic 
                            ? 'خطة المبتدئ تسمح بمستخدمين إثنين كحد أقصى. يرجى ترقية باقتك لإضافة المزيد.'
                            : 'Starter plan only supports 2 users. Please upgrade to add more.',
                        icon: 'warning',
                        background: '#0f172a',
                        color: '#fff',
                        confirmButtonColor: '#3b82f6'
                    });
                    return;
                } else if (plan === 'business' && count >= 15) {
                    Swal.fire({
                        title: this.isArabic ? 'ترقية مطلوبة' : 'Upgrade Required',
                        text: this.isArabic 
                            ? 'خطة الأعمال تسمح بـ 15 مستخدم كحد أقصى. يرجى ترقية باقتك لإضافة المزيد.'
                            : 'Business plan supports up to 15 users. Please upgrade to add more.',
                        icon: 'warning',
                        background: '#0f172a',
                        color: '#fff',
                        confirmButtonColor: '#3b82f6'
                    });
                    return;
                }
            }

            this.isEditing = false;
            this.modalType = type;
            this.materialTab = 'general';
            this.showModal = true;
            this.imagePreview = null;
            this.selectedFile = null;

            if (type === 'salesorder') {
                this.forms.salesorder = {
                    id: null, customer: '', so_number: '',
                    status: 'DRAFT', delivery_date: '', customer_po_reference: '',
                    customer_po_date: '', currency: this.getCurrency(), exchange_rate: 1.0,
                    payment_terms: 'IMMEDIATE', shipping_terms: '',
                    shipping_address: '', billing_address: '',
                    subtotal: 0, discount_rate: 0, discount_amount: 0,
                    total_amount: 0, tax_amount: 0, grand_total: 0,
                    terms_and_conditions: '', notes: '', extra_data: {},
                    activeTab: 'items',
                    lines: [{ material: '', uom: 'Unit', quantity: 1, unit_price: 0, discount_rate: 0, tax_rate: 14 }]
                };
                this.activeChatterModel = 'salesorder';
                this.activeChatterId = null;
                this.activeChatterMessages = [];
                this.activeActivities = [];
            } else if (type === 'customer') {
                const maxCust = (this.customers || []).reduce((m, c) => {
                    const n = parseInt(String(c.code || '').replace(/\D+/g, ''), 10);
                    return (!isNaN(n) && n > m) ? n : m;
                }, 1000);
                this.forms.customer = { id: null, code: `CUST-${maxCust + 1}`, name: '', country: 'Egypt', currency: this.getCurrency(), tax_id: '', email: '', phone: '', address: '' };
            } else if (type === 'plant') {
                this.forms.plant = { id: null, opco: this.activeOpcoId, code: '', name: '' };
            } else if (type === 'location') {
                this.forms.location = { id: null, plant: this.activePlantId, code: '', name: '' };
            } else if (type === 'bin') {
                this.forms.bin = { id: null, plant: this.activePlantId, code: '', is_active: true };
            } else if (type === 'category') {
                this.openCategoryModal(data);
                return;
            } else if (type === 'material') {
                this.forms.material = {
                    id: null, sku: '', name: '', item_type: 'GOODS', description: '', is_active: true,
                    category: '', sale_group: '', base_uom: 'PCS', alternate_uom: '', uom_conversion_factor: 1, barcode: '',
                    standard_price: 0, sales_price: 0, tax_rate: 14, is_pos_item: false, is_ecommerce_item: false, ecommerce_price: '', is_combo: false,
                    company_assignments: [{ opco_id: this.activeOpcoId, bins: [], primary_bin: null, plant_sales_price: 0, plant_standard_price: 0 }],
                    tracking: 'none', expiry_date: null, reorder_level: 1, max_level: 0, recipe_lines: [], combo_lines: [],
                    has_variants: false, variants: [],
                    default_vendor: null, vendor_part_number: '', lead_time_days: 1,
                    has_bom: false, alternative_bom_no: 1, is_component: false, component_definitions: []
                };
                this.fetchHeaderMaterials();
            } else if (type === 'stock_entry') {
                this.activeOperation = 'manual';
                this.forms.stock_entry = { 
                    receipt_type: 'PURCHASE', 
                    items: data && data.items ? data.items : [{ material_id: '', quantity: 1, unit_cost: 0 }], 
                    target_plant: this.activePlantId || '', 
                    bin_id: '', contact_id: '', manual_contact_name: '' 
                };
            } else if (type === 'po' || type === 'purchase_order') {
                const hasProcurement = this.purchasedModules && (this.purchasedModules.includes('procurement') || this.purchasedModules.includes('proc'));
                if (this.systemMode === 'modular' && hasProcurement) {
                    this.modalType = 'po';
                    this.forms.po = { 
                        id: null,
                        vendor: '', 
                        po_number: '', 
                        status: 'DRAFT',
                        expected_delivery_date: '',
                        currency: this.getCurrency(),
                        exchange_rate: 1.0,
                        payment_terms: 'IMMEDIATE',
                        shipping_terms: '',
                        shipping_address: '',
                        billing_address: '',
                        subtotal: 0,
                        discount_rate: 0,
                        discount_amount: 0,
                        tax_rate: 14,
                        tax_amount: 0,
                        grand_total: 0,
                        is_tax_inclusive: false,
                        terms_and_conditions: '',
                        notes: '',
                        extra_data: {},
                        activeTab: 'items',
                        lines: data && data.items ? data.items : [{ material: '', uom: 'Unit', quantity: 1, unit_price: 0, discount_rate: 0, tax_rate: 14 }]
                    };
                    this.activeChatterModel = 'purchaseorder';
                    this.activeChatterId = null;
                    this.activeChatterMessages = [];
                    this.activeActivities = [];
                    this.fetchVendors();
                } else {
                    this.modalType = 'stock_entry';
                    this.activeOperation = 'manual';
                    this.forms.stock_entry = { 
                        receipt_type: 'PURCHASE', 
                        items: data && data.items ? data.items.map(i => ({
                            material_id: i.material,
                            quantity: i.quantity,
                            unit_cost: i.unit_price
                        })) : [{ material_id: '', quantity: 1, unit_cost: 0 }],
                        target_plant: this.activePlantId || '', 
                        bin_id: '', contact_id: '', manual_contact_name: '' 
                    };
                    this.showToast(this.isArabic ? "تم فتح إذن استلام (Standalone Mode)" : "Opened Stock Receipt (Standalone)", 'info');
                }
            } else if (type === 'opco') {
                this.forms.opco = {
                    id: null, code: data ? data.code : '', name: '',
                    currency: 'USD', parent: data ? data.parent : (this.activeOpcoId || null), is_holding: false
                };
            } else if (type === 'user') {
                this.forms.user = {
                    id: null,
                    email: '',
                    role: this.availableRoles && this.availableRoles.length > 0 ? this.availableRoles[0].value : 'admin',
                    company: this.activeOpcoId || null,
                    password: ''
                };
            } else if (type === 'pr') {
                this.forms.pr = { pr_number: `PR-${Date.now()}`, title: '', requesting_department: '', notes: '', lines: data && data.items ? data.items : [{ material: '', quantity: 1 }] };
            } else if (type === 'rfq') {
                const prId = data && data.pr_id ? data.pr_id : '';
                let rfqLines = [];
                if (prId) {
                    const pr = (this.purchase_requisitions || []).find(p => p.id == prId);
                    if (pr && pr.lines && pr.lines.length > 0) {
                        rfqLines = pr.lines.map(l => ({
                            selected: true,
                            material: l.material,
                            material_name: l.material_name || (this.materials_list.find(m => m.id === l.material)?.name) || '',
                            material_sku: l.material_sku || (this.materials_list.find(m => m.id === l.material)?.sku) || '',
                            quantity: l.quantity,
                            target_price: l.estimated_price || 0
                        }));
                    }
                }
                this.forms.rfq = {
                    rfq_number: `RFQ-${Date.now()}`,
                    pr: prId,
                    title: prId ? (this.isArabic ? `طلب عروض أسعار مبني على طلب شراء #${prId}` : `RFQ based on PR #${prId}`) : '',
                    deadline: '',
                    notes: '',
                    vendors: [],
                    lines: rfqLines.length > 0 ? rfqLines : [{ selected: true, material: '', quantity: 1, target_price: 0 }]
                };
            } else if (type === 'sq') {
                const rfqId = data && data.rfq_id ? data.rfq_id : '';
                let sqLines = [];
                if (rfqId) {
                    const rfq = (this.rfqs || []).find(r => r.id == rfqId) || this.selectedRFQ;
                    if (rfq && rfq.lines && rfq.lines.length > 0) {
                        sqLines = rfq.lines.map(l => ({
                            material: l.material,
                            material_name: l.material_name || (this.materials_list.find(m => m.id === l.material)?.name) || '',
                            material_sku: l.material_sku || (this.materials_list.find(m => m.id === l.material)?.sku) || '',
                            quantity: l.quantity,
                            unit_price: l.target_price || 0,
                            discount_rate: 0,
                            tax_rate: 15
                        }));
                    }
                }
                this.forms.sq = {
                    rfq: rfqId,
                    vendor: '',
                    valid_until: '',
                    delivery_lead_time_days: 1,
                    payment_terms: 'CASH',
                    total_amount: 0,
                    notes: '',
                    lines: sqLines.length > 0 ? sqLines : [{ material: '', quantity: 1, unit_price: 0, discount_rate: 0, tax_rate: 15 }]
                };
            } else if (type === 'matrix') {
                this.forms.matrix = { rfq: data && data.rfq_id ? data.rfq_id : '', title: '', notes: '', winning_vendor: '' };
            } else if (type === 'rtv') {
                this.forms.rtv = { return_number: `RTV-${Date.now()}`, po: data && data.po_id ? data.po_id : '', vendor: '', notes: '', lines: [{ material: '', quantity: 1, return_reason: 'Defective' }] };
            } else if (type === 'transfer') {
                this.forms.transfer = { transfer_number: `TR-${Date.now()}`, source_plant: '', target_plant: '', notes: '', lines: [{ material: '', quantity: 1 }] };
            } else if (type === 'scrap') {
                this.forms.scrap = { scrap_number: `SCR-${Date.now()}`, plant: '', notes: '', lines: [{ material: '', quantity: 1, reason: 'Expired' }] };
            } else if (['journal_entry', 'account', 'purchase_invoice', 'payment_entry'].includes(type)) {
                if (data) {
                    this.isEditing = true;
                    this.forms[type] = JSON.parse(JSON.stringify(data));
                } else {
                    if (type === 'journal_entry') {
                        this.forms.journal_entry = {
                            id: null,
                            entry_number: `JV-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`,
                            posting_date: new Date().toISOString().substring(0, 10),
                            entry_type: 'JOURNAL_ENTRY',
                            reference_number: '',
                            user_remark: '',
                            extra_data: {},
                            lines: [
                                { account: '', party_type: 'NONE', party_id: null, party_name: '', debit: 0, credit: 0, remark: '' },
                                { account: '', party_type: 'NONE', party_id: null, party_name: '', debit: 0, credit: 0, remark: '' }
                            ]
                        };
                    } else if (type === 'account') {
                        this.forms.account = {
                            id: null,
                            account_number: '',
                            account_name: '',
                            root_type: 'ASSET',
                            account_type: 'OTHER',
                            parent: null,
                            is_group: false,
                            currency: this.getCurrency(),
                            extra_data: {}
                        };
                    } else if (type === 'rfq') {
                        if (!finalData.opco && this.activeOpcoId) {
                            finalData.opco = this.activeOpcoId;
                        }
                        if (!finalData.pr || finalData.pr === '') {
                            finalData.pr = null;
                        }
                        if (finalData.title && !finalData.notes) {
                            finalData.notes = finalData.title;
                        }
                        delete finalData.title;
                        if (Array.isArray(finalData.vendors)) {
                            finalData.vendors = finalData.vendors.map(v => typeof v === 'object' ? v.id : parseInt(v)).filter(Boolean);
                        } else {
                            finalData.vendors = [];
                        }
                        if (Array.isArray(finalData.lines)) {
                            finalData.lines = finalData.lines
                                .filter(l => l.selected !== false && l.material)
                                .map(l => {
                                    const matId = typeof l.material === 'object' ? l.material.id : parseInt(l.material);
                                    return {
                                        material: matId,
                                        quantity: parseFloat(l.quantity) || 1,
                                        target_price: parseFloat(l.target_price) || 0
                                    };
                                });
                        }
                        if (!finalData.lines || finalData.lines.length === 0) {
                            this.showToast(this.isArabic ? "يرجى تحديد أو إضافة صنف واحد على الأقل لطلب السعر" : "Please select or add at least one line item for RFQ", 'error');
                            this.loading = false;
                            return;
                        }
                    } else if (type === 'sq') {
                        if (!finalData.opco && this.activeOpcoId) {
                            finalData.opco = this.activeOpcoId;
                        }
                        if (finalData.rfq) {
                            finalData.rfq = parseInt(finalData.rfq) || null;
                        }
                        if (finalData.vendor) {
                            finalData.vendor = typeof finalData.vendor === 'object' ? finalData.vendor.id : parseInt(finalData.vendor);
                        }
                        if (Array.isArray(finalData.lines)) {
                            finalData.lines = finalData.lines
                                .filter(l => l.material)
                                .map(l => {
                                    const matId = typeof l.material === 'object' ? l.material.id : parseInt(l.material);
                                    return {
                                        material: matId,
                                        quantity: parseFloat(l.quantity) || 1,
                                        unit_price: parseFloat(l.unit_price) || 0,
                                        discount_rate: parseFloat(l.discount_rate) || 0,
                                        tax_rate: parseFloat(l.tax_rate !== undefined ? l.tax_rate : 14) || 0
                                    };
                                });
                        }
                        if (!finalData.lines || finalData.lines.length === 0) {
                            this.showToast(this.isArabic ? "يرجى إضافة صنف واحد على الأقل في عرض السعر" : "Please add at least one line item in quote", 'error');
                            this.loading = false;
                            return;
                        }
                    } else if (type === 'purchase_invoice') {
                        this.forms.purchase_invoice = {
                            id: null,
                            vendor: '',
                            purchase_order: null,
                            posting_date: new Date().toISOString().substring(0, 10),
                            due_date: new Date().toISOString().substring(0, 10),
                            subtotal: 0,
                            tax_amount: 0,
                            discount_amount: 0,
                            grand_total: 0,
                            credit_to_account: null,
                            expense_account: null,
                            notes: '',
                            items: [],
                            extra_data: {}
                        };
                    } else if (type === 'payment_entry') {
                        this.forms.payment_entry = {
                            id: null,
                            payment_type: 'RECEIVE',
                            party_type: 'CUSTOMER',
                            party_id: null,
                            party_name: '',
                            sales_invoice: null,
                            purchase_invoice: null,
                            paid_from_account: null,
                            paid_to_account: null,
                            paid_amount: 0,
                            posting_date: new Date().toISOString().substring(0, 10),
                            payment_method: 'CASH',
                            reference_no: '',
                            notes: '',
                            extra_data: {}
                        };
                    } else if (type === 'vendor') {
                        this.isEditing = !!(data && data.id);
                        this.forms.vendor = data ? JSON.parse(JSON.stringify(data)) : {
                            id: null,
                            code: `V-${Date.now().toString().slice(-4)}`,
                            name: '',
                            vendor_type: 'COMPANY',
                            vendor_group: 'Local',
                            tax_id: '',
                            email: '',
                            phone: '',
                            contact_name: '',
                            website: '',
                            address: '',
                            city: '',
                            country: 'Egypt',
                            credit_limit: 0,
                            payment_terms: 'NET 30',
                            currency: this.getCurrency(),
                            balance: 0,
                            extra_data: {}
                        };
                    }
                }
            }
        },

        // 📦 المجموعات المخزنية وربط الأصناف والموردين (دمج Odoo & ERPNext)
        openCategoryModal(cat = null) {
            this.modalType = 'category';
            if (cat) {
                this.isEditing = true;
                this.forms.category = {
                    id: cat.id,
                    code: cat.code || '',
                    name: cat.name || '',
                    parent: cat.parent || null,
                    default_putaway_strategy: cat.default_putaway_strategy || 'fixed'
                };
            } else {
                this.isEditing = false;
                this.forms.category = {
                    id: null,
                    code: `CAT-${(this.categories.length + 1).toString().padStart(3, '0')}`,
                    name: '',
                    parent: null,
                    default_putaway_strategy: 'fixed'
                };
            }
            this.showModal = true;
        },

        filterItemsByCategory(catId) {
            this.selectedCategoryFilter = catId;
            this.selectedVendorFilter = '';
            this.materialFilter = 'ALL';
            this.inventoryTab = 'items';
            this.view = 'inventory_module';
            const cat = (this.categories || []).find(c => c.id === catId);
            const name = cat ? cat.name : catId;
            this.showToast(this.isArabic ? `تصفية الأصناف بالمجموعة: ${name}` : `Filtered by group: ${name}`, 'info');
        },

        viewVendorItems(vendor) {
            if (!vendor) return;
            this.selectedVendorFilter = vendor.id;
            this.selectedCategoryFilter = '';
            this.materialFilter = 'ALL';
            this.view = 'inventory_module';
            this.inventoryTab = 'items';
            this.showToast(this.isArabic ? `عرض أصناف المورد: ${vendor.name}` : `Showing items supplied by: ${vendor.name}`, 'info');
        },

        openVendorModal(vendor = null) {
            this.modalType = 'vendor';
            if (vendor) {
                this.isEditing = true;
                this.forms.vendor = JSON.parse(JSON.stringify(vendor));
            } else {
                this.isEditing = false;
                this.forms.vendor = {
                    id: null,
                    code: `V-${Date.now().toString().slice(-4)}`,
                    name: '',
                    vendor_type: 'COMPANY',
                    vendor_group: 'Local',
                    tax_id: '',
                    email: '',
                    phone: '',
                    contact_name: '',
                    website: '',
                    address: '',
                    city: '',
                    country: 'Egypt',
                    credit_limit: 0,
                    payment_terms: 'NET 30',
                    currency: this.getCurrency(),
                    balance: 0,
                    extra_data: {}
                };
            }
            this.showModal = true;
        },

        // Item 1: Auto-set/propose currency when vendor country changes
        onVendorCountryChange() {
            if (!this.forms.vendor) return;
            const c = (this.forms.vendor.country || '').trim().toLowerCase();
            if (c === 'egypt' || c === 'مصر') {
                this.forms.vendor.currency = 'EGP';
            } else if (c.includes('saudi') || c.includes('سعود')) {
                this.forms.vendor.currency = 'SAR';
            } else if (c.includes('emirates') || c.includes('إمارات')) {
                this.forms.vendor.currency = 'AED';
            } else if (c.includes('kuwait') || c.includes('كويت')) {
                this.forms.vendor.currency = 'KWD';
            } else if (c.includes('usa') || c.includes('united states')) {
                this.forms.vendor.currency = 'USD';
            }
        },

        // Item 10: Toggle, Expand & Collapse Category Hierarchy
        toggleCategoryNode(catId) {
            const current = this.expandedCategoryNodes[catId];
            this.expandedCategoryNodes = {
                ...this.expandedCategoryNodes,
                [catId]: current !== undefined ? !current : false
            };
        },
        expandAllCategories() {
            const map = {};
            (this.categories || []).forEach(c => { map[c.id] = true; });
            this.expandedCategoryNodes = map;
        },
        collapseAllCategories() {
            const map = {};
            (this.categories || []).forEach(c => { map[c.id] = false; });
            this.expandedCategoryNodes = map;
        },

        // Item 11: Download Category & UOM Bulk Import Templates
        downloadCategoryTemplate() {
            const headers = ['Code', 'Name', 'Parent_Code', 'Putaway_Strategy'];
            const rows = [
                ['CAT-001', 'Food & Beverage', '', 'fixed'],
                ['CAT-002', 'Packaging Materials', '', 'fifo'],
                ['CAT-003', 'Dairy Products', 'CAT-001', 'fifo'],
                ['CAT-004', 'Raw Ingredients', 'CAT-001', 'fixed']
            ];
            let csv = "data:text/csv;charset=utf-8,\uFEFF" + headers.join(",") + "\n" + rows.map(r => r.join(",")).join("\n");
            const link = document.createElement("a");
            link.href = encodeURI(csv);
            link.download = "item_categories_template.csv";
            document.body.appendChild(link);
            link.click();
            link.remove();
            this.showToast(this.isArabic ? "تم تحميل قالب استيراد المجموعات" : "Category template downloaded", "success");
        },

        downloadUOMTemplate() {
            const headers = ['UOM_Code', 'UOM_Name', 'Base_Unit', 'Conversion_Factor', 'Category'];
            const rows = [
                ['PCS', 'Piece (حبة / قطعة)', 'PCS', '1.0', 'Count'],
                ['BOX', 'Box (كرتونة 12 حبة)', 'PCS', '12.0', 'Packaging'],
                ['KG', 'Kilogram (كيلوجرام)', 'KG', '1.0', 'Weight'],
                ['G', 'Gram (جرام)', 'KG', '0.001', 'Weight'],
                ['LTR', 'Liter (لتر)', 'LTR', '1.0', 'Volume']
            ];
            let csv = "data:text/csv;charset=utf-8,\uFEFF" + headers.join(",") + "\n" + rows.map(r => r.join(",")).join("\n");
            const link = document.createElement("a");
            link.href = encodeURI(csv);
            link.download = "units_of_measure_template.csv";
            document.body.appendChild(link);
            link.click();
            link.remove();
            this.showToast(this.isArabic ? "تم تحميل قالب استيراد وحدات القياس" : "UOM template downloaded", "success");
        },

        // Item 8: File Upload & Template Download for Material Master
        triggerFileUpload() {
            if (this.$refs.importFileInput) {
                this.$refs.importFileInput.click();
            } else {
                const el = document.querySelector('input[type="file"][ref="importFileInput"]');
                if (el) el.click();
                else this.triggerImport();
            }
        },

        handleImportFile(event) {
            return this.handleExcelImport(event);
        },

        downloadTemplate() {
            const headers = ['SKU', 'Name', 'Category_Code', 'Base_UOM', 'Sales_Price', 'Cost_Price', 'Barcode', 'Reorder_Level', 'Description', 'Alternate_UOM', 'Conversion_Ratio', 'Has_BOM', 'Alternative_BOM_No', 'Is_Component', 'Header_Material', 'BOM_Qty', 'Alternative_Header_BOM_No'];
            const rows = [
                ['ITEM-1001', 'Al-Marai Milk 1L', 'CAT-003', 'PCS', '12.50', '9.00', '6281007010015', '50', 'Fresh cow milk 1 liter', 'CARTON', '12', '0', '', '0', '', '', ''],
                ['ITEM-1002', 'Finished Box Pack', 'CAT-004', 'PCS', '120.00', '80.00', '6281007010022', '10', 'Assembled gift box pack', 'BOX', '1', '1', '1', '0', '', '', ''],
                ['ITEM-1003', 'Raw Plastic Bottle', 'CAT-005', 'PCS', '0.00', '1.50', '', '100', 'Empty bottle component', '', '1', '0', '', '1', 'ITEM-1002', '1.0', '1']
            ];
            let csv = "data:text/csv;charset=utf-8,\uFEFF" + headers.join(",") + "\n" + rows.map(r => r.join(",")).join("\n");
            const link = document.createElement("a");
            link.href = encodeURI(csv);
            link.download = "item_master_import_template.csv";
            document.body.appendChild(link);
            link.click();
            link.remove();
            this.showToast(this.isArabic ? "تم تحميل نموذج استيراد الأصناف المطور" : "Advanced item template downloaded", "success");
        },

        // Items 12 & 13: PO Sourcing from PR & RFQ
        onPOPRSelect() {
            if (!this.forms.po.pr) return;
            const pr = (this.purchase_requisitions || []).find(p => p.id === parseInt(this.forms.po.pr));
            if (!pr) return;
            if (pr.lines && pr.lines.length > 0) {
                this.forms.po.lines = pr.lines.map(line => {
                    const mat = (this.materials_list || []).find(m => m.id === line.material);
                    return {
                        material: line.material,
                        sku: line.material_sku || (mat ? mat.sku : ''),
                        uom: mat ? (mat.base_uom || 'Unit') : 'Unit',
                        quantity: parseFloat(line.quantity || 1),
                        unit_price: mat ? parseFloat(mat.standard_price || 0) : 0,
                        discount_rate: 0,
                        tax_rate: 15,
                        pr_reference: pr.requisition_number
                    };
                });
                this.showToast(
                    this.isArabic ? `تم سحب ${pr.lines.length} بنود من طلب الشراء ${pr.requisition_number}` : `Imported ${pr.lines.length} lines from PR ${pr.requisition_number}`,
                    'success'
                );
            }
        },

        onPORFQSelect() {
            if (!this.forms.po.rfq) return;
            const rfq = (this.rfqs || []).find(r => r.id === parseInt(this.forms.po.rfq));
            if (!rfq) return;
            if (rfq.lines && rfq.lines.length > 0) {
                this.forms.po.lines = rfq.lines.map(line => {
                    const mat = (this.materials_list || []).find(m => m.id === line.material);
                    return {
                        material: line.material,
                        sku: mat ? mat.sku : '',
                        uom: mat ? (mat.base_uom || 'Unit') : 'Unit',
                        quantity: parseFloat(line.quantity || 1),
                        unit_price: parseFloat(line.target_price || 0),
                        discount_rate: 0,
                        tax_rate: 15,
                        pr_reference: rfq.rfq_number
                    };
                });
                this.showToast(
                    this.isArabic ? `تم سحب ${rfq.lines.length} بنود من طلب الأسعار ${rfq.rfq_number}` : `Imported ${rfq.lines.length} lines from RFQ ${rfq.rfq_number}`,
                    'success'
                );
            }
        },

        createPOFromLowStock() {
            if (!this.wms_stats.low_stock_list || this.wms_stats.low_stock_list.length === 0) {
                this.showToast(this.isArabic ? "لا توجد أصناف تحت حد الطلب" : "No items below reorder point", 'info');
                return;
            }

            // حساب الكمية المطلوبة = الحد الأقصى - الرصيد الحالي
            const lines = this.wms_stats.low_stock_list.map(item => ({
                material: item.id,
                sku: item.sku,
                name: item.name,
                quantity: Math.max(0, item.max_level - item.current_qty),
                unit_price: 0
            }));

            this.openModal('purchase_order', { items: lines });
        },
        async fetchPurchaseOrders() {
            try {
                const url = this.activeOpcoId
                    ? `/api/orders/?opco=${this.activeOpcoId}`
                    : '/api/orders/';
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    this.purchase_orders = Array.isArray(data) ? data : (data.results || []);
                }
                await this.fetchEnterpriseProcurementData();
            } catch (e) {
                console.error("Error fetching POs:", e);
            }
        },

        async fetchEnterpriseProcurementData() {
            try {
                const opcoParam = this.activeOpcoId ? `?opco=${this.activeOpcoId}` : '';
                const [prs, rfqs, sqs, comps, rtvs, transfers, scraps, salesRet] = await Promise.all([
                    fetch(`/api/purchase-requisitions/${opcoParam}`).then(r => r.ok ? r.json() : []),
                    fetch(`/api/rfqs/${opcoParam}`).then(r => r.ok ? r.json() : []),
                    fetch(`/api/supplier-quotations/${opcoParam}`).then(r => r.ok ? r.json() : []),
                    fetch(`/api/quotation-comparisons/${opcoParam}`).then(r => r.ok ? r.json() : []),
                    fetch(`/api/purchase-returns/${opcoParam}`).then(r => r.ok ? r.json() : []),
                    fetch(`/api/transfers/${opcoParam}`).then(r => r.ok ? r.json() : []),
                    fetch(`/api/scraps/${opcoParam}`).then(r => r.ok ? r.json() : []),
                    fetch(`/api/sales-returns/${opcoParam}`).then(r => r.ok ? r.json() : []),
                ]);
                this.purchase_requisitions = Array.isArray(prs) ? prs : (prs.results || []);
                this.rfqs = Array.isArray(rfqs) ? rfqs : (rfqs.results || []);
                this.supplier_quotations = Array.isArray(sqs) ? sqs : (sqs.results || []);
                this.quotation_comparisons = Array.isArray(comps) ? comps : (comps.results || []);
                this.purchase_returns = Array.isArray(rtvs) ? rtvs : (rtvs.results || []);
                this.warehouse_transfers = Array.isArray(transfers) ? transfers : (transfers.results || []);
                this.stock_scraps = Array.isArray(scraps) ? scraps : (scraps.results || []);
                this.sales_returns = Array.isArray(salesRet) ? salesRet : (salesRet.results || []);
                // مزامنة فواتير المشتريات لضمان ربطها بأوامر الشراء في الأزرار الذكية
                await this.fetchPurchaseInvoices();
            } catch (e) {
                console.error("Error fetching Enterprise procurement data:", e);
            }
        },


        async updatePOStatus(poId, newStatus) {
            try {
                this.loading = true;
                const res = await fetch(`/api/orders/${poId}/`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ status: newStatus })
                });

                if (res.ok) {
                    this.showToast(this.isArabic ? "تم تحديث حالة الطلب بنجاح" : "PO Status Updated", 'success');
                    await this.fetchPurchaseOrders(); // تحديث الجدول فوراً
                }
            } catch (e) {
                this.showToast("Network Error", 'error');
            } finally {
                this.loading = false;
            }
        },

        getPOTotalAmount(po) {
            if (!po) return 0;
            const grand = parseFloat(po.grand_total);
            if (!isNaN(grand) && grand > 0) return grand;
            const total = parseFloat(po.total_amount);
            if (!isNaN(total) && total > 0) return total;
            if (po.lines && po.lines.length > 0) {
                return po.lines.reduce((sum, l) => {
                    const lt = parseFloat(l.line_total);
                    if (!isNaN(lt) && lt > 0) return sum + lt;
                    return sum + (parseFloat(l.quantity || 0) * parseFloat(l.unit_price || 0));
                }, 0);
            }
            return 0;
        },

        viewPODetails(po) {
            this.editItem('po', po);
        },

        openPRDetails(pr) {
            this.selectedPR = JSON.parse(JSON.stringify(pr));
            this.showPRModal = true;
        },

        closePRDetails() {
            this.selectedPR = null;
            this.showPRModal = false;
        },

        editPR(pr) {
            this.closePRDetails();
            this.openModal('pr');
            this.$nextTick(() => {
                if (this.forms.pr) {
                    this.forms.pr = JSON.parse(JSON.stringify(pr));
                    this.isEditing = true;
                }
            });
        },

        openRFQDetails(rfq) {
            this.selectedRFQ = JSON.parse(JSON.stringify(rfq));
            this.showRFQModal = true;
        },

        closeRFQDetails() {
            this.selectedRFQ = null;
            this.showRFQModal = false;
        },

        getLinkedRFQsForPR(prId) {
            if (!prId) return [];
            return (this.rfqs || []).filter(r => r.pr == prId || r.purchase_requisition == prId);
        },

        getLinkedPOsForPR(prId) {
            if (!prId) return [];
            return (this.purchase_orders || []).filter(p => p.pr == prId || p.purchase_requisition == prId);
        },

        getQuotationsForRFQ(rfqId) {
            if (!rfqId) return [];
            return (this.supplier_quotations || []).filter(sq => sq.rfq == rfqId);
        },

        getComparisonsForRFQ(rfqId) {
            if (!rfqId) return [];
            return (this.quotation_comparisons || []).filter(c => c.rfq == rfqId);
        },

        getPOsForRFQ(rfqId) {
            if (!rfqId) return [];
            return (this.purchase_orders || []).filter(p => p.rfq == rfqId);
        },

        onRFQPRSelected() {
            if (!this.forms.rfq || !this.forms.rfq.pr) {
                if (this.forms.rfq) {
                    this.forms.rfq.lines = [{ selected: true, material: '', quantity: 1, target_price: 0 }];
                }
                return;
            }
            const pr = (this.purchase_requisitions || []).find(p => p.id == this.forms.rfq.pr);
            if (pr && pr.lines && pr.lines.length > 0) {
                this.forms.rfq.lines = pr.lines.map(l => ({
                    selected: true,
                    material: l.material,
                    material_name: l.material_name || (this.materials_list.find(m => m.id === l.material)?.name) || '',
                    material_sku: l.material_sku || (this.materials_list.find(m => m.id === l.material)?.sku) || '',
                    quantity: l.quantity,
                    target_price: l.estimated_price || 0
                }));
                if (!this.forms.rfq.title) {
                    this.forms.rfq.title = this.isArabic
                        ? `طلب تقديم عروض أسعار لطلب الشراء #${pr.requisition_number || pr.id}`
                        : `RFQ for PR #${pr.requisition_number || pr.id}`;
                }
            }
        },

        toggleAllRFQLines(selectAll) {
            if (this.forms.rfq && Array.isArray(this.forms.rfq.lines)) {
                this.forms.rfq.lines.forEach(l => { l.selected = !!selectAll; });
            }
        },

        onSQRFQSelected() {
            if (!this.forms.sq || !this.forms.sq.rfq) return;
            const rfq = (this.rfqs || []).find(r => r.id == this.forms.sq.rfq) || this.selectedRFQ;
            if (rfq && rfq.lines && rfq.lines.length > 0) {
                this.forms.sq.lines = rfq.lines.map(l => ({
                    material: l.material,
                    material_name: l.material_name || (this.materials_list.find(m => m.id === l.material)?.name) || '',
                    material_sku: l.material_sku || (this.materials_list.find(m => m.id === l.material)?.sku) || '',
                    quantity: l.quantity,
                    unit_price: l.target_price || 0,
                    discount_rate: 0,
                    tax_rate: 15
                }));
            }
        },

        onSQFileSelected(e) {
            const file = e.target.files && e.target.files[0];
            if (file) {
                this.sqAttachmentFile = file;
            }
        },

        copyVendorPortalLink(rfq) {
            if (!rfq) return;
            const token = rfq.portal_token || rfq.id;
            const url = `${window.location.origin}/portal/rfq/${token}/`;
            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(url).then(() => {
                    this.showToast(this.isArabic ? "تم نسخ رابط صفحة المورد إلى الحافظة بنجاح!" : "Vendor portal link copied to clipboard!", "success");
                }).catch(() => {
                    prompt(this.isArabic ? "انسخ الرابط التالي:" : "Copy this URL:", url);
                });
            } else {
                prompt(this.isArabic ? "انسخ الرابط التالي:" : "Copy this URL:", url);
            }
        },

        openVendorPortal(rfq) {
            if (!rfq) return;
            const token = rfq.portal_token || rfq.id;
            window.open(`/portal/rfq/${token}/`, '_blank');
        },

        getPOInvoices(poRef) {
            if (!poRef) return [];
            const poId = typeof poRef === 'object' ? (poRef.id || poRef.po_number) : poRef;
            const allInvoices = (this.purchaseInvoices && this.purchaseInvoices.length) ? this.purchaseInvoices : (this.purchase_invoices || []);
            const targetPO = (this.purchase_orders || []).find(p => p.id == poId || p.po_number === poId) || (typeof poRef === 'object' ? poRef : null);
            const poNumber = targetPO ? targetPO.po_number : (typeof poId === 'string' ? poId : '');

            return allInvoices.filter(inv => {
                if (inv.purchase_order && (inv.purchase_order == poId || (targetPO && inv.purchase_order == targetPO.id))) return true;
                if (inv.po_id && (inv.po_id == poId || (targetPO && inv.po_id == targetPO.id))) return true;
                if (poNumber && (inv.po_number === poNumber || (inv.extra_data && (inv.extra_data.po_number === poNumber || inv.extra_data.po_id == poId)))) return true;
                return false;
            });
        },

        getPOInvoicesCount(poRef) {
            return this.getPOInvoices(poRef).length;
        },

        openPurchaseInvoiceForPO(po) {
            if (!po) return;
            this.showModal = true;
            this.modalType = 'purchase_invoice';
            this.$nextTick(() => {
                if (!this.forms.purchase_invoice) {
                    this.forms.purchase_invoice = {};
                }
                this.forms.purchase_invoice.vendor = po.vendor || po.vendor_id;
                this.forms.purchase_invoice.purchase_order = po.id;
                this.forms.purchase_invoice.bill_date = new Date().toISOString().substring(0, 10);
                this.forms.purchase_invoice.due_date = new Date().toISOString().substring(0, 10);
                if (typeof this.onPurchaseInvoicePOSelected === 'function') {
                    this.onPurchaseInvoicePOSelected();
                } else if (typeof this.onPurchaseInvoicePOSelect === 'function') {
                    this.onPurchaseInvoicePOSelect();
                }
            });
        },

        async openPurchaseInvoiceDetails(inv) {
            if (!inv) return;
            this.selectedPurchaseInvoice = inv;
            this.showInvoiceDetailsModal = true;
            this.invoiceDetailsTab = 'items';

            try {
                const res = await fetch(`/api/accounting/purchase-invoices/${inv.id}/`);
                if (res.ok) {
                    const detailed = await res.json();
                    this.selectedPurchaseInvoice = detailed;
                }
            } catch (err) {
                console.error("openPurchaseInvoiceDetails error:", err);
            }
        },

        closePurchaseInvoiceDetails() {
            this.showInvoiceDetailsModal = false;
            this.selectedPurchaseInvoice = null;
        },

        async cancelAndReversePurchaseInvoice(inv) {
            if (!inv) return;
            const confirmMsg = this.isArabic 
                ? `هل أنت متأكد من إلغاء وعكس فاتورة المشتريات رقم ${inv.invoice_number}؟\nسيتم إنشاء قيود عكسية بالأستاذ العام (Debit/Credit Reversal) وتعديل رصيد المورد.` 
                : `Are you sure you want to cancel and reverse bill ${inv.invoice_number}? Counter GL entries will be created and vendor debt adjusted.`;
            if (!confirm(confirmMsg)) return;

            try {
                this.loading = true;
                const res = await fetch(`/api/accounting/purchase-invoices/${inv.id}/cancel/`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    }
                });
                const data = await res.json();
                if (res.ok) {
                    this.showToast(data.message || (this.isArabic ? "تم عكس وإلغاء الفاتورة والقيود بنجاح" : "Bill cancelled and GL reversed successfully"), 'success');
                    if (data.invoice) {
                        this.selectedPurchaseInvoice = data.invoice;
                    } else {
                        inv.status = 'CANCELLED';
                    }
                    await this.fetchPurchaseInvoices();
                    await this.fetchGLEntries();
                    await this.fetchAccounts();
                } else {
                    this.showToast(data.error || (this.isArabic ? "فشل إلغاء وعكس الفاتورة" : "Failed to cancel bill"), 'error');
                }
            } catch (e) {
                this.showToast(this.isArabic ? "خطأ في الاتصال بالسيرفر" : "Network error", 'error');
            } finally {
                this.loading = false;
            }
        },

        createPOFromPR(pr) {
            this.closePRDetails();
            this.openModal('po');
            this.$nextTick(() => {
                if (this.forms.po) {
                    this.forms.po.pr = pr.id;
                    this.onPRSelected();
                }
            });
        },

        async approvePR(prId) {
            try {
                this.loading = true;
                const res = await fetch(`/api/purchase-requisitions/${prId}/approve/`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') }
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم اعتماد طلب الشراء بنجاح" : "PR Approved", 'success');
                    if (this.selectedPR && this.selectedPR.id === prId) {
                        this.selectedPR.status = 'APPROVED';
                    }
                    await this.fetchEnterpriseProcurementData();
                }
            } catch (e) {
                this.showToast("Network Error", 'error');
            } finally {
                this.loading = false;
            }
        },

        async convertPRToRFQ(prId) {
            try {
                this.loading = true;
                const res = await fetch(`/api/purchase-requisitions/${prId}/convert_to_rfq/`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') }
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم تحويل طلب الشراء إلى طلب أسعار (RFQ)" : "Converted to RFQ", 'success');
                    if (this.selectedPR && this.selectedPR.id === prId) {
                        this.selectedPR.status = 'CONVERTED';
                    }
                    this.closePRDetails();
                    this.procTab = 'rfqs';
                    await this.fetchEnterpriseProcurementData();
                } else {
                    const err = await res.json();
                    this.showToast(err.error || "Failed to convert PR", 'error');
                }
            } catch (e) {
                this.showToast("Network Error", 'error');
            } finally {
                this.loading = false;
            }
        },

        async approveComparisonAndGeneratePO(compId, winningSqId) {
            try {
                this.loading = true;
                const res = await fetch(`/api/quotation-comparisons/${compId}/approve_and_generate_po/`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({ winning_quotation_id: winningSqId })
                });
                if (res.ok) {
                    const data = await res.json();
                    this.showToast(this.isArabic ? `تم اعتماد العرض وإنشاء أمر التوريد ${data.po_number}` : `Generated PO ${data.po_number}`, 'success');
                    this.procTab = 'pos';
                    await this.fetchPurchaseOrders();
                } else {
                    const err = await res.json();
                    this.showToast(err.error || "Failed to generate PO", 'error');
                }
            } catch (e) {
                this.showToast("Network Error", 'error');
            } finally {
                this.loading = false;
            }
        },


        // دالة لبدء عملية الصرف بناءً على أمر البيع
        startDelivery(so) {
            this.view = 'inventory_module';
            this.activeOperation = 'so_delivery';
            this.modalType = 'delivery';
            this.showModal = true;
        },
        async updateSOStatus(soId, newStatus) {
            try {
                this.loading = true;
                const res = await fetch(`/api/sales-orders/${soId}/`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ status: newStatus })
                });

                if (res.ok) {
                    this.showToast(this.isArabic ? "تم تأكيد الأمر بنجاح" : "Order Confirmed", 'success');
                    await this.fetchSalesOrders();
                    if (this.showModal && this.modalType === 'salesorder' && this.forms.salesorder && Number(this.forms.salesorder.id) === Number(soId)) {
                        const updated = (this.salesOrders || []).find(o => Number(o.id) === Number(soId));
                        if (updated) {
                            const activeTab = this.forms.salesorder.activeTab || 'items';
                            this.forms.salesorder = { ...JSON.parse(JSON.stringify(updated)), activeTab };
                        } else {
                            this.forms.salesorder.status = newStatus;
                        }
                    }
                }
            } catch (e) {
                this.showToast("Error", 'error');
            } finally {
                this.loading = false;
            }
        },

        async fetchMaterialsList() {
            try {
                let url = '/api/materials/';
                let params = [];
                if (this.activeOpcoId) {
                    params.push(`opco=${this.activeOpcoId}`);
                }
                // If we are in POS module, fetch only balances for this terminal
                if (this.view === 'restaurant_pos_module' && this.selectedTerminalId) {
                    params.push(`terminal=${this.selectedTerminalId}`);
                }
                if (params.length > 0) {
                    url += '?' + params.join('&');
                }
                const res = await fetch(url);
                if (res.ok) {
                    const data = await res.json();
                    this.materials_list = Array.isArray(data) ? data : (data.results || []);
                }
            } catch (e) { console.error(e); }
        },

        getBinLocationName(binId) {
            const bin = this.bins.find(b => b.id === binId);
            if (!bin) return '...';
            const loc = this.plants.find(l => l.id === bin.plant);
            return loc ? loc.name : '...';
        },

        getItemTotalStock(item) {
            if (!item) return 0;
            if (item.variants && item.variants.length > 0) {
                return item.variants.reduce((sum, v) => sum + parseFloat(v.on_hand || 0), 0);
            }
            return parseFloat(item.on_hand || 0);
        },
        toggleItemExpand(itemId) {
            const idx = this.expandedItemRows.indexOf(itemId);
            if (idx > -1) {
                this.expandedItemRows.splice(idx, 1);
            } else {
                this.expandedItemRows.push(itemId);
            }
        },
        isItemExpanded(itemId) {
            return this.expandedItemRows.includes(itemId);
        },
        async toggleBinActive(bin) {
            try {
                this.loading = true;
                const newStatus = !(bin.is_active !== false);
                const res = await fetch(`/api/bins/${bin.id}/`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ is_active: newStatus })
                });
                if (res.ok) {
                    bin.is_active = newStatus;
                    this.showToast(this.isArabic ? (newStatus ? "تم تفعيل الرف بنجاح" : "تم تعطيل الرف بنجاح") : "Bin status updated", 'success');
                } else {
                    const err = await res.json().catch(() => ({}));
                    const msg = err.error || err.detail || (this.isArabic ? "فشل تحديث حالة الرف" : "Failed to update bin status");
                    this.showToast(msg, 'error');
                }
            } catch (e) {
                console.error("toggleBinActive error:", e);
                this.showToast(this.isArabic ? "خطأ في الشبكة" : "Network Error", 'error');
            } finally {
                this.loading = false;
            }
        },
        openVariantsManagerModal(item) {
            this.selectedMasterItemForVariants = item;
            this.showVariantFormPanel = false;
            this.showMasterVariantManagerModal = true;
        },
        closeVariantsManagerModal() {
            this.showMasterVariantManagerModal = false;
            this.selectedMasterItemForVariants = null;
            this.showVariantFormPanel = false;
        },
        openAddVariantForm() {
            if (!this.selectedMasterItemForVariants) return;
            const existingCount = (this.selectedMasterItemForVariants.variants || []).length + 1;
            const parentSku = this.selectedMasterItemForVariants.sku || 'ITEM';
            this.isEditingVariant = false;
            this.variantForm = {
                id: null,
                variant_name: '',
                sku: `${parentSku}-V${existingCount}`,
                barcode: '',
                sales_price: parseFloat(this.selectedMasterItemForVariants.sales_price || 0)
            };
            this.variantImagePreview = null;
            this.variantFileToUpload = null;
            this.showVariantFormPanel = true;
        },
        editVariantItem(variant) {
            this.isEditingVariant = true;
            this.variantForm = {
                id: variant.id,
                variant_name: variant.variant_name || '',
                sku: variant.sku || '',
                barcode: variant.barcode || '',
                sales_price: parseFloat(variant.sales_price || this.selectedMasterItemForVariants.sales_price || 0)
            };
            this.variantImagePreview = variant.image ? this.fixImagePath(variant.image) : null;
            this.variantFileToUpload = null;
            this.showVariantFormPanel = true;
        },
        handleVariantImageChange(e) {
            const file = e.target.files && e.target.files[0];
            if (file) {
                this.variantFileToUpload = file;
                this.variantImagePreview = URL.createObjectURL(file);
            }
        },
        async saveVariantItem() {
            if (!this.selectedMasterItemForVariants || !this.variantForm.variant_name || !this.variantForm.sku) {
                this.showToast(this.isArabic ? "برجاء إدخال كود المتغير واسم التدرج" : "Please fill required fields", 'error');
                return;
            }
            try {
                this.savingVariant = true;
                const parent = this.selectedMasterItemForVariants;
                const formData = new FormData();

                formData.append('parent_template', parent.id);
                formData.append('variant_name', this.variantForm.variant_name);
                formData.append('name', `${parent.name} (${this.variantForm.variant_name})`);
                formData.append('sku', this.variantForm.sku);
                formData.append('barcode', this.variantForm.barcode || '');
                formData.append('sales_price', this.variantForm.sales_price || parent.sales_price || 0);
                formData.append('base_uom', parent.base_uom || 'PCS');
                if (parent.category) formData.append('category', parent.category);
                if (parent.sale_group) formData.append('sale_group', parent.sale_group);
                formData.append('is_pos_item', parent.is_pos_item ? 'true' : 'false');
                if (this.activeOpcoId) formData.append('opco', this.activeOpcoId);

                if (this.variantFileToUpload) {
                    formData.append('image', this.variantFileToUpload);
                }

                const isEdit = this.isEditingVariant && this.variantForm.id;
                const url = isEdit ? `/api/materials/${this.variantForm.id}/` : '/api/materials/';
                const method = isEdit ? 'PATCH' : 'POST';

                const res = await fetch(url, {
                    method: method,
                    headers: {
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: formData
                });

                if (res.ok) {
                    if (!parent.has_variants) {
                        await fetch(`/api/materials/${parent.id}/`, {
                            method: 'PATCH',
                            headers: {
                                'Content-Type': 'application/json',
                                'X-CSRFToken': this.getCookie('csrftoken')
                            },
                            body: JSON.stringify({ has_variants: true })
                        });
                    }

                    this.showToast(this.isArabic ? "تم حفظ بيانات المتغير بنجاح" : "Variant saved successfully", 'success');
                    this.showVariantFormPanel = false;
                    await this.fetchMaterials();
                    
                    if (this.materials_list) {
                        const updatedParent = this.materials_list.find(m => m.id === parent.id);
                        if (updatedParent) {
                            this.selectedMasterItemForVariants = updatedParent;
                        }
                    }
                } else {
                    const errData = await res.json().catch(() => ({}));
                    const msg = errData.error || errData.detail || (this.isArabic ? "فشل حفظ المتغير" : "Failed to save variant");
                    this.showToast(msg, 'error');
                }
            } catch (e) {
                console.error("saveVariantItem error:", e);
                this.showToast(this.isArabic ? "خطأ أثناء حفظ المتغير" : "Error saving variant", 'error');
            } finally {
                this.savingVariant = false;
            }
        },
        async uploadVariantImageDirect(e, variant) {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            try {
                this.loading = true;
                const formData = new FormData();
                formData.append('image', file);
                const res = await fetch(`/api/materials/${variant.id}/`, {
                    method: 'PATCH',
                    headers: {
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: formData
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم تحديث صورة المتغير بنجاح" : "Variant photo updated", 'success');
                    await this.fetchMaterials();
                    if (this.selectedMasterItemForVariants && this.materials_list) {
                        const updatedParent = this.materials_list.find(m => m.id === this.selectedMasterItemForVariants.id);
                        if (updatedParent) this.selectedMasterItemForVariants = updatedParent;
                    }
                }
            } catch (err) {
                console.error(err);
            } finally {
                this.loading = false;
            }
        },
        async deleteVariantItem(variantId) {
            if (!confirm(this.isArabic ? "هل أنت متأكد من حذف هذا المتغير؟" : "Are you sure you want to delete this variant?")) return;
            try {
                this.loading = true;
                const res = await fetch(`/api/materials/${variantId}/`, {
                    method: 'DELETE',
                    headers: {
                        'X-CSRFToken': this.getCookie('csrftoken')
                    }
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم حذف المتغير بنجاح" : "Variant deleted", 'success');
                    await this.fetchMaterials();
                    if (this.selectedMasterItemForVariants && this.materials_list) {
                        const updatedParent = this.materials_list.find(m => m.id === this.selectedMasterItemForVariants.id);
                        if (updatedParent) this.selectedMasterItemForVariants = updatedParent;
                    }
                }
            } catch (err) {
                console.error(err);
            } finally {
                this.loading = false;
            }
        },
        openLightbox(imageUrl, title = '') {
            if (!imageUrl) return;
            this.lightboxImageUrl = imageUrl;
            this.lightboxTitle = title;
            this.showImageLightboxModal = true;
        },
        async addGalleryImage(e) {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            try {
                this.loading = true;
                const formData = new FormData();
                formData.append('image', file);
                const res = await fetch('/api/materials/', {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: formData
                });
                if (res.ok) {
                    const data = await res.json();
                    if (!this.forms.material.extra_images) {
                        this.forms.material.extra_images = [];
                    }
                    if (data.image) {
                        this.forms.material.extra_images.push(data.image);
                        this.showToast(this.isArabic ? "تم إضافة الصورة للمعرض" : "Photo added to gallery", 'success');
                    }
                }
            } catch (err) {
                console.error(err);
            } finally {
                this.loading = false;
            }
        },
        async fetchCategories() {
            try {
                const res = await fetch('/api/categories/');
                if (res.ok) {
                    const data = await res.json();
                    this.categories = Array.isArray(data) ? data : (data.results || []);
                }
            } catch (e) {
                console.error("fetchCategories error:", e);
            }
        },
        async fetchSaleGroups() {
            try {
                const res = await fetch('/api/sale-groups/');
                if (res.ok) {
                    const data = await res.json();
                    this.sale_groups = Array.isArray(data) ? data : (data.results || []);
                }
            } catch (e) {
                console.error("fetchSaleGroups error:", e);
            }
        },
        downloadCSVTemplate(filename, headers, sampleRow) {
            const csvContent = "data:text/csv;charset=utf-8,\uFEFF" + [headers.join(','), sampleRow.join(',')].join('\n');
            const encodedUri = encodeURI(csvContent);
            const link = document.createElement("a");
            link.setAttribute("href", encodedUri);
            link.setAttribute("download", filename);
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            this.showToast(this.isArabic ? `تم تحميل نموذج ${filename} بنجاح` : `${filename} downloaded successfully`, 'success');
        },
        downloadOpCoTemplate() {
            this.downloadCSVTemplate("opco_template.csv", ["name", "code", "currency", "is_holding"], ["KYRMA", "KYR01", "EGP", "false"]);
        },
        downloadPlantTemplate() {
            this.downloadCSVTemplate("plant_template.csv", ["code", "name", "opco_code"], ["PL01", "KYRMA HQ Plant", "KYR01"]);
        },
        downloadLocationTemplate() {
            this.downloadCSVTemplate("location_template.csv", ["code", "name", "plant_code"], ["RECEIVING", "Main Receiving Area", "PL01"]);
        },
        downloadBinTemplate() {
            this.downloadCSVTemplate("bin_template.csv", ["code", "name", "plant_code", "is_active"], ["a-101", "Rack A Shelf 101", "PL01", "true"]);
        },

        async fetchSaleGroups() {
            try {
                const url = this.activeOpcoId ? `/api/sale-groups/?opco=${this.activeOpcoId}` : '/api/sale-groups/';
                const res = await fetch(url);
                if (res.ok) {
                    this.sale_groups = await res.json();
                }
            } catch (e) { console.error("Error fetching sale groups:", e); }
        },

        async addSaleGroup() {
            const { value: name } = await Swal.fire({
                title: this.isArabic ? 'إضافة مجموعة بيعية جديدة' : 'Add New Sale Group',
                input: 'text',
                inputPlaceholder: this.isArabic ? 'اسم المجموعة (مثلاً: مشروبات، بيتزا...)' : 'Group Name (e.g. Drinks, Pizza...)',
                showCancelButton: true,
                confirmButtonText: this.isArabic ? 'حفظ' : 'Save'
            });

            if (name) {
                try {
                    const res = await fetch('/api/sale-groups/', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'X-CSRFToken': this.getCookie('csrftoken')
                        },
                        body: JSON.stringify({ 
                            name: name,
                            opco: this.activeOpcoId
                        })
                    });
                    if (res.ok) {
                        this.showToast(this.isArabic ? "تمت الإضافة بنجاح" : "Group added successfully", 'success');
                        this.fetchSaleGroups();
                    }
                } catch (e) { this.showToast("Error", 'error'); }
            }
        },

        // --- Kitchen Display System (KDS) Methods ---
        async fetchKDSOrders() {
            try {
                const res = await fetch(`/api/pos/orders/kds_orders/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    const data = await res.json();
                    if (data.length > this.kdsOrders.length) {
                        // Notify kitchen of new orders
                        const newOrdersCount = data.length - this.kdsOrders.length;
                        this.showToast(this.isArabic ? `وصل ${newOrdersCount} طلب جديد للمطبخ!` : `${newOrdersCount} New Orders Received!`, "success");
                        
                        const sound = this.$refs.notificationSound;
                        if (sound) {
                            sound.currentTime = 0;
                            sound.play().catch(e => console.log("Sound blocked"));
                        }
                    }
                    this.kdsOrders = data;
                }
            } catch (e) { console.error("KDS Fetch Error", e); }
        },

        onKDSDragStart(event, order) {
            this.draggedOrder = order;
            event.dataTransfer.effectAllowed = 'move';
            event.target.classList.add('opacity-50');
        },

        async onKDSDrop(event, targetStatus) {
            if (!this.draggedOrder) return;
            const order = this.draggedOrder;
            if (order.status === targetStatus) return;
            try {
                const res = await fetch(`/api/pos/orders/${order.id}/update_kitchen_status/`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ status: targetStatus })
                });
                if (res.ok) {
                    order.status = targetStatus;
                    if (targetStatus === 'inprogress') order.started_at = new Date().toISOString();
                    this.showToast(this.isArabic ? "تم تحديث حالة الطلب" : "Order status updated", "success");
                    await this.fetchKDSOrders();
                }
            } catch (e) {
                this.showToast("KDS Update Error", "error");
            } finally {
                this.draggedOrder = null;
            }
        },

        async updateOrderStatus(orderId, targetStatus) {
            try {
                this.loading = true;
                const res = await fetch(`/api/pos/orders/${orderId}/update_kitchen_status/`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ status: targetStatus })
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم تحديث حالة الطلب" : "Order status updated", "success");
                    await this.fetchKDSOrders();
                }
            } catch (e) {
                this.showToast("KDS Update Error", "error");
            } finally {
                this.loading = false;
            }
        },

        getWaitTime(timestamp) {
            if (!timestamp) return '0m';
            const start = new Date(timestamp);
            const now = this.kdsCurrentTime;
            const diff = Math.floor((now - start) / 1000);
            if (diff < 60) return `${diff}s`;
            const mins = Math.floor(diff / 60);
            const secs = diff % 60;
            return `${mins}m ${secs}s`;
        },

        canAccess(module) {
            const role = (this.user.role || '').toLowerCase();
            if (role === 'admin' || this.user.is_superuser) return true;
            
            // Mapping roles to permissions
            const permissions = {
                'dashboard': ['manager', 'admin'],
                'inventory_module': ['warehouse', 'manager', 'admin'],
                'procurement_module': ['warehouse', 'manager', 'admin'],
                'sales_module': ['manager', 'admin'],
                'accounting_module': ['manager', 'admin'],
                'contracting_module': ['manager', 'admin', 'warehouse'],
                'users': ['manager', 'admin'],
                'global_config': ['manager', 'admin'],
                'org_builder': ['manager', 'admin'],
                
                // Restaurant POS Internal Tabs
                'pos_cashier': ['cashier', 'manager', 'admin'],
                'pos_kitchen': ['kitchen', 'manager', 'admin'],
                'pos_dashboard': ['manager', 'admin'],
                'pos_recipes': ['warehouse', 'manager', 'admin'],
                'pos_history': ['manager', 'admin']
            };

            if (permissions[module]) {
                return permissions[module].includes(role);
            }
            return true; // Default Allow
        },

        async fetchCompanyUsers() {
            if (!this.activeOpcoId || this.activeOpcoId === 'null') return;
            try {
                const res = await fetch(`/api/company-users/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.companyUsers = await res.json();
                } else {
                    const errorText = await res.text();
                    console.error("Fetch Users Error Response:", errorText);
                }
            } catch (e) { console.error("Fetch Users Error", e); }
        },

        async saveCompanyUser() {
            try {
                const isNew = !this.forms.user.id;
                const url = isNew ? '/api/company-users/' : `/api/company-users/${this.forms.user.id}/`;
                const method = isNew ? 'POST' : 'PUT';
                
                const res = await fetch(url, {
                    method: method,
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({
                        email: this.forms.user.email,
                        role: this.forms.user.role,
                        company: this.forms.user.company || this.activeOpcoId,
                        password: this.forms.user.password
                    })
                });

                if (res.ok) {
                    this.showToast(this.isArabic ? "تم حفظ المستخدم" : "User saved successfully", "success");
                    this.showModal = false;
                    this.forms.user.password = '';
                    await this.fetchCompanyUsers();
                } else {
                    const err = await res.json();
                    this.showToast(err.error || "Error saving user", "error");
                }
            } catch (e) { console.error("Save User Error", e); }
        },

        async deleteCompanyUser(id) {
            const targetUser = (this.companyUsers || []).find(u => u.id === id);
            
            // 🚀 Item 04: فحص إذا كان المستخدم أدمن والأدمن الوحيد
            if (targetUser && targetUser.role === 'admin') {
                const adminCount = (this.companyUsers || []).filter(u => u.role === 'admin').length;
                if (adminCount <= 1) {
                    await Swal.fire({
                        title: this.isArabic ? 'تنبيه: تعذر حذف المسؤول' : 'Cannot Delete Administrator',
                        html: this.isArabic 
                            ? '<strong>لا يمكن حذف المسؤول (Administrator) الوحيد للنظام.</strong><br/><br/>يجب إنشاء وتعيين مسؤول آخر أولاً قبل حذف الحساب الحالي.'
                            : '<strong>It is not possible to delete the only administrator.</strong><br/><br/>Another administrator should be created before deleting the original administrator.',
                        icon: 'error',
                        confirmButtonText: this.isArabic ? 'فهمت ذلك' : 'Understood',
                        confirmButtonColor: '#4f46e5'
                    });
                    return;
                }
            }

            const { isConfirmed } = await Swal.fire({
                title: this.isArabic ? 'تأكيد الحذف' : 'Confirm Delete',
                text: this.isArabic ? "هل أنت متأكد من حذف هذا المستخدم؟" : "Are you sure you want to delete this user?",
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#dc3545',
                cancelButtonColor: '#6c757d',
                confirmButtonText: this.isArabic ? 'نعم، حذف' : 'Yes, delete',
                cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel'
            });
            if (!isConfirmed) return;
            try {
                const res = await fetch(`/api/company-users/${id}/`, {
                    method: 'DELETE',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') }
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم الحذف" : "Deleted successfully", "success");
                    await this.fetchCompanyUsers();
                } else {
                    const errData = await res.json().catch(() => ({}));
                    await Swal.fire({
                        title: this.isArabic ? 'تعذر الحذف' : 'Deletion Failed',
                        text: errData.detail || errData.error || (this.isArabic ? 'حدث خطأ أثناء عملية الحذف' : 'Error deleting user'),
                        icon: 'error',
                        confirmButtonText: this.isArabic ? 'موافق' : 'OK'
                    });
                }
            } catch (e) { console.error("Delete User Error", e); }
        },

        formatTime(isoString) {
            if (!isoString) return '--:--';
            const date = new Date(isoString);
            return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        },

        handleNotificationAction(action, idx) {
            if (action === 'delete' || action === 'done') {
                this.notifications.splice(idx, 1);
            } else if (action === 'postpone') {
                const notif = this.notifications[idx];
                this.notifications.splice(idx, 1);
                // Re-add after 1 minute (simplified postpone)
                setTimeout(() => {
                    this.notifications.push(notif);
                    this.showToast(this.isArabic ? "تذكير: " + notif.title : "Reminder: " + notif.title, "info");
                }, 60000);
            }
        },

        async checkPOSStatusUpdates() {
            try {
                const res = await fetch(`/api/pos/orders/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    const data = await res.json();
                    data.forEach(order => {
                        const oldStatus = this.posOrdersState[order.id];
                        if (oldStatus && oldStatus !== order.status) {
                            // Status changed! Notify cashier
                            let msg = this.isArabic ? 
                                `تغيرت حالة الطلب ${order.order_ref} إلى ${order.status}` : 
                                `Order ${order.order_ref} status changed to ${order.status}`;
                            
                            this.notifications.unshift({
                                type: 'pos_ready',
                                title: this.isArabic ? 'تحديث طلب' : 'Order Update',
                                message: msg,
                                time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                            });

                            if (order.status === 'done' || order.status === 'paid') {
                                this.showToast(msg, "success");
                            }
                        }
                        this.posOrdersState[order.id] = order.status;
                    });
                }
            } catch (e) { console.error("POS Update Check Error", e); }
        },

        async checkInventoryFreezeStatus() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/wms/opening-inventory/?opco=${this.activeOpcoId}&action=status`);
                if (res.ok) {
                    const data = await res.json();
                    this.isInventoryCountActive = !!data.is_inventory_active;
                }
            } catch (e) {
                console.error("Error checking inventory status:", e);
            }
        },

        async startInventoryCount() {
            if (!this.activeOpcoId) return;
            this.loading = true;
            try {
                const res = await fetch('/api/wms/opening-inventory/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({
                        opco: this.activeOpcoId,
                        action: 'start'
                    })
                });
                if (res.ok) {
                    const data = await res.json();
                    this.isInventoryCountActive = !!data.is_inventory_active;
                    this.showToast(
                        this.isArabic ? "تم بدء جرد الرصيد الافتتاحي وتجميد الحركات بنجاح." : "Opening Inventory Count started and transactions frozen successfully.",
                        "success"
                    );
                } else {
                    const err = await res.json();
                    this.showToast(err.error || "Failed to start count", "error");
                }
            } catch (e) {
                console.error("Error starting inventory count:", e);
                this.showToast("Connection error", "error");
            } finally {
                this.loading = false;
            }
        },

        async cancelInventoryCount() {
            if (!this.activeOpcoId) return;
            const { isConfirmed } = await Swal.fire({
                title: this.isArabic ? 'تنبيه' : 'Warning',
                text: this.isArabic ? "هل أنت متأكد من إلغاء عملية الجرد؟ سيتم إلغاء تجميد الحركات فوراً." : "Are you sure you want to cancel the count? Transactions will be unfrozen immediately.",
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#dc3545',
                cancelButtonColor: '#6c757d',
                confirmButtonText: this.isArabic ? 'نعم، إلغاء الجرد' : 'Yes, cancel count',
                cancelButtonText: this.isArabic ? 'تراجع' : 'Cancel'
            });
            if (!isConfirmed) return;
            this.loading = true;
            try {
                const res = await fetch('/api/wms/opening-inventory/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({
                        opco: this.activeOpcoId,
                        action: 'cancel'
                    })
                });
                if (res.ok) {
                    const data = await res.json();
                    this.isInventoryCountActive = !!data.is_inventory_active;
                    this.openingCountReviewItems = [];
                    this.openingCountErrors = [];
                    this.openingCountSortKey = '';
                    this.openingCountSortAsc = true;
                    this.showToast(
                        this.isArabic ? "تم إلغاء الجرد وإلغاء تجميد حركة العمليات بنجاح." : "Inventory count cancelled and system unfrozen successfully.",
                        "success"
                    );
                } else {
                    const err = await res.json();
                    this.showToast(err.error || "Failed to cancel count", "error");
                }
            } catch (e) {
                console.error("Error cancelling inventory count:", e);
                this.showToast("Connection error", "error");
            } finally {
                this.loading = false;
            }
        },

        printInventorySheet() {
            if (!this.activeOpcoId) return;
            const url = `/api/wms/opening-inventory/?opco=${this.activeOpcoId}&action=print_sheet`;
            window.open(url, '_blank');
        },

        exportInventoryExcel() {
            if (!this.activeOpcoId) return;
            const url = `/api/wms/opening-inventory/?opco=${this.activeOpcoId}&action=export_excel`;
            window.open(url, '_blank');
        },

        async uploadInventoryFile(event) {
            if (!this.activeOpcoId) return;
            const file = event.target.files[0];
            if (!file) return;
            this.loading = true;
            try {
                const formData = new FormData();
                formData.append('file', file);
                formData.append('opco', this.activeOpcoId);
                formData.append('action', 'upload');

                const res = await fetch('/api/wms/opening-inventory/', {
                    method: 'POST',
                    headers: {
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: formData
                });
                if (res.ok) {
                    const data = await res.json();
                    this.openingCountReviewItems = data.items || [];
                    this.openingCountErrors = data.errors || [];
                    this.showToast(
                        this.isArabic ? "تم رفع وتدقيق الملف بنجاح. يرجى مراجعة فروقات الجرد أدناه." : "File uploaded and audited successfully. Please review discrepancy table below.",
                        "success"
                    );
                } else {
                    const err = await res.json();
                    this.showToast(err.error || "Failed to upload file", "error");
                }
            } catch (e) {
                console.error("Error uploading file:", e);
                this.showToast("Connection error", "error");
            } finally {
                this.loading = false;
                event.target.value = '';
            }
        },

        sortReviewItems(key) {
            if (this.openingCountSortKey === key) {
                this.openingCountSortAsc = !this.openingCountSortAsc;
            } else {
                this.openingCountSortKey = key;
                this.openingCountSortAsc = true;
            }
        },

        async commitInventoryCount() {
            if (!this.activeOpcoId) return;
            if (!this.openingCountReviewItems || this.openingCountReviewItems.length === 0) {
                this.showToast(this.isArabic ? "لا توجد كميات تم رفعها لاعتمادها." : "No uploaded quantities to commit.", "warning");
                return;
            }
            const { isConfirmed } = await Swal.fire({
                title: this.isArabic ? 'تأكيد اعتماد الجرد' : 'Confirm Save',
                text: this.isArabic ? "تنبيه: هل أنت متأكد من اعتماد وحفظ الجرد؟ سيتم تعديل أرصدة الكميات الدفترية لتطابق الجرد الفعلي فوراً." : "Warning: Are you sure you want to commit the count? System stock balances will be adjusted to match physical counts immediately.",
                icon: 'warning',
                showCancelButton: true,
                confirmButtonColor: '#10b981',
                cancelButtonColor: '#6c757d',
                confirmButtonText: this.isArabic ? 'نعم، اعتماد وحفظ' : 'Yes, commit and save',
                cancelButtonText: this.isArabic ? 'تراجع' : 'Cancel'
            });
            if (!isConfirmed) return;
            this.loading = true;
            try {
                const res = await fetch('/api/wms/opening-inventory/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({
                        opco: this.activeOpcoId,
                        action: 'commit',
                        items: this.openingCountReviewItems
                    })
                });
                if (res.ok) {
                    const data = await res.json();
                    this.isInventoryCountActive = false;
                    this.openingCountReviewItems = [];
                    this.openingCountErrors = [];
                    this.openingCountSortKey = '';
                    this.openingCountSortAsc = true;
                    this.showToast(
                        this.isArabic ? "تم اعتماد وحفظ الجرد الافتتاحي وتعديل المخازن بنجاح." : "Opening inventory count committed and stock adjusted successfully.",
                        "success"
                    );
                    await this.refreshAllData();
                } else {
                    const err = await res.json();
                    this.showToast(err.error || "Failed to commit count", "error");
                }
            } catch (e) {
                console.error("Error committing inventory count:", e);
                this.showToast("Connection error", "error");
            } finally {
                this.loading = false;
            }
        },

        printReviewTable() {
            if (!this.openingCountReviewItems || this.openingCountReviewItems.length === 0) return;
            
            const printWindow = window.open('', '_blank');
            const opcoName = this.activeOpcoName || (this.opcos.find(o => o.id === this.activeOpcoId) || {}).name || '';
            const reportDate = new Date().toLocaleString(this.isArabic ? 'ar-EG' : 'en-US');
            
            let tableRows = '';
            
            // Add Summary Row at the top of table rows in print layout
            const totals = this.openingCountTotals;
            const totDiffClass = totals.difference > 0 ? 'text-emerald-600' : (totals.difference < 0 ? 'text-rose-600' : 'text-slate-400');
            const totDiffSign = totals.difference > 0 ? '+' : '';
            const totDiffValSign = totals.differenceValue > 0 ? '+' : '';
            
            tableRows += `
                <tr style="background: #f1f5f9; font-weight: bold; border-bottom: 2px solid #cbd5e1;">
                    <td style="text-align: center;">-</td>
                    <td colspan="3" style="text-align: center;"><strong>${this.isArabic ? 'الإجمالي العام (الملخص)' : 'Grand Totals (Summary)'}</strong></td>
                    <td style="text-align: center; font-family: monospace;">${totals.systemQty}</td>
                    <td style="text-align: center; font-family: monospace;">${totals.countedQty}</td>
                    <td style="text-align: center; font-family: monospace;" class="${totDiffClass}">${totDiffSign}${totals.difference}</td>
                    <td style="text-align: center; font-family: monospace;">-</td>
                    <td style="text-align: center; font-family: monospace;">${Number(totals.systemValue).toFixed(2)}</td>
                    <td style="text-align: center; font-family: monospace;">${Number(totals.countedValue).toFixed(2)}</td>
                    <td style="text-align: center; font-family: monospace;" class="${totDiffClass}">${totDiffValSign}${Number(totals.differenceValue).toFixed(2)}</td>
                    <td style="text-align: center; font-size: 10px; color: #64748b;">${this.isArabic ? 'ملخص' : 'SUMMARY'}</td>
                </tr>
            `;

            this.filteredReviewItems.forEach((item, idx) => {
                const diffClass = item.difference > 0 ? 'text-emerald-600' : (item.difference < 0 ? 'text-rose-600' : 'text-slate-400');
                const diffSign = item.difference > 0 ? '+' : '';
                const diffValSign = item.difference_value > 0 ? '+' : '';
                const statusLabel = item.difference === 0 
                    ? (this.isArabic ? 'متطابق' : 'Matched') 
                    : (item.difference > 0 ? (this.isArabic ? 'فائض (+)' : 'Surplus (+)') : (this.isArabic ? 'عجز (-)' : 'Deficit (-)'));
                
                tableRows += `
                    <tr>
                        <td style="text-align: center;">${idx + 1}</td>
                        <td style="font-family: monospace;">${item.sku}</td>
                        <td>
                            <strong>${item.material_name}</strong>
                            ${item.has_recipe ? `<span style="font-size: 9px; color: #6366f1; background: #eef2ff; padding: 2px 5px; border-radius: 4px; margin-left: 5px;">${this.isArabic ? 'منتج نهائي' : 'Finished Good'}</span>` : ''}
                        </td>
                        <td>${item.bin_code}</td>
                        <td style="text-align: center; font-family: monospace;">${item.system_qty}</td>
                        <td style="text-align: center; font-family: monospace; font-weight: bold;">${item.counted_qty}</td>
                        <td style="text-align: center; font-family: monospace; font-weight: bold;" class="${diffClass}">${diffSign}${item.difference}</td>
                        <td style="text-align: center; font-family: monospace;">${Number(item.standard_price).toFixed(2)}</td>
                        <td style="text-align: center; font-family: monospace; font-weight: bold;">${Number(item.system_value).toFixed(2)}</td>
                        <td style="text-align: center; font-family: monospace; font-weight: bold;">${Number(item.counted_value).toFixed(2)}</td>
                        <td style="text-align: center; font-family: monospace; font-weight: bold;" class="${diffClass}">${diffValSign}${Number(item.difference_value).toFixed(2)}</td>
                        <td style="text-align: center;">${statusLabel}</td>
                    </tr>
                `;
            });
            
            const isRtl = this.isArabic ? 'dir="rtl"' : '';
            const htmlContent = `
                <!DOCTYPE html>
                <html lang="${this.isArabic ? 'ar' : 'en'}" ${isRtl}>
                <head>
                    <meta charset="UTF-8">
                    <title>${this.isArabic ? 'تقرير فروقات الجرد' : 'Inventory Discrepancy Report'}</title>
                    <style>
                        body { font-family: 'Arial', sans-serif; color: #333; line-height: 1.6; padding: 20px; }
                        .header-table { width: 100%; border-bottom: 2px solid #10b981; padding-bottom: 10px; margin-bottom: 20px; }
                        .report-title { color: #10b981; font-size: 22px; font-weight: bold; }
                        .items-table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                        .items-table th { background: #f8fafc; border-bottom: 2px solid #cbd5e1; padding: 10px; text-align: ${this.isArabic ? 'right' : 'left'}; font-size: 11px; }
                        .items-table td { border-bottom: 1px solid #e2e8f0; padding: 10px; font-size: 12px; }
                        .text-emerald-600 { color: #10b981; }
                        .text-rose-600 { color: #f43f5e; }
                        .text-slate-400 { color: #94a3b8; }
                        @media print {
                            body { -webkit-print-color-adjust: exact; }
                        }
                    </style>
                </head>
                <body>
                    <table class="header-table">
                        <tr>
                            <td>
                                <h1 style="color: #10b981; margin: 0; font-size: 20px;">${opcoName}</h1>
                                <div style="font-size: 10px; color: #666; margin-top: 5px;">نظام جرد الرصيد الافتتاحي</div>
                            </td>
                            <td style="text-align: ${this.isArabic ? 'left' : 'right'}; vertical-align: top;">
                                <div class="report-title">${this.isArabic ? 'تقرير فروقات جرد الرصيد الافتتاحي' : 'Opening Stock Discrepancy Report'}</div>
                                <div style="font-size: 10px; color: #666; margin-top: 5px;">${this.isArabic ? 'تاريخ التقرير' : 'Report Date'}: ${reportDate}</div>
                            </td>
                        </tr>
                    </table>
                    
                    <table class="items-table">
                        <thead>
                            <tr>
                                <th style="width: 40px; text-align: center;">#</th>
                                <th>${this.isArabic ? 'رمز الصنف (SKU)' : 'SKU'}</th>
                                <th>${this.isArabic ? 'اسم الصنف' : 'Material Name'}</th>
                                <th>${this.isArabic ? 'رمز الرف / الموقع' : 'Bin Code'}</th>
                                <th style="text-align: center;">${this.isArabic ? 'الكمية الدفترية' : 'System Qty'}</th>
                                <th style="text-align: center;">${this.isArabic ? 'الكمية الفعلية' : 'Counted Qty'}</th>
                                <th style="text-align: center;">${this.isArabic ? 'الفارق' : 'Difference'}</th>
                                <th style="text-align: center;">${this.isArabic ? 'سعر التكلفة' : 'Unit Cost'}</th>
                                <th style="text-align: center;">${this.isArabic ? 'القيمة الدفترية' : 'System Value'}</th>
                                <th style="text-align: center;">${this.isArabic ? 'قيمة الجرد' : 'Counted Value'}</th>
                                <th style="text-align: center;">${this.isArabic ? 'قيمة الفارق' : 'Diff Value'}</th>
                                <th style="text-align: center;">${this.isArabic ? 'الحالة' : 'Status'}</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${tableRows}
                        </tbody>
                    </table>
                    
                    <div style="margin-top: 80px; width: 100%;">
                        <table style="width: 100%; font-size: 11px;">
                            <tr>
                                <td style="text-align: center; width: 33%;">
                                    <strong>${this.isArabic ? 'أمين المستودع' : 'Storekeeper'}</strong>
                                    <div style="margin-top: 40px; border-bottom: 1px dashed #ccc; width: 120px; margin: 30px auto 0;"></div>
                                </td>
                                <td style="text-align: center; width: 33%;">
                                    <strong>${this.isArabic ? 'المراجع الجردي' : 'Auditor'}</strong>
                                    <div style="margin-top: 40px; border-bottom: 1px dashed #ccc; width: 120px; margin: 30px auto 0;"></div>
                                </td>
                                <td style="text-align: center; width: 33%;">
                                    <strong>${this.isArabic ? 'اعتماد الإدارة' : 'Manager Approval'}</strong>
                                    <div style="margin-top: 40px; border-bottom: 1px dashed #ccc; width: 120px; margin: 30px auto 0;"></div>
                                </td>
                            </tr>
                        </table>
                    </div>
                    
                    <script>
                        window.onload = function() {
                            setTimeout(function() {
                                window.print();
                                window.close();
                            }, 500);
                        };
                    </script>
                </body>
                </html>
            `;
            
            printWindow.document.open();
            printWindow.document.write(htmlContent);
            printWindow.document.close();
        },

        // =========================================================================
        // 💰 ACCOUNTING & FINANCE MODULE METHODS (ERPNext Architectural Engine)
        // =========================================================================
        formatNumber(val) {
            if (val === undefined || val === null || isNaN(val)) return '0.00';
            return Number(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        },

        async fetchAccountingData() {
            try {
                await Promise.all([
                    this.fetchAccounts(),
                    this.fetchJournalEntries(),
                    this.fetchGLEntries(),
                    this.fetchPurchaseInvoices(),
                    this.fetchPaymentEntries(),
                    this.fetchSalesInvoices(),
                    this.fetchCostCenters()
                ]);
            } catch (err) {
                console.error("fetchAccountingData error:", err);
            }
        },

        async fetchAccounts() {
            try {
                const opcoParam = this.activeOpcoId ? `?opco=${this.activeOpcoId}` : '';
                const res = await fetch(`/api/accounting/accounts/${opcoParam}`);
                if (res.ok) {
                    const data = await res.json();
                    this.accounts = Array.isArray(data) ? data : (data.results || []);
                }
                const treeRes = await fetch(`/api/accounting/accounts/tree/${opcoParam}`);
                if (treeRes.ok) {
                    const treeData = await treeRes.json();
                    this.accountsTree = Array.isArray(treeData) ? treeData : [];
                }
            } catch (e) {
                console.error("fetchAccounts error:", e);
            }
        },

        async seedDefaultCOA() {
            if (this.isSeedingCOA) return;
            this.isSeedingCOA = true;
            this.showToast(this.isArabic ? "جاري توليد وتأسيس شجرة الحسابات المعيارية..." : "Generating Standard Chart of Accounts...", 'info');
            const csrftoken = this.getCookie('csrftoken');
            try {
                this.loading = true;
                const activeId = this.activeOpcoId || (this.allOpcos && this.allOpcos[0] ? this.allOpcos[0].id : null);
                const res = await fetch('/api/accounting/accounts/seed-coa/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': csrftoken
                    },
                    body: JSON.stringify({ 
                        opco: activeId,
                        opco_id: activeId 
                    })
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                    this.showToast(data.message || (this.isArabic ? "تم تأسيس وتوليد شجرة الحسابات المعيارية بنجاح!" : "COA generated successfully!"), 'success');
                    await this.fetchAccounts();
                } else {
                    this.showToast(data.error || (this.isArabic ? "فشل توليد شجرة الحسابات" : "COA generation failed"), 'error');
                }
            } catch (e) {
                this.showToast(this.isArabic ? "خطأ في الاتصال" : "Network error", 'error');
            } finally {
                this.loading = false;
                this.isSeedingCOA = false;
            }
        },

        toggleAccountNode(nodeId) {
            const current = this.expandedAccountNodes[nodeId];
            this.expandedAccountNodes = {
                ...this.expandedAccountNodes,
                [nodeId]: current !== undefined ? !current : false
            };
        },

        expandAllAccounts() {
            const newMap = {};
            (this.accounts || []).forEach(a => {
                if (a.is_group) newMap[a.id] = true;
            });
            this.expandedAccountNodes = newMap;
        },

        collapseAllAccounts() {
            const newMap = {};
            (this.accounts || []).forEach(a => {
                if (a.is_group) newMap[a.id] = false;
            });
            this.expandedAccountNodes = newMap;
        },

        toggleReportNode(nodeId) {
            const current = this.expandedReportNodes[nodeId];
            this.expandedReportNodes = {
                ...this.expandedReportNodes,
                [nodeId]: current !== undefined ? !current : false
            };
        },

        expandAllReportNodes() {
            const newMap = {};
            (this.currentReportRows || []).forEach(a => {
                if (a.is_group || a.has_children) newMap[a.account_id] = true;
            });
            this.expandedReportNodes = newMap;
        },

        collapseAllReportNodes() {
            const newMap = {};
            (this.currentReportRows || []).forEach(a => {
                if (a.is_group || a.has_children) newMap[a.account_id] = false;
            });
            this.expandedReportNodes = newMap;
        },


        // 🔗 ERP Smart Interconnectedness & Reverse Linking (الربط الذكي والربط العكسي بين الحركات)
        openAccountLedger(acc) {
            this.view = 'accounting_module';
            this.accountingTab = 'general_ledger';
            this.glFilters.account_id = acc ? (acc.id || acc.account_id) : '';
            if (this.reportFilters && this.reportFilters.from_date) {
                this.glFilters.from_date = this.reportFilters.from_date;
            }
            if (this.reportFilters && this.reportFilters.to_date) {
                this.glFilters.to_date = this.reportFilters.to_date;
            }
            this.fetchGLEntries();
            if (acc) {
                this.showToast(this.isArabic ? `عرض كشف الأستاذ العام: ${acc.account_name}` : `General Ledger: ${acc.account_name}`, 'info');
            }
        },

        openGLSourceDocument(gl) {
            if (!gl || !gl.voucher_no) return;
            const vNo = (gl.voucher_no || '').trim();
            const vType = (gl.voucher_type || '').toUpperCase();

            // 1. سند قيد يومية (Journal Entry)
            if (vType === 'JOURNAL_ENTRY' || vNo.startsWith('JV')) {
                this.view = 'accounting_module';
                this.accountingTab = 'journal_entries';
                this.jvSearch = vNo;
                this.showToast(this.isArabic ? `الانتقال إلى قيد اليومية: ${vNo}` : `Navigating to Journal Entry: ${vNo}`, 'info');
            }
            // 2. فاتورة مبيعات (Sales Invoice)
            else if (vType === 'SALES_INVOICE' || vNo.startsWith('INV')) {
                this.view = 'sales_module';
                this.salesTab = 'invoices';
                this.showToast(this.isArabic ? `الانتقال إلى فاتورة المبيعات: ${vNo}` : `Navigating to Sales Invoice: ${vNo}`, 'info');
            }
            // 3. فاتورة مشتريات (Purchase Invoice / Bill)
            else if (vType === 'PURCHASE_INVOICE' || vNo.startsWith('PINV') || vNo.startsWith('BILL')) {
                this.view = 'accounting_module';
                this.accountingTab = 'purchase_invoices';
                this.piSearch = vNo;
                this.showToast(this.isArabic ? `الانتقال إلى فاتورة المشتريات: ${vNo}` : `Navigating to Purchase Bill: ${vNo}`, 'info');
            }
            // 4. سند قبض / صرف (Payment Entry)
            else if (vType === 'PAYMENT_ENTRY' || vNo.startsWith('PAY')) {
                this.view = 'accounting_module';
                this.accountingTab = 'payment_entries';
                this.paySearch = vNo;
                this.showToast(this.isArabic ? `الانتقال إلى سند القبض/الصرف: ${vNo}` : `Navigating to Payment Entry: ${vNo}`, 'info');
            }
            // 5. حركة مخزنية
            else if (vType === 'STOCK_ENTRY' || vNo.startsWith('MAT-') || vNo.startsWith('STK-')) {
                this.view = 'inventory_module';
                this.inventoryTab = 'levels';
                this.showToast(this.isArabic ? `الانتقال إلى حركة المخزون: ${vNo}` : `Navigating to Stock Move: ${vNo}`, 'info');
            }
            else {
                this.showToast(this.isArabic ? `مستند: ${vNo}` : `Document: ${vNo}`, 'info');
            }
        },

        filterGLByParty(partyName) {
            if (!partyName) return;
            this.view = 'accounting_module';
            this.accountingTab = 'general_ledger';
            this.glFilters.voucher_no = partyName;
            this.fetchGLEntries();
            this.showToast(this.isArabic ? `تصفية الأستاذ بالطرف: ${partyName}` : `Filtered GL by party: ${partyName}`, 'info');
        },

        openInvoiceGL(inv) {
            if (!inv) return;
            this.view = 'accounting_module';
            this.accountingTab = 'general_ledger';
            this.glFilters.account_id = '';
            this.glFilters.voucher_no = inv.invoice_number;
            this.fetchGLEntries();
            this.showToast(this.isArabic ? `عرض قيود الأستاذ للفاتورة: ${inv.invoice_number}` : `GL entries for invoice: ${inv.invoice_number}`, 'info');
        },

        openInvoiceSalesOrder(soIdOrNo) {
            this.view = 'sales_module';
            this.salesTab = 'orders';
            const found = (this.salesOrders || []).find(o => o.id === soIdOrNo || o.order_number === soIdOrNo);
            if (found) {
                this.selectedSalesOrder = found;
                this.showSODetailModal = true;
            }
            this.showToast(this.isArabic ? `الانتقال إلى أمر البيع #${soIdOrNo}` : `Viewing Sales Order #${soIdOrNo}`, 'info');
        },

        openCustomerLedger(c) {
            if (!c) return;
            this.view = 'accounting_module';
            this.accountingTab = 'general_ledger';
            this.glFilters.account_id = '';
            this.glFilters.voucher_no = c.name;
            this.fetchGLEntries();
            this.showToast(this.isArabic ? `كشف حساب العميل: ${c.name}` : `GL Statement for customer: ${c.name}`, 'info');
        },

        openPurchaseInvoiceGL(inv) {
            if (!inv) return;
            this.view = 'accounting_module';
            this.accountingTab = 'general_ledger';
            this.glFilters.account_id = '';
            this.glFilters.voucher_no = inv.invoice_number;
            this.fetchGLEntries();
            this.showToast(this.isArabic ? `عرض قيود الأستاذ لفاتورة الشراء: ${inv.invoice_number}` : `GL entries for bill: ${inv.invoice_number}`, 'info');
        },

        openJournalEntryGL(jv) {
            if (!jv) return;
            this.view = 'accounting_module';
            this.accountingTab = 'general_ledger';
            this.glFilters.account_id = '';
            this.glFilters.voucher_no = jv.entry_number;
            this.fetchGLEntries();
            this.showToast(this.isArabic ? `عرض حركة القيد ${jv.entry_number} في الأستاذ العام` : `GL entries for ${jv.entry_number}`, 'info');
        },

        openNewAccountModal(parentAcc = null) {
            this.isEditing = false;
            this.modalType = 'account';
            this.forms.account = {
                id: null,
                account_number: '',
                account_name: '',
                root_type: parentAcc ? parentAcc.root_type : 'ASSET',
                account_type: parentAcc ? parentAcc.account_type : 'OTHER',
                parent: parentAcc ? parentAcc.id : null,
                is_group: false,
                currency: (parentAcc && parentAcc.currency) ? parentAcc.currency : this.getCurrency(),
                extra_data: {}
            };
            this.showModal = true;
        },

        addChildAccount(acc) {
            this.openNewAccountModal(acc);
        },

        editAccount(acc) {
            this.isEditing = true;
            this.modalType = 'account';
            this.forms.account = JSON.parse(JSON.stringify(acc));
            this.showModal = true;
        },

        async fetchCostCenters() {
            try {
                const opcoParam = this.activeOpcoId ? `?opco=${this.activeOpcoId}` : '';
                const res = await fetch(`/api/accounting/cost-centers/${opcoParam}`);
                if (res.ok) {
                    this.costCenters = await res.json();
                }
            } catch (e) {
                console.error("fetchCostCenters error:", e);
            }
        },

        async fetchJournalEntries() {
            try {
                const opcoParam = this.activeOpcoId ? `?opco=${this.activeOpcoId}` : '';
                const res = await fetch(`/api/accounting/journal-entries/${opcoParam}`);
                if (res.ok) {
                    this.journalEntries = await res.json();
                }
            } catch (e) {
                console.error("fetchJournalEntries error:", e);
            }
        },

        addJournalEntryLine() {
            if (!this.forms.journal_entry.lines) this.forms.journal_entry.lines = [];
            this.forms.journal_entry.lines.push({
                account: '',
                party_type: 'NONE',
                party_id: null,
                party_name: '',
                debit: 0,
                credit: 0,
                remark: ''
            });
        },

        removeJournalEntryLine(idx) {
            if (this.forms.journal_entry.lines && this.forms.journal_entry.lines.length > 2) {
                this.forms.journal_entry.lines.splice(idx, 1);
            } else {
                this.showToast(this.isArabic ? "سند القيد المحاسبي المزدوج يتطلب سطرين على الأقل" : "Journal entry requires at least 2 lines", 'warning');
            }
        },

        calculateJVTotals() {
            if (!this.forms.journal_entry || !this.forms.journal_entry.lines) {
                return { debit: 0, credit: 0, diff: 0, isBalanced: true };
            }
            const debit = this.forms.journal_entry.lines.reduce((s, l) => s + (parseFloat(l.debit) || 0), 0);
            const credit = this.forms.journal_entry.lines.reduce((s, l) => s + (parseFloat(l.credit) || 0), 0);
            const diff = Math.round(Math.abs(debit - credit) * 100) / 100;
            const isBalanced = diff < 0.01;
            this.forms.journal_entry.total_debit = Math.round(debit * 100) / 100;
            this.forms.journal_entry.total_credit = Math.round(credit * 100) / 100;
            return { debit, credit, diff, isBalanced };
        },

        editJournalEntry(jv) {
            this.isEditing = true;
            this.modalType = 'journal_entry';
            this.forms.journal_entry = JSON.parse(JSON.stringify(jv));
            this.showModal = true;
        },

        async submitJournalEntry(id) {
            const csrftoken = this.getCookie('csrftoken');
            try {
                this.loading = true;
                const res = await fetch(`/api/accounting/journal-entries/${id}/submit/`, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': csrftoken }
                });
                const data = await res.json();
                if (res.ok) {
                    this.showToast(data.message || (this.isArabic ? "تم ترحيل سند القيد بنجاح" : "Journal entry posted"), 'success');
                    await this.fetchJournalEntries();
                    await this.fetchGLEntries();
                    await this.fetchAccounts();
                } else {
                    this.showToast(data.error || (this.isArabic ? "فشل ترحيل سند القيد" : "Post failed"), 'error');
                }
            } catch (e) {
                this.showToast(this.isArabic ? "خطأ في الشبكة" : "Network error", 'error');
            } finally {
                this.loading = false;
            }
        },

        async cancelJournalEntry(id) {
            const csrftoken = this.getCookie('csrftoken');
            try {
                this.loading = true;
                const res = await fetch(`/api/accounting/journal-entries/${id}/cancel/`, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': csrftoken }
                });
                const data = await res.json();
                if (res.ok) {
                    this.showToast(data.message || (this.isArabic ? "تم إلغاء سند القيد" : "Journal entry cancelled"), 'success');
                    await this.fetchJournalEntries();
                    await this.fetchGLEntries();
                    await this.fetchAccounts();
                } else {
                    this.showToast(data.error || (this.isArabic ? "فشل إلغاء سند القيد" : "Cancel failed"), 'error');
                }
            } catch (e) {
                this.showToast(this.isArabic ? "خطأ في الشبكة" : "Network error", 'error');
            } finally {
                this.loading = false;
            }
        },

        async fetchGLEntries() {
            try {
                const params = new URLSearchParams();
                if (this.activeOpcoId) params.append('opco', this.activeOpcoId);
                if (this.glFilters.account_id) params.append('account', this.glFilters.account_id);
                if (this.glFilters.from_date) params.append('from_date', this.glFilters.from_date);
                if (this.glFilters.to_date) params.append('to_date', this.glFilters.to_date);
                if (this.glFilters.voucher_no) params.append('voucher_no', this.glFilters.voucher_no);
                
                const res = await fetch(`/api/accounting/gl-entries/?${params.toString()}`);
                if (res.ok) {
                    this.glEntries = await res.json();
                }
            } catch (e) {
                console.error("fetchGLEntries error:", e);
            }
        },

        async fetchPurchaseInvoices() {
            try {
                const opcoParam = this.activeOpcoId ? `?opco=${this.activeOpcoId}` : '';
                const res = await fetch(`/api/accounting/purchase-invoices/${opcoParam}`);
                if (res.ok) {
                    this.purchaseInvoices = await res.json();
                }
            } catch (e) {
                console.error("fetchPurchaseInvoices error:", e);
            }
        },

        async fetchPaymentEntries() {
            try {
                const opcoParam = this.activeOpcoId ? `?opco=${this.activeOpcoId}` : '';
                const res = await fetch(`/api/accounting/payment-entries/${opcoParam}`);
                if (res.ok) {
                    this.paymentEntries = await res.json();
                }
            } catch (e) {
                console.error("fetchPaymentEntries error:", e);
            }
        },

        openNewPaymentModal(type = 'RECEIVE') {
            this.isEditing = false;
            this.modalType = 'payment_entry';
            this.forms.payment_entry = {
                id: null,
                payment_type: type,
                party_type: type === 'RECEIVE' ? 'CUSTOMER' : (type === 'PAY' ? 'VENDOR' : 'NONE'),
                party_id: null,
                party_name: '',
                sales_invoice: null,
                purchase_invoice: null,
                paid_from_account: null,
                paid_to_account: null,
                paid_amount: 0,
                posting_date: new Date().toISOString().substring(0, 10),
                payment_method: 'CASH',
                reference_no: '',
                notes: '',
                extra_data: {}
            };
            this.showModal = true;
        },

        openPaymentModal(inv) {
            this.openPaymentForInvoice('sales', inv);
        },

        async openPaymentForInvoice(type, inv) {
            this.isEditing = false;
            this.modalType = 'payment_entry';

            if (!this.accounts || this.accounts.length === 0) {
                try { await this.fetchAccounts(); } catch (e) {}
            }

            const leafAccounts = (this.accounts || []).filter(a => !a.is_group);
            const findAcc = (types, codes, keywords) => {
                if (types && types.length) {
                    const byType = leafAccounts.find(a => types.includes(String(a.account_type || '').toUpperCase()));
                    if (byType) return byType.id;
                }
                const byCode = leafAccounts.find(a => codes.some(c => String(a.account_number || '').startsWith(c)));
                if (byCode) return byCode.id;
                const byName = leafAccounts.find(a => {
                    const n = String(a.account_name || '').toLowerCase();
                    return keywords.some(k => n.includes(k));
                });
                return byName ? byName.id : '';
            };

            const cashAccId = findAcc(['CASH', 'BANK'], ['1111', '1110', '1112', '1010'], ['cash', 'خزينة', 'صندوق', 'نقدية', 'bank', 'بنك']);
            const arAccId = findAcc(['RECEIVABLE'], ['1131', '1130', '1200'], ['receivable', 'العملاء', 'ذمم مدينة']);
            const apAccId = findAcc(['PAYABLE'], ['2111', '2110', '2000'], ['payable', 'الموردين', 'ذمم دائنة']);

            if (type === 'purchase') {
                const total = parseFloat(inv.grand_total !== undefined ? inv.grand_total : inv.total_amount) || 0;
                const paid = parseFloat(inv.paid_amount) || 0;
                const remaining = inv.balance_due !== undefined ? parseFloat(inv.balance_due) : Math.max(0, total - paid);
                this.forms.payment_entry = {
                    id: null,
                    payment_type: 'PAY',
                    party_type: 'VENDOR',
                    party_id: inv.vendor,
                    party_name: inv.vendor_name || '',
                    sales_invoice: null,
                    purchase_invoice: inv.id,
                    paid_from_account: cashAccId,
                    paid_to_account: inv.credit_to_account || apAccId,
                    paid_amount: Number((remaining > 0 ? remaining : total).toFixed(2)),
                    posting_date: new Date().toISOString().substring(0, 10),
                    payment_method: 'BANK',
                    reference_no: inv.invoice_number,
                    notes: this.isArabic ? `سداد فاتورة مشتريات ${inv.invoice_number}` : `Payment for purchase bill ${inv.invoice_number}`,
                    auto_submit: true,
                    extra_data: {}
                };
            } else if (type === 'sales') {
                const total = parseFloat(inv.grand_total !== undefined ? inv.grand_total : inv.total_amount) || 0;
                const paid = parseFloat(inv.paid_amount) || 0;
                const remaining = inv.balance_due !== undefined ? parseFloat(inv.balance_due) : Math.max(0, total - paid);
                const custId = inv.customer ? (typeof inv.customer === 'object' ? inv.customer.id : inv.customer) : null;
                const custName = inv.customer_name || (inv.customer && typeof inv.customer === 'object' ? inv.customer.name : '');
                this.forms.payment_entry = {
                    id: null,
                    payment_type: 'RECEIVE',
                    party_type: 'CUSTOMER',
                    party_id: custId,
                    party_name: custName,
                    sales_invoice: inv.id,
                    purchase_invoice: null,
                    paid_from_account: inv.debit_to_account || arAccId,
                    paid_to_account: cashAccId,
                    paid_amount: Number((remaining > 0 ? remaining : total).toFixed(2)),
                    posting_date: new Date().toISOString().substring(0, 10),
                    payment_method: 'CASH',
                    reference_no: inv.invoice_number,
                    notes: this.isArabic ? `تحصيل وسداد فاتورة مبيعات ${inv.invoice_number}` : `Payment received for sales invoice ${inv.invoice_number}`,
                    auto_submit: true,
                    extra_data: {}
                };
            }
            this.showModal = true;
        },

        async submitPaymentEntry(id) {
            const csrftoken = this.getCookie('csrftoken');
            try {
                this.loading = true;
                const res = await fetch(`/api/accounting/payment-entries/${id}/submit/`, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': csrftoken }
                });
                const data = await res.json();
                if (res.ok) {
                    this.showToast(data.message || (this.isArabic ? "تم اعتماد وترحيل سند الدفع" : "Payment entry submitted"), 'success');
                    await this.fetchPaymentEntries();
                    await this.fetchPurchaseInvoices();
                    await this.fetchSalesInvoices();
                    await this.fetchPayments();
                    await this.fetchGLEntries();
                    await this.fetchAccounts();
                } else {
                    this.showToast(data.error || (this.isArabic ? "فشل اعتماد سند الدفع" : "Submit failed"), 'error');
                }
            } catch (e) {
                this.showToast(this.isArabic ? "خطأ في الاتصال" : "Network error", 'error');
            } finally {
                this.loading = false;
            }
        },

        async cancelPaymentEntry(id) {
            const csrftoken = this.getCookie('csrftoken');
            try {
                this.loading = true;
                const res = await fetch(`/api/accounting/payment-entries/${id}/cancel/`, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': csrftoken }
                });
                const data = await res.json();
                if (res.ok) {
                    this.showToast(data.message || (this.isArabic ? "تم إلغاء سند الدفع" : "Payment entry cancelled"), 'success');
                    await this.fetchPaymentEntries();
                    await this.fetchPurchaseInvoices();
                    await this.fetchSalesInvoices();
                    await this.fetchPayments();
                    await this.fetchGLEntries();
                    await this.fetchAccounts();
                } else {
                    this.showToast(data.error || (this.isArabic ? "فشل إلغاء سند الدفع" : "Cancel failed"), 'error');
                }
            } catch (e) {
                this.showToast(this.isArabic ? "خطأ في الاتصال" : "Network error", 'error');
            } finally {
                this.loading = false;
            }
        },

        async postSalesInvoice(id) {
            const csrftoken = this.getCookie('csrftoken');
            try {
                this.loading = true;
                const res = await fetch(`/api/sales-invoices/${id}/post-gl/`, {
                    method: 'POST',
                    headers: { 
                        'X-CSRFToken': csrftoken,
                        'Content-Type': 'application/json'
                    }
                });
                const data = await res.json();
                if (res.ok) {
                    this.showToast(data.message || (this.isArabic ? "تم ترحيل الفاتورة وتوليد قيود اليومية بنجاح" : "Invoice posted successfully"), 'success');
                    await this.fetchSalesInvoices();
                    await this.fetchGLEntries();
                    await this.fetchAccounts();
                } else {
                    this.showToast(data.error || (this.isArabic ? "فشل ترحيل الفاتورة" : "Post failed"), 'error');
                }
            } catch (e) {
                this.showToast(this.isArabic ? "خطأ في الاتصال" : "Network error", 'error');
            } finally {
                this.loading = false;
            }
        },

        async postPurchaseInvoice(id) {
            const csrftoken = this.getCookie('csrftoken');
            try {
                this.loading = true;
                const res = await fetch(`/api/accounting/purchase-invoices/${id}/post-gl/`, {
                    method: 'POST',
                    headers: { 
                        'X-CSRFToken': csrftoken,
                        'Content-Type': 'application/json'
                    }
                });
                const data = await res.json();
                if (res.ok) {
                    this.showToast(data.message || (this.isArabic ? "تم ترحيل فاتورة المشتريات بنجاح" : "Bill posted successfully"), 'success');
                    await this.fetchPurchaseInvoices();
                    await this.fetchGLEntries();
                    await this.fetchAccounts();
                } else {
                    this.showToast(data.error || (this.isArabic ? "فشل ترحيل فاتورة المشتريات" : "Post failed"), 'error');
                }
            } catch (e) {
                this.showToast(this.isArabic ? "خطأ في الاتصال" : "Network error", 'error');
            } finally {
                this.loading = false;
            }
        },

        async loadReportData() {
            if (this.activeReportTab === 'trial_balance') {
                await this.fetchTrialBalance();
            } else if (this.activeReportTab === 'profit_and_loss') {
                await this.fetchProfitAndLoss();
            } else if (this.activeReportTab === 'balance_sheet') {
                await this.fetchBalanceSheet();
            }
        },

        async fetchTrialBalance() {
            try {
                this.loading = true;
                const params = new URLSearchParams();
                if (this.activeOpcoId) params.append('opco', this.activeOpcoId);
                if (this.reportFilters.from_date) params.append('from_date', this.reportFilters.from_date);
                if (this.reportFilters.to_date) params.append('to_date', this.reportFilters.to_date);

                const res = await fetch(`/api/accounting/reports/trial-balance/?${params.toString()}`);
                if (res.ok) {
                    this.accountingReports.trialBalance = await res.json();
                }
            } catch (e) {
                console.error("fetchTrialBalance error:", e);
            } finally {
                this.loading = false;
            }
        },

        async fetchProfitAndLoss() {
            try {
                this.loading = true;
                const params = new URLSearchParams();
                if (this.activeOpcoId) params.append('opco', this.activeOpcoId);
                if (this.reportFilters.from_date) params.append('from_date', this.reportFilters.from_date);
                if (this.reportFilters.to_date) params.append('to_date', this.reportFilters.to_date);

                const res = await fetch(`/api/accounting/reports/profit-and-loss/?${params.toString()}`);
                if (res.ok) {
                    this.accountingReports.profitAndLoss = await res.json();
                }
            } catch (e) {
                console.error("fetchProfitAndLoss error:", e);
            } finally {
                this.loading = false;
            }
        },

        async fetchBalanceSheet() {
            try {
                this.loading = true;
                const params = new URLSearchParams();
                if (this.activeOpcoId) params.append('opco', this.activeOpcoId);
                if (this.reportFilters.to_date) params.append('as_of_date', this.reportFilters.to_date);

                const res = await fetch(`/api/accounting/reports/balance-sheet/?${params.toString()}`);
                if (res.ok) {
                    this.accountingReports.balanceSheet = await res.json();
                }
            } catch (e) {
                console.error("fetchBalanceSheet error:", e);
            } finally {
                this.loading = false;
            }
        },

        printCurrentReport() {
            window.print();
        },

        // =====================================================================
        // 🏗️ RCMS Contracting & Construction Methods
        // =====================================================================
        async fetchContractingData() {
            if (!this.activeOpcoId) return;
            await Promise.all([
                this.fetchProjects(),
                this.fetchJobContracts(),
                this.fetchCostSheets(),
                this.fetchFabricationOrders(),
                this.fetchManufacturingOrders(),
                this.fetchLoadingNotes(),
                this.fetchAbstracts(),
                this.fetchCheckTransactions(),
                this.fetchSiteCustodies(),
                this.fetchPaymentRequests(),
                this.fetchContractingStats()
            ]);
        },

        async fetchProjects() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/contracting/projects/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.projects = await res.json();
                }
            } catch (e) {
                console.error("fetchProjects error:", e);
            }
        },

        async fetchJobContracts() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/contracting/contracts/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.jobContracts = await res.json();
                }
            } catch (e) {
                console.error("fetchJobContracts error:", e);
            }
        },

        async fetchCostSheets() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/contracting/cost-sheets/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.costSheets = await res.json();
                }
            } catch (e) {
                console.error("fetchCostSheets error:", e);
            }
        },

        async fetchAbstracts() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/contracting/abstracts/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.contractAbstracts = await res.json();
                }
            } catch (e) {
                console.error("fetchAbstracts error:", e);
            }
        },

        async fetchCheckTransactions() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/contracting/checks/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.checkTransactions = await res.json();
                }
            } catch (e) {
                console.error("fetchCheckTransactions error:", e);
            }
        },

        async fetchSiteCustodies() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/contracting/custodies/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.siteCustodies = await res.json();
                }
            } catch (e) {
                console.error("fetchSiteCustodies error:", e);
            }
        },

        async fetchPaymentRequests() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/contracting/payment-requests/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.paymentRequests = await res.json();
                }
            } catch (e) {
                console.error("fetchPaymentRequests error:", e);
            }
        },

        async fetchContractingStats() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/contracting/dashboard-stats/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.contractingStats = await res.json();
                }
            } catch (e) {
                console.error("fetchContractingStats error:", e);
            }
        },

        calculateAbstractNet() {
            const form = this.forms.contracting_abstract;
            if (!form) return;
            const currentWork = parseFloat(form.current_work_amount || 0);
            const advDeduction = parseFloat(form.advance_deduction || 0);
            const retDeduction = parseFloat(form.retention_deduction || 0);
            const othDeductions = parseFloat(form.other_deductions || 0);
            const vat = parseFloat(form.vat_amount || 0);

            const net = Math.max(0, currentWork - advDeduction - retDeduction - othDeductions + vat);
            form.net_payable_amount = Math.round(net * 100) / 100;
        },

        async updateCheckStatus(checkId, newStatus) {
            try {
                this.loading = true;
                const res = await fetch(`/api/contracting/checks/${checkId}/`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ status: newStatus, action_date: new Date().toISOString().substring(0, 10) })
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم تحديث حالة الشيك بنجاح" : "Check status updated", 'success');
                    await this.fetchCheckTransactions();
                    await this.fetchContractingStats();
                } else {
                    this.showToast(this.isArabic ? "فشل تحديث حالة الشيك" : "Failed to update check", 'error');
                }
            } catch (e) {
                console.error("updateCheckStatus error:", e);
            } finally {
                this.loading = false;
            }
        },

        async approvePaymentRequest(reqId) {
            try {
                this.loading = true;
                const res = await fetch(`/api/contracting/payment-requests/${reqId}/`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ status: 'APPROVED', approved_by: this.user.name || 'Manager' })
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم اعتماد طلب الصرف بنجاح" : "Payment request approved", 'success');
                    await this.fetchPaymentRequests();
                } else {
                    this.showToast(this.isArabic ? "فشل اعتماد الطلب" : "Approval failed", 'error');
                }
            } catch (e) {
                console.error("approvePaymentRequest error:", e);
            } finally {
                this.loading = false;
            }
        },

        async settleCustody(custodyId) {
            try {
                this.loading = true;
                const res = await fetch(`/api/contracting/custodies/${custodyId}/`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ status: 'SETTLED', settled_date: new Date().toISOString().substring(0, 10) })
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تمت تسوية العهدة بنجاح" : "Custody settled successfully", 'success');
                    await this.fetchSiteCustodies();
                    await this.fetchContractingStats();
                } else {
                    this.showToast(this.isArabic ? "فشل تسوية العهدة" : "Failed to settle custody", 'error');
                }
            } catch (e) {
                console.error("settleCustody error:", e);
            } finally {
                this.loading = false;
            }
        },

        // --- ⚙️ Fabrication & Workshop Production Methods ---
        async fetchFabricationOrders() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/contracting/fabrication-orders/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.fabricationOrders = await res.json();
                }
            } catch (e) {
                console.error("fetchFabricationOrders error:", e);
            }
        },

        async fetchManufacturingOrders() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/contracting/manufacturing-orders/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.manufacturingOrders = await res.json();
                }
            } catch (e) {
                console.error("fetchManufacturingOrders error:", e);
            }
        },

        async updateFabricationStatus(orderId, newStatus) {
            try {
                this.loading = true;
                const res = await fetch(`/api/contracting/fabrication-orders/${orderId}/`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ 
                        status: newStatus,
                        progress_percent: newStatus === 'READY' ? 100 : (newStatus === 'IN_PRODUCTION' ? 50 : (newStatus === 'APPROVED' ? 25 : 0))
                    })
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم تحديث حالة أمر التصنيع بنجاح" : "Fabrication status updated", 'success');
                    await this.fetchFabricationOrders();
                    await this.fetchContractingStats();
                } else {
                    this.showToast(this.isArabic ? "فشل تحديث أمر التصنيع" : "Failed to update fabrication order", 'error');
                }
            } catch (e) {
                console.error("updateFabricationStatus error:", e);
            } finally {
                this.loading = false;
            }
        },

        async completeManufacturingOrder(moId) {
            try {
                this.loading = true;
                const mo = this.manufacturingOrders.find(m => m.id === moId);
                const plannedQty = mo ? mo.planned_qty : 1;
                const res = await fetch(`/api/contracting/manufacturing-orders/${moId}/`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ 
                        status: 'COMPLETED',
                        produced_qty: plannedQty,
                        actual_completion_date: new Date().toISOString().substring(0, 10)
                    })
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم إتمام أمر الإنتاج بنجاح" : "Manufacturing Order completed", 'success');
                    await this.fetchManufacturingOrders();
                    await this.fetchFabricationOrders();
                    await this.fetchContractingStats();
                } else {
                    this.showToast(this.isArabic ? "فشل إتمام أمر الإنتاج" : "Failed to complete MO", 'error');
                }
            } catch (e) {
                console.error("completeManufacturingOrder error:", e);
            } finally {
                this.loading = false;
            }
        },

        // --- 🚚 Site Dispatch & Loading Notes Methods ---
        async fetchLoadingNotes() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/contracting/loading-notes/?opco=${this.activeOpcoId}`);
                if (res.ok) {
                    this.loadingNotes = await res.json();
                }
            } catch (e) {
                console.error("fetchLoadingNotes error:", e);
            }
        },

        async updateLoadingStatus(noteId, newStatus) {
            try {
                this.loading = true;
                const payload = { status: newStatus };
                if (newStatus === 'DELIVERED') {
                    payload.actual_arrival_date = new Date().toISOString().substring(0, 10);
                }
                const res = await fetch(`/api/contracting/loading-notes/${noteId}/`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify(payload)
                });
                if (res.ok) {
                    this.showToast(this.isArabic ? "تم تحديث حالة إذن التحميل بنجاح" : "Loading note status updated", 'success');
                    await this.fetchLoadingNotes();
                    await this.fetchContractingStats();
                } else {
                    this.showToast(this.isArabic ? "فشل تحديث إذن التحميل" : "Failed to update loading note", 'error');
                }
            } catch (e) {
                console.error("updateLoadingStatus error:", e);
            } finally {
                this.loading = false;
            }
        },

        openLoadingNoteForFabrication(fabricationOrder) {
            this.contractingTab = 'loading_notes';
            this.forms.contracting_loading_note = {
                id: null,
                note_number: `LN-${Date.now().toString().slice(-6)}`,
                project: fabricationOrder.project,
                fabrication_order: fabricationOrder.id,
                vehicle_plate: '',
                vehicle_type: 'تريلا نقل ثقيل / جامبو',
                driver_name: '',
                driver_phone: '',
                driver_national_id: '',
                supervisor_name: fabricationOrder.responsible_engineer || '',
                destination_site: fabricationOrder.project_name || '',
                total_packages_count: Math.max(1, parseInt(fabricationOrder.total_qty || 1)),
                dispatch_date: new Date().toISOString().substring(0, 10),
                status: 'LOADED',
                notes: `إذن تحميل صادر عن أمر التصنيع ${fabricationOrder.order_number}`
            };
            this.modalType = 'contracting_loading_note';
            this.showModal = true;
        },

        printLoadingNote(note) {
            const printContent = `
                <div dir="${this.isArabic ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px;">
                    <div style="border-bottom: 2px solid #059669; padding-bottom: 10px; margin-bottom: 20px;">
                        <h2 style="color: #065f46; margin: 0;">إذن تحميل وتسيير شاحنة للموقع - Loading & Gate Pass</h2>
                        <p style="margin: 5px 0; color: #6b7280;">رقم الإذن: <strong>${note.note_number}</strong> | التاريخ: ${note.dispatch_date}</p>
                    </div>
                    <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
                        <tr>
                            <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>المشروع:</strong> ${note.project_name}</td>
                            <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>موقع الإنزال:</strong> ${note.destination_site || 'الموقع الإنشائي'}</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>رقم لوحة الشاحنة:</strong> ${note.vehicle_plate}</td>
                            <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>نوع الشاحنة:</strong> ${note.vehicle_type || 'جامبو / تريلا'}</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>اسم السائق:</strong> ${note.driver_name}</td>
                            <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>جوال السائق:</strong> ${note.driver_phone}</td>
                        </tr>
                        <tr>
                            <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>عدد الطرود المحملة:</strong> ${note.total_packages_count || 1}</td>
                            <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>أمر التصنيع:</strong> ${note.fabrication_order_number || 'عام'}</td>
                        </tr>
                    </table>
                    <div style="margin-top: 40px; display: flex; justify-content: space-between;">
                        <div>توقيع مسؤول التحميل بالورشة: .....................</div>
                        <div>توقيع السائق بالاستلام: .....................</div>
                        <div>توقيع مهندس الموقع: .....................</div>
                    </div>
                </div>
            `;
            const printWindow = window.open('', '_blank');
            printWindow.document.write(printContent);
            printWindow.document.close();
            printWindow.focus();
            setTimeout(() => { printWindow.print(); printWindow.close(); }, 300);
        },

        getFabricationStatusLabel(status) {
            const map = {
                'DRAFT': this.isArabic ? 'مسودة' : 'Draft',
                'REVIEWED': this.isArabic ? 'مراجعة فنية' : 'Reviewed',
                'APPROVED': this.isArabic ? 'معتمد' : 'Approved',
                'CONFIRMED': this.isArabic ? 'مؤكد' : 'Confirmed',
                'IN_PRODUCTION': this.isArabic ? 'قيد التصنيع' : 'In Production',
                'READY': this.isArabic ? 'جاهز للتحميل' : 'Ready',
                'DELIVERED': this.isArabic ? 'تم التوريد للموقع' : 'Delivered',
                'ON_HOLD': this.isArabic ? 'متوقف' : 'On Hold',
                'CANCELLED': this.isArabic ? 'ملغي' : 'Cancelled'
            };
            return map[status] || status;
        },

        getMoStatusLabel(status) {
            const map = {
                'DRAFT': this.isArabic ? 'مسودة' : 'Draft',
                'CONFIRMED': this.isArabic ? 'مؤكد' : 'Confirmed',
                'IN_PROGRESS': this.isArabic ? 'قيد التشغيل' : 'In Progress',
                'COMPLETED': this.isArabic ? 'مكتمل الإنتاج' : 'Completed',
                'CANCELLED': this.isArabic ? 'ملغي' : 'Cancelled'
            };
            return map[status] || status;
        },

        getLoadingStatusLabel(status) {
            const map = {
                'DRAFT': this.isArabic ? 'مسودة' : 'Draft',
                'LOADED': this.isArabic ? 'تم التحميل' : 'Loaded',
                'IN_TRANSIT': this.isArabic ? 'في الطريق' : 'In Transit',
                'DELIVERED': this.isArabic ? 'تم الاستلام بالموقع' : 'Delivered',
                'CANCELLED': this.isArabic ? 'ملغي' : 'Cancelled'
            };
            return map[status] || status;
        }
    }
}).mount('#app');
