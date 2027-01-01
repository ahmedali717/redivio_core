import { utils } from './modules/utils.js?v=20261216e';
import { inventoryModule } from './modules/inventory.js?v=20261216e';
import { orgModule } from './modules/org_builder.js?v=20261216e';
import { itemMasterModule } from './modules/itemMaster.js?v=20261216e';
import { apiMethods } from './core/api.js?v=20261216e';
import { formatterMethods } from './core/formatters.js?v=20261231v15';
import { routerComputed, routerMethods } from './core/router.js?v=20261231v15';
import { ecommerceState, ecommerceMethods } from './modules/ecommerce.js?v=20261231v15';
import { contractingMethods } from './modules/contracting.js?v=20261216e';
import { accountingMethods } from './modules/accounting.js?v=20261216e';
import { posMethods } from './modules/pos.js?v=20261216e';
import { procurementMethods } from './modules/procurement.js?v=20261216e';
import { salesMethods } from './modules/sales.js?v=20261216e';
import { chartComponents } from './modules/charts.js?v=20261231v15';
import { submenuComputed, submenuMethods, RvTabs } from './core/submenu.js?v=20261231v15';
import { overviewMethods, RvOverview } from './core/overview.js?v=20261231v15';

console.log("🚀 REDIVIO Core v1.0.5 Loaded");
console.log("🌍 Current Language Mode (isArabic):", window.is_arabic);

const { createApp } = Vue;

createApp({
    delimiters: ['[[', ']]'],
    components: { ...chartComponents, RvTabs, RvOverview },
    data() {
        return {
            searchQuery: '',
            scannerInstance: null,
            isScanning: false, // لازم يتعرف هنا عشان الـ HTML يشوفه
            barcodeQuery: '',
            // 🚀 ضيف المتغير ده هنا في أول سطر
            activeOperation: null,
            showNotificationsDropdown: false,
            showOpcoDropdown: false,
            showUserMenu: false,
            globalSearchQuery: '',
            showGlobalSearchResults: false,
            insightsPeriod: 'this_month',
            executiveInsightsLoading: false,
            executiveInsights: {
                period: 'this_month',
                has_multi_branches: false,
                summary: { total_sales: 0, total_orders: 0, avg_order_value: 0, collected_total: 0, outstanding_total: 0, collection_rate_pct: 0 },
                by_channel: [],
                monthly_trend: [],
                top_items: [],
                top_customers: [],
                top_branches: []
            },
            brandSidebarCollapsed: (() => {
                try {
                    const saved = localStorage.getItem('redivio_brand_sidebar_collapsed');
                    if (saved !== null) return saved === 'true';
                } catch(e) {}
                return true;
            })(),
            brandSidebarHovered: false,
            mobileMenuOpen: false, // phones: the side menu slides over the page
            brandSidebarHoverTimer: null,

            // 🌓 Theme System (Dark / Light Mode, light by default)
            theme: (() => {
                try {
                    const saved = localStorage.getItem('redivio_theme');
                    if (saved) return saved;
                } catch(e) {}
                return 'light';
            })(),

            // ✨ Live Design Style Switcher ('signature' <-> 'calm')
            designStyle: (() => {
                try {
                    return localStorage.getItem('redivio_design_style') || 'signature';
                } catch(e) {}
                return 'signature';
            })(),

            // 🔍 Slide-Over Quick-Inspect Drawer (Signature Pillar 3)
            quickInspect: { open: false, type: '', record: null },
            showQuickCreateMenu: false,
            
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

            // Phase 3 Competitive Enterprise State (AR Aging, ETA E-Invoice, Bank Reconciliation)
            arAgingData: { as_of: '', summary: { current: 0, days_1_30: 0, days_31_60: 0, days_61_90: 0, days_90_plus: 0, total_due: 0 }, customers: [], invoices: [] },
            showETAConfig: false,
            etaConfig: { environment: 'PREPROD', tax_reg_no: '', activity_code: '4610', branch_id: '0', client_id: '', client_secret: '', has_client_secret: false },
            etaDocuments: [],
            bankRecSelectedId: null,
            bankRecData: { accounts: [], selected_account: null, book_balance: 0, reconciled_balance: 0, unreconciled_balance: 0, unreconciled_count: 0, gl_entries: [] },
            // Phase 3b: Batch/Serial/Expiry + POS Offline Queue
            showBatchReceiveForm: false,
            batchData: { summary: { total_lots: 0, active_count: 0, expiring_soon_count: 0, expired_count: 0 }, batches: [] },
            batchForm: { material_id: '', lot_number: '', serial_number: '', quantity: 1, expiry_date: '', bin_id: '' },
            posOfflineQueueCount: (() => {
                try { return JSON.parse(localStorage.getItem('redivio_pos_offline_queue') || '[]').length; } catch(e) { return 0; }
            })(),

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
            movesLoaded: false, // "Empty Inventory" waits for the first answer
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
            lightboxImages: [],
            lightboxIndex: 0,
            lightboxZoomed: false,
            galleryDragOver: false,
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
            ...ecommerceState(),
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
                balanceSheet: null,
                retailInsights: null
            },
            settlingCodId: null,
            financeHub: null,
            financeHubPeriod: 'all',
            financeSections: (() => {
                const defaults = { quickActions: true, treasury: true, pnl: true, activity: true, retail: true };
                try {
                    const saved = JSON.parse(localStorage.getItem('redivio_finance_sections') || 'null');
                    return saved ? { ...defaults, ...saved } : defaults;
                } catch (e) { return defaults; }
            })(),
            treasuryHideZero: (() => {
                try { return localStorage.getItem('redivio_treasury_hide_zero') === 'true'; } catch (e) { return false; }
            })(),
            financePrivacyMode: (() => {
                try { return localStorage.getItem('redivio_finance_privacy') === 'true'; } catch (e) { return false; }
            })(),
            savingQuickTx: false,
            quickTxModal: {
                show: false,
                tx_type: 'EXPENSE',
                amount: '',
                treasury_account_id: '',
                counter_account_id: '',
                party_name: '',
                description: '',
                date: new Date().toISOString().split('T')[0]
            },
            treasuryModal: {
                show: false,
                name: '',
                treasury_type: 'CASH',
                opening_balance: ''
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
            const procTotal = activePos.reduce((sum, p) => sum + (parseFloat(p.grand_total) || parseFloat(p.total_amount) || 0), 0);
            const procReceived = pos.filter(p => (p.status || '').toUpperCase() === 'RECEIVED').reduce((sum, p) => sum + (parseFloat(p.grand_total) || parseFloat(p.total_amount) || 0), 0);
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
            
            const totalSpend = activePos.reduce((sum, p) => sum + (parseFloat(p.grand_total) || parseFloat(p.total_amount) || 0), 0);
            const vendorSpendMap = {};
            activePos.forEach(p => {
                const vName = p.vendor_name || 'Vendor';
                vendorSpendMap[vName] = (vendorSpendMap[vName] || 0) + (parseFloat(p.grand_total) || parseFloat(p.total_amount) || 0);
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
                if (['DRAFT', 'CANCELLED'].includes(st)) return false;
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
            return this.mobileMenuOpen || !this.brandSidebarCollapsed || this.brandSidebarHovered;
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

        ...submenuComputed,
        ...routerComputed,

        brandOverviewStats() {
            const invoices = this.salesInvoices || [];
            const now = new Date();
            const curYear = now.getFullYear();
            const curMonth = now.getMonth();
            // ERP-142: Only count paid invoices belonging to the current calendar month
            const paidInvoices = invoices.filter(i => {
                if (!['PAID', 'paid'].includes(i.status)) return false;
                const dStr = i.payment_date || i.date || i.created_at;
                if (!dStr) return false;
                const d = new Date(dStr);
                return !isNaN(d.getTime()) && d.getFullYear() === curYear && d.getMonth() === curMonth;
            });
            const collectedThisMonth = paidInvoices.reduce((s, i) => s + parseFloat(i.total_amount || i.grand_total || 0), 0);
            const receivables = invoices
                .filter(i => !['PAID', 'paid', 'CANCELLED', 'cancelled'].includes(i.status))
                .reduce((s, i) => s + parseFloat(i.balance_due !== undefined ? i.balance_due : (i.total_amount || i.grand_total || 0)), 0);

            // ERP-141: Exclude SHIPPED orders from Open sales orders waiting for delivery
            const sos = (this.salesOrders || []).filter(so => !['DRAFT', 'draft', 'SHIPPED', 'shipped', 'DELIVERED', 'delivered', 'CANCELLED', 'cancelled', 'COMPLETED', 'completed'].includes(so.status));
            const openSOsValue = sos.reduce((s, so) => s + parseFloat(so.grand_total || so.total_amount || 0), 0);

            const pos = (this.purchase_orders || []).filter(po => !['DRAFT', 'draft', 'RECEIVED', 'received', 'CANCELLED', 'cancelled', 'CLOSED', 'closed'].includes(po.status));
            const openPOsValue = pos.reduce((s, po) => s + (parseFloat(po.grand_total) || parseFloat(po.total_amount) || 0), 0);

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

            // 2. Open SOs waiting for delivery (ERP-141: exclude SHIPPED)
            const openSOs = (this.salesOrders || []).filter(so => !['SHIPPED', 'shipped', 'DELIVERED', 'delivered', 'CANCELLED', 'cancelled', 'DRAFT', 'draft', 'COMPLETED', 'completed'].includes(so.status)).slice(0, 2);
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

            // Sales Invoices & Purchase Bills (ERP-138)
            for (const inv of (this.salesInvoices || [])) {
                if ((inv.invoice_number || '').toLowerCase().includes(q) || (inv.customer_name || '').toLowerCase().includes(q)) {
                    results.push({
                        type: 'sales_invoice', raw: inv, view: 'accounting_module', tab: 'invoices',
                        title: inv.invoice_number, subtitle: `${inv.customer_name || ''} · ${inv.status || ''}`,
                        icon: 'fas fa-file-invoice-dollar', badge: ar ? 'فاتورة بيع' : 'Invoice'
                    });
                    if (results.length >= 22) break;
                }
            }
            for (const bill of (this.purchaseInvoices || [])) {
                if ((bill.invoice_number || '').toLowerCase().includes(q) || (bill.vendor_name || '').toLowerCase().includes(q)) {
                    results.push({
                        type: 'purchase_invoice', raw: bill, view: 'accounting_module', tab: 'purchase_invoices',
                        title: bill.invoice_number, subtitle: `${bill.vendor_name || ''} · ${bill.status || ''}`,
                        icon: 'fas fa-file-invoice', badge: ar ? 'فاتورة شراء' : 'Bill'
                    });
                    if (results.length >= 24) break;
                }
            }

            // Customers & Vendors (by name or code) (ERP-138)
            for (const c of (this.customers || [])) {
                if ((c.name || '').toLowerCase().includes(q) || (c.code || '').toLowerCase().includes(q)) {
                    results.push({
                        type: 'customer', raw: c,
                        title: c.name, subtitle: `${c.code || ''} · ${c.email || c.phone || 'Customer'}`,
                        icon: 'fas fa-user', badge: ar ? 'عميل' : 'Customer'
                    });
                    if (results.length >= 26) break;
                }
            }
            for (const v of (this.vendors || [])) {
                if ((v.name || '').toLowerCase().includes(q) || (v.code || '').toLowerCase().includes(q)) {
                    results.push({
                        type: 'vendor', raw: v, view: 'vendors_list', tab: null,
                        title: v.name, subtitle: `${v.code || ''} · ${v.email || v.phone || 'Vendor'}`,
                        icon: 'fas fa-building', badge: ar ? 'مورد' : 'Vendor'
                    });
                    if (results.length >= 28) break;
                }
            }
            return results.slice(0, 15);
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
        // The page that is open, as one word: used to start every page at its top
        brandPageKey() {
            return [this.view, this.inventoryTab, this.salesTab, this.accountingTab, this.contractingTab, this.posTab].join('|');
        },
        // Overview line graph: this period against the one before it (GET executive-insights, "sales_line")
        salesLine() {
            const src = this.executiveInsights.sales_line;
            if (!src || !src.current.length) return null;
            const lang = this.isArabic ? 'ar-EG-u-nu-latn' : 'en-GB';
            const show = src.unit === 'month' ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' };
            const line = list => {
                let sum = 0;
                return list.map(p => {
                    sum += p.value;
                    return { name: new Date(p.date + 'T12:00:00').toLocaleDateString(lang, show), value: src.running ? sum : p.value };
                });
            };
            const current = line(src.current), previous = line(src.previous);
            const total = this.executiveInsights.summary?.total_sales || 0;
            // "Before" is counted up to the same day, so a month that has just started is compared fairly
            const before = !previous.length ? null : src.running ? previous[Math.min(current.length, previous.length) - 1].value : (src.current[src.current.length - 2]?.value || 0);
            const names = ({
                today: [['Last 7 days', 'آخر 7 أيام'], ['7 days before', 'الأيام السبعة السابقة'], ['Yesterday', 'أمس']],
                this_month: [['This month', 'هذا الشهر'], ['Last month', 'الشهر الماضي'], ['Same days last month', 'نفس الأيام من الشهر الماضي']],
                last_30d: [['Last 30 days', 'آخر 30 يوم'], ['30 days before', 'الثلاثون يومًا السابقة'], ['30 days before', 'الثلاثون يومًا السابقة']],
                this_year: [['This year', 'هذا العام'], ['Last year', 'العام الماضي'], ['Same months last year', 'نفس الأشهر من العام الماضي']]
            }[this.executiveInsights.period] || [['All time', 'الكل'], ['', ''], ['', '']]).map(n => n[this.isArabic ? 1 : 0]);
            return { current, previous, names, before, change: src.running && before > 0 ? (total - before) / before * 100 : null };
        },
        soStats() {
            const orders = this.salesOrders || [];
            const totalValue = orders.reduce((sum, o) => sum + parseFloat(o.grand_total || 0), 0);
            const draftOrders = orders.filter(o => (o.status || '').toUpperCase() === 'DRAFT');
            const draftValue = draftOrders.reduce((sum, o) => sum + parseFloat(o.grand_total || 0), 0);
            const confirmedOrders = orders.filter(o => (o.status || '').toUpperCase() === 'CONFIRMED');
            const confirmedValue = confirmedOrders.reduce((sum, o) => sum + parseFloat(o.grand_total || 0), 0);
            const shippedOrders = orders.filter(o => ['SHIPPED', 'DELIVERED'].includes((o.status || '').toUpperCase()));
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
        // The page itself scrolls, so a newly opened page starts at its top
        brandPageKey() {
            const page = document.querySelector('main > .overflow-y-auto');
            if (page) page.scrollTop = 0;
        },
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
            // ERP-162: Auto-load AR Aging, ETA E-Invoice, and Bank Reconciliation on tab switch
            if (newTab === 'ar_aging' && typeof this.fetchARAging === 'function') this.fetchARAging();
            if (newTab === 'eta_einvoice' && typeof this.fetchETAConfig === 'function') {
                this.fetchETAConfig();
                if (typeof this.fetchSalesInvoices === 'function') this.fetchSalesInvoices();
            }
            if (newTab === 'bank_reconciliation' && typeof this.fetchBankReconciliation === 'function') this.fetchBankReconciliation();
        },
        activeReportTab(newTab) {
            try { if (newTab) localStorage.setItem('redivio_report_tab', newTab); } catch(e) {}
            this.loadReportData();
        },
        salesTab(newTab) {
            try { if (newTab) { localStorage.setItem('redivio_sales_tab', newTab); this.syncHashUrl(); } } catch(e) {}
        },
        inventoryTab(newTab) {
            if (newTab === 'direct_move') this.fetchInventoryMoves();
            try { if (newTab) { localStorage.setItem('redivio_inventory_tab', newTab); this.syncHashUrl(); } } catch(e) {}
        },
        inventoryMoves() { this.movesLoaded = true; },
        posTab(newTab) {
            try { if (newTab) { localStorage.setItem('redivio_pos_tab', newTab); this.syncHashUrl(); } } catch(e) {}
            // ERP-162: Auto-load POS shifts & orders history when opening Orders History tab
            if (newTab === 'orders' && typeof this.fetchSessionsHistory === 'function') {
                this.fetchSessionsHistory();
            }
            if (newTab === 'direct_move') this.fetchInventoryMoves();
            if (newTab === 'kitchen' && typeof this.fetchKDSOrders === 'function') {
                this.fetchKDSOrders();
            }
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
        // 🌓 مزامنة وتطبيق الثيم (Dark / Light Mode)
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
                this.mobileMenuOpen = false;
                if (this.showNotificationsDropdown) {
                    this.showNotificationsDropdown = false;
                } else if (this.showGlobalSearchResults) {
                    this.showGlobalSearchResults = false;
                } else if (this.confirmModal && this.confirmModal.show) {
                    this.confirmModal.show = false;
                } else if (this.showSubscriptionModal) {
                    this.showSubscriptionModal = false;
                } else if (this.showModal) {
                    // ERP-82: Confirm before discarding an edited SO/PO or form modal via Escape
                    const protectedModals = ['po', 'salesorder', 'customer', 'vendor', 'material', 'journal', 'payment', 'purchase_invoice'];
                    if (protectedModals.includes(this.modalType)) {
                        const msg = this.isArabic ? 'هل تريد إغلاق النافذة؟ سيتم تجاهل أي تعديلات غير محفوظة.' : 'Close this form? Any unsaved changes will be discarded.';
                        if (!confirm(msg)) return;
                    }
                    this.showModal = false;
                }
            }
        });

        // إضافة مستمع للنقرات الخارجية لإغلاق القوائم المنسدلة
        document.addEventListener('mousedown', (e) => {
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
        
        // Initial KPI calculation (ERP-47: never call POS session check when activeOpcoId is null)
        this.refreshKpis();
        if (this.activeOpcoId) {
            this.fetchPOSTerminals();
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

        // Core Init (ERP-47: checkAuth() handles initial data refresh once activeOpcoId is resolved)
        this.checkAuth();
        this.startClock();

        // 🔄 استعادة الشاشة النشطة ومزامنة التنقل مع المتصفح (Deep Hash Routing)
        window.addEventListener('hashchange', () => {
            this.parseHashRoute();
        });
        window.addEventListener('online', () => {
            if (typeof this.syncOfflinePOSOrders === 'function' && this.posOfflineQueueCount > 0) {
                this.syncOfflinePOSOrders();
            }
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

        // 🎨 Step 2.7: Persist per-user list filters across sign-ins
        const _savedFilterKeys = ['soStatusFilter', 'piStatusFilter', 'payTypeFilter', 'vendorTypeFilter', 'materialFilter'];
        this.$watch('user', (u) => {
            if (u && (u.email || u.username)) {
                this.rvRestoreSavedFilters();
            }
        }, { deep: true, immediate: true });
        _savedFilterKeys.forEach((k) => {
            this.$watch(k, (val) => {
                if (this.user && (this.user.email || this.user.username)) {
                    this.rvSaveFilter(k, val);
                }
            });
        });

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
            if (window.innerWidth < 768) { this.mobileMenuOpen = !this.mobileMenuOpen; return; }
            this.mobileMenuOpen = false;
            this.brandSidebarCollapsed = !this.brandSidebarCollapsed;
            this.brandSidebarHovered = false;
            try { localStorage.setItem('redivio_brand_sidebar_collapsed', String(this.brandSidebarCollapsed)); } catch(e) {}
        },

        // 🧭 Unified Navigation + Real Hash URL Routing (extracted to core/router.js)
        ...routerMethods,
        ...submenuMethods,
        ...overviewMethods,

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

        // ✨ Live Design Style Switcher ('signature' <-> 'calm')
        toggleDesignStyle() {
            this.designStyle = this.designStyle === 'signature' ? 'calm' : 'signature';
            try { localStorage.setItem('redivio_design_style', this.designStyle); } catch(e) {}
            this.applyDesignStyle();
        },
        applyDesignStyle() {
            if (this.designStyle === 'signature') {
                document.documentElement.classList.add('ui-signature');
            } else {
                document.documentElement.classList.remove('ui-signature');
            }
        },
        openQuickInspect(type, record) {
            if (!record) return;
            this.quickInspect = { open: true, type: type || 'doc', record };
        },
        closeQuickInspect() {
            this.quickInspect = { open: false, type: '', record: null };
        },

        // 🌓 Theme System (Dark / Light Mode)
        toggleTheme() {
            const flip = () => {
                this.theme = this.theme === 'dark' ? 'light' : 'dark';
                try { localStorage.setItem('redivio_theme', this.theme); } catch(e) {}
                this.applyTheme();
                return this.$nextTick();
            };
            // The new theme opens in a circle from the button. Without browser support it just switches.
            const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            if (calm || !document.startViewTransition || document.hidden) return void flip();
            const root = document.documentElement;
            const box = document.activeElement && document.activeElement.tagName === 'BUTTON' ? document.activeElement.getBoundingClientRect() : null;
            root.style.setProperty('--vt-x', (box ? box.left + box.width / 2 : window.innerWidth) + 'px');
            root.style.setProperty('--vt-y', (box ? box.top + box.height / 2 : 0) + 'px');
            root.classList.add('rv-theme-switch');
            document.startViewTransition(flip).finished.catch(() => {}).then(() => root.classList.remove('rv-theme-switch'));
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
        // =========================================================================
        // 🍽️ RESTAURANT POS & KDS MODULE METHODS (extracted to modules/pos.js)
        // =========================================================================
        ...posMethods,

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
            finally { this.loading = false; this.movesLoaded = true; }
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


        // =========================================================================
        // 🛒 PROCUREMENT (RPMS) & SALES (RCMS) METHODS (extracted to modules/)
        // =========================================================================
        ...formatterMethods,
        ...ecommerceMethods,
        ...procurementMethods,
        ...salesMethods,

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

        taskDay(date) {
            return new Date(date + 'T12:00:00').toLocaleDateString(this.isArabic ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
        },

        // The bell opens on whatever is waiting: my tasks first, else the alerts
        toggleNotifications() {
            this.showNotificationsDropdown = !this.showNotificationsDropdown;
            if (!this.showNotificationsDropdown) return;
            this.activeNotificationTab = this.myPendingActivities.length || !this.notifications.length ? 'tasks' : 'system';
            this.fetchMyActivities();
        },

        openActivityDocument(act) {
            if (!act || !act.object_id) return;
            this.showNotificationsDropdown = false;
            const model = (act.model_name || '').toLowerCase();
            if (model === 'purchaseorder' || model === 'po') {
                const targetPo = (this.purchase_orders || []).find(p => p.id === act.object_id || p.po_number === act.document_ref);
                this.navigateTo('procurement_module');
                this.procTab = 'pos';
                if (targetPo) {
                    this.viewPODetails(targetPo);
                } else {
                    fetch(`/api/purchase-orders/${act.object_id}/`)
                        .then(r => r.ok ? r.json() : Promise.reject())
                        .then(poData => {
                            this.viewPODetails(poData);
                        }).catch(() => {
                            this.showToast(this.isArabic ? "تعذر فتح أمر الشراء" : "Cannot open PO", "error");
                        });
                }
            } else if (model === 'salesorder' || model === 'so') {
                const targetSo = (this.sales_orders || []).find(s => s.id === act.object_id);
                this.navigateTo('sales_module', 'orders');
                if (targetSo) {
                    this.editItem('salesorder', targetSo);
                } else {
                    fetch(`/api/sales-orders/${act.object_id}/`)
                        .then(r => r.ok ? r.json() : Promise.reject())
                        .then(soData => this.editItem('salesorder', soData))
                        .catch(() => this.showToast(this.isArabic ? "تعذر فتح أمر البيع" : "Cannot open the sales order", "error"));
                }
            } else if (model === 'purchaseinvoice' || model === 'bill') {
                this.navigateTo('accounting_module', 'purchase_invoices');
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
            const disc = parseFloat(this.forms.purchase_invoice.discount_amount) || 0;
            const items = this.forms.purchase_invoice.items || [];
            let tax = 0;
            if (items.length > 0 && items.some(it => it.tax_rate !== undefined)) {
                tax = items.reduce((acc, it) => {
                    const lt = parseFloat(it.line_total || 0);
                    const tr = parseFloat(it.tax_rate != null ? it.tax_rate : 14);
                    return acc + (lt * tr / 100);
                }, 0);
                if (disc > 0 && sub > 0) {
                    const ratio = Math.max(0, sub - disc) / sub;
                    tax = tax * ratio;
                }
            } else {
                const net = Math.max(0, sub - disc);
                tax = net * 0.14;
            }
            this.forms.purchase_invoice.tax_amount = parseFloat(tax.toFixed(2));
            this.forms.purchase_invoice.grand_total = parseFloat((Math.max(0, sub - disc) + this.forms.purchase_invoice.tax_amount).toFixed(2));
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

                // حساب الكميات المستلمة فعلياً فقط مع الحفاظ على خصم وضريبة الـ PO (ERP-118)
                const mappedItems = lines.map(l => {
                    const ordered = parseFloat(l.quantity || 0);
                    const received = parseFloat(l.received_qty !== undefined ? l.received_qty : (l.received_quantity !== undefined ? l.received_quantity : 0));
                    const unitPrice = parseFloat(l.unit_price || 0);
                    const lineDiscRate = parseFloat(l.discount_rate || 0);
                    const lineTaxRate = l.tax_rate !== undefined && l.tax_rate !== null ? parseFloat(l.tax_rate) : 14;
                    const gross = received * unitPrice;
                    const netLine = gross - (gross * lineDiscRate / 100);
                    const billedTotal = parseFloat(netLine.toFixed(2));

                    return {
                        material: l.material,
                        material_name: l.material_name || (this.materials_list && this.materials_list.find(m => m.id === l.material)?.name) || 'Unknown Item',
                        sku: l.material_sku || (this.materials_list && this.materials_list.find(m => m.id === l.material)?.sku) || 'N/A',
                        ordered_qty: ordered,
                        received_qty: received,
                        unit_price: unitPrice,
                        discount_rate: lineDiscRate,
                        tax_rate: lineTaxRate,
                        line_total: billedTotal
                    };
                });

                this.forms.purchase_invoice.items = mappedItems;

                const subtotal = mappedItems.reduce((acc, curr) => acc + curr.line_total, 0);
                const poDiscRate = po ? parseFloat(po.discount_rate || 0) : 0;
                const orderDisc = poDiscRate > 0 ? parseFloat((subtotal * poDiscRate / 100).toFixed(2)) : 0;
                this.forms.purchase_invoice.subtotal = parseFloat(subtotal.toFixed(2));
                this.forms.purchase_invoice.discount_amount = orderDisc;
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
                    const curr = this.getCurrency() || 'EGP';
                    this.showToast(
                        this.isArabic 
                            ? `تم تحميل بيانات الأمر واحتساب الفاتورة على الكميات المستلمة (${this.forms.purchase_invoice.grand_total} ${curr})` 
                            : `PO loaded: Invoice calculated on received quantities (${this.forms.purchase_invoice.grand_total} ${curr})`, 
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
            const ar = this.isArabic;
            const defaultCurrency = this.getCurrency() || 'EGP';
            const nums = (this.vendors || []).map(v => parseInt((v.code || '').replace(/^V-/i, ''), 10)).filter(n => !isNaN(n));
            const nextCode = `V-${String(nums.length ? Math.max(...nums) + 1 : 1).padStart(4, '0')}`;

            const { value: formValues } = await Swal.fire({
                title: ar ? 'إضافة مورد سريع' : 'Quick Add Vendor',
                html: `
                    <div style="text-align:${ar ? 'right' : 'left'}" dir="${ar ? 'rtl' : 'ltr'}" class="space-y-3">
                        <div>
                            <label style="font-size:11px;font-weight:700;color:#64748b;display:block;margin-bottom:4px;">${ar ? 'اسم المورد *' : 'Vendor Name *'}</label>
                            <input id="qv-name" class="swal2-input" style="margin:0;width:100%;" placeholder="${ar ? 'مثال: شركة التوريدات الحديثة' : 'e.g. Acme Supplies'}">
                        </div>
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;">
                            <div>
                                <label style="font-size:11px;font-weight:700;color:#64748b;display:block;margin-bottom:4px;">${ar ? 'الرقم الضريبي *' : 'Tax ID *'}</label>
                                <input id="qv-tax" class="swal2-input" style="margin:0;width:100%;" placeholder="123-456-789">
                            </div>
                            <div>
                                <label style="font-size:11px;font-weight:700;color:#64748b;display:block;margin-bottom:4px;">${ar ? 'الدولة *' : 'Country *'}</label>
                                <input id="qv-country" class="swal2-input" style="margin:0;width:100%;" value="Egypt">
                            </div>
                        </div>
                        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;">
                            <div>
                                <label style="font-size:11px;font-weight:700;color:#64748b;display:block;margin-bottom:4px;">${ar ? 'الكود' : 'Code'}</label>
                                <input id="qv-code" class="swal2-input" style="margin:0;width:100%;" value="${nextCode}">
                            </div>
                            <div>
                                <label style="font-size:11px;font-weight:700;color:#64748b;display:block;margin-bottom:4px;">${ar ? 'العملة' : 'Currency'}</label>
                                <input id="qv-currency" class="swal2-input" style="margin:0;width:100%;" value="${defaultCurrency}">
                            </div>
                        </div>
                    </div>
                `,
                focusConfirm: false,
                showCancelButton: true,
                showLoaderOnConfirm: true,
                confirmButtonText: ar ? 'حفظ واختيار' : 'Save & Select',
                cancelButtonText: ar ? 'إلغاء' : 'Cancel',
                preConfirm: async () => {
                    const name = (document.getElementById('qv-name').value || '').trim();
                    const tax_id = (document.getElementById('qv-tax').value || '').trim();
                    const country = (document.getElementById('qv-country').value || 'Egypt').trim();
                    const code = (document.getElementById('qv-code').value || nextCode).trim();
                    const currency = (document.getElementById('qv-currency').value || defaultCurrency).trim();
                    if (!name) {
                        Swal.showValidationMessage(ar ? 'يرجى إدخال اسم المورد' : 'Please enter vendor name');
                        return false;
                    }
                    if (!tax_id) {
                        Swal.showValidationMessage(ar ? 'يرجى إدخال الرقم الضريبي' : 'Please enter Tax ID');
                        return false;
                    }
                    try {
                        const res = await fetch('/api/vendors/', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                            body: JSON.stringify({
                                name, code, tax_id, country, currency,
                                vendor_type: 'COMPANY',
                                opco: this.activeOpcoId
                            })
                        });
                        if (!res.ok) {
                            const err = await res.json().catch(() => ({}));
                            Swal.showValidationMessage(this.formatApiError(err, ar ? 'تعذر إضافة المورد' : 'Failed to create vendor'));
                            return false;
                        }
                        return await res.json();
                    } catch (e) {
                        Swal.showValidationMessage(ar ? 'خطأ في الاتصال بالسيرفر' : 'Network error');
                        return false;
                    }
                }
            });

            if (formValues && formValues.id) {
                this.vendors.push(formValues);
                if (this.forms && this.forms.po) {
                    this.forms.po.vendor = formValues.id;
                }
                this.showToast(ar ? `تم إضافة المورد ${formValues.name} بنجاح` : `Vendor ${formValues.name} added & selected`, 'success');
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

        // 🏗️ Component & BOM Integration Methods (ERP-140: use in-memory materials_list to avoid 404 on /api/item-master/materials/header-materials/)
        fetchHeaderMaterials() {
            const list = (this.materials_list || []).filter(m => m.has_bom);
            this.headerMaterials = list;
        },

        onToggleHasBom() {
            if (this.forms.material.has_bom) {
                if (!this.forms.material.alternative_bom_no || this.forms.material.alternative_bom_no < 1) {
                    this.forms.material.alternative_bom_no = 1;
                }
                if (!Array.isArray(this.forms.material.bom_definitions) || this.forms.material.bom_definitions.length === 0) {
                    this.forms.material.bom_definitions = [{
                        bom_no: this.forms.material.alternative_bom_no || 1,
                        components: [{ component_material_id: '', bom_qty: 1 }]
                    }];
                }
            }
        },

        addBomAlternative() {
            if (!Array.isArray(this.forms.material.bom_definitions)) {
                this.forms.material.bom_definitions = [];
            }
            const existingNums = this.forms.material.bom_definitions.map(b => parseInt(b.bom_no, 10) || 0);
            const nextNo = existingNums.length ? Math.max(...existingNums) + 1 : 1;
            this.forms.material.bom_definitions.push({
                bom_no: nextNo,
                components: [{ component_material_id: '', bom_qty: 1 }]
            });
            if (!this.forms.material.alternative_bom_no) {
                this.forms.material.alternative_bom_no = nextNo;
            }
        },

        removeBomAlternative(bomIdx) {
            if (!Array.isArray(this.forms.material.bom_definitions)) return;
            this.forms.material.bom_definitions.splice(bomIdx, 1);
            if (this.forms.material.bom_definitions.length > 0) {
                const stillExists = this.forms.material.bom_definitions.some(b => Number(b.bom_no) === Number(this.forms.material.alternative_bom_no));
                if (!stillExists) {
                    this.forms.material.alternative_bom_no = this.forms.material.bom_definitions[0].bom_no;
                }
            }
        },

        addBomComponentRow(bomIdx) {
            const bom = this.forms.material.bom_definitions && this.forms.material.bom_definitions[bomIdx];
            if (!bom) return;
            if (!Array.isArray(bom.components)) bom.components = [];
            bom.components.push({ component_material_id: '', bom_qty: 1 });
        },

        removeBomComponentRow(bomIdx, rowIdx) {
            const bom = this.forms.material.bom_definitions && this.forms.material.bom_definitions[bomIdx];
            if (!bom || !Array.isArray(bom.components)) return;
            bom.components.splice(rowIdx, 1);
        },

        getBomComponentInfo(compId) {
            if (!compId) return null;
            return (this.materials_list || []).find(m => Number(m.id) === Number(compId)) || null;
        },

        getBomTotalCost(bom) {
            if (!bom || !Array.isArray(bom.components)) return 0;
            return bom.components.reduce((sum, row) => {
                const mat = this.getBomComponentInfo(row.component_material_id);
                const cost = mat ? parseFloat(mat.standard_price || 0) : parseFloat(row.unit_cost || 0);
                const qty = parseFloat(row.bom_qty || 0);
                return sum + (cost * qty);
            }, 0);
        },

        applyBomCostToMaterial(bom) {
            const total = Number(this.getBomTotalCost(bom).toFixed(2));
            this.forms.material.standard_price = total;
            this.showToast(
                this.isArabic ? `تم تحديث متوسط التكلفة إلى ${total}` : `Standard Cost updated to ${total}`,
                'success'
            );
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

        // 🎨 Calmer Design Helpers: Safe corner toast (plain text, zero innerHTML XSS), rvStatus, rvTint, rvInitials, rvDate, rvAmount
        showToast(message, type = 'success') {
            const safeType = ['success', 'error', 'warning', 'info'].includes(type) ? type : 'info';
            const isPersistent = (safeType === 'error' || safeType === 'warning');
            let stack = document.getElementById('rv-toast-stack');
            if (!stack) {
                stack = document.createElement('div');
                stack.id = 'rv-toast-stack';
                stack.className = 'rv-toast-stack';
                stack.setAttribute('role', 'status');
                stack.setAttribute('aria-live', isPersistent ? 'assertive' : 'polite');
                document.body.appendChild(stack);
            }

            const toast = document.createElement('div');
            toast.className = `rv-toast rv-toast--${safeType}`;

            const body = document.createElement('div');
            body.style.cssText = 'flex:1; min-width:0; word-break:break-word;';
            body.textContent = String(message ?? '');

            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'rv-toast-close';
            closeBtn.setAttribute('aria-label', this.isArabic ? 'إغلاق' : 'Close');
            closeBtn.textContent = '×';
            closeBtn.addEventListener('click', () => toast.remove());

            toast.appendChild(body);
            toast.appendChild(closeBtn);
            stack.appendChild(toast);

            // Keep at most 4 stacked toasts
            while (stack.children.length > 4) {
                stack.firstElementChild.remove();
            }

            if (!isPersistent) {
                setTimeout(() => {
                    if (!toast.parentNode) return;
                    toast.style.opacity = '0';
                    toast.style.transition = 'opacity 150ms ease';
                    setTimeout(() => toast.remove(), 160);
                }, 4000);
            }
        },

        rvStatus(rawStatus, docType = 'salesorder', doc = null) {
            const key = String(rawStatus || 'DRAFT').trim().toUpperCase();
            const ar = this.isArabic;
            const hasInvoice = doc && ((doc.invoices_count && doc.invoices_count > 0) || (Array.isArray(doc.invoices) && doc.invoices.length > 0));
            const map = {
                DRAFT:            { en: docType === 'salesorder' ? 'To confirm' : 'Draft', ar: docType === 'salesorder' ? 'بانتظار التأكيد' : 'مسودة', pill: 'rv-amber',  next: docType === 'salesorder' ? 'confirm' : null, nextEn: 'Confirm', nextAr: 'تأكيد' },
                CONFIRMED:        { en: docType === 'salesorder' ? 'To deliver' : 'Confirmed', ar: docType === 'salesorder' ? 'بانتظار التسليم' : 'مؤكد', pill: 'rv-orange', next: docType === 'salesorder' ? 'deliver' : null, nextEn: 'Deliver', nextAr: 'تسليم' },
                APPROVED:         { en: 'Approved',          ar: 'معتمد',            pill: 'rv-blue',   next: null, nextEn: '', nextAr: '' },
                PARTIAL_RECEIVED: { en: 'Partly received',   ar: 'استلام جزئي',      pill: 'rv-amber',  next: null, nextEn: '', nextAr: '' },
                RECEIVED:         { en: 'Received',          ar: 'تم الاستلام',      pill: 'rv-green',  next: null, nextEn: '', nextAr: '' },
                SHIPPED:          { en: 'Delivered',         ar: 'تم التسليم',       pill: 'rv-green',  next: hasInvoice ? null : 'invoice', nextEn: 'Invoice', nextAr: 'إصدار فاتورة' },
                DELIVERED:        { en: 'Delivered',         ar: 'تم التسليم',       pill: 'rv-green',  next: hasInvoice ? null : 'invoice', nextEn: 'Invoice', nextAr: 'إصدار فاتورة' },
                PAID:             { en: 'Paid',              ar: 'مدفوعة',           pill: 'rv-green',  next: null, nextEn: '', nextAr: '' },
                UNPAID:           { en: 'Unpaid',            ar: 'غير مدفوعة',       pill: 'rv-amber',  next: null, nextEn: '', nextAr: '' },
                PARTIAL:          { en: 'Partly paid',       ar: 'مدفوعة جزئياً',    pill: 'rv-amber',  next: null, nextEn: '', nextAr: '' },
                OVERDUE:          { en: 'Overdue',           ar: 'متأخرة',           pill: 'rv-red',    next: null, nextEn: '', nextAr: '' },
                SUBMITTED:        { en: 'Submitted',         ar: 'مرحل',             pill: 'rv-blue',   next: null, nextEn: '', nextAr: '' },
                COMPLETED:        { en: 'Completed',         ar: 'مكتمل',            pill: 'rv-green',  next: null, nextEn: '', nextAr: '' },
                IN_PROGRESS:      { en: 'In progress',       ar: 'قيد التنفيذ',      pill: 'rv-blue',   next: null, nextEn: '', nextAr: '' },
                CANCELLED:        { en: 'Cancelled',         ar: 'ملغي',             pill: 'rv-gray',   next: null, nextEn: '', nextAr: '' },
            };
            const found = map[key];
            if (found) {
                return {
                    label: ar ? found.ar : found.en,
                    pillClass: `rv-pill ${found.pill}`,
                    nextAction: found.next,
                    nextLabel: found.next ? (ar ? found.nextAr : found.nextEn) : ''
                };
            }
            const pretty = key.toLowerCase().replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase());
            return { label: pretty, pillClass: 'rv-pill rv-gray', nextAction: null, nextLabel: '' };
        },

        rvTint(name) {
            const palette = ['rv-blue', 'rv-amber', 'rv-green', 'rv-orange', 'rv-purple'];
            const s = String(name || '');
            let h = 0;
            for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0;
            return palette[Math.abs(h) % palette.length];
        },

        rvInitials(name) {
            const clean = String(name || '').trim();
            if (!clean) return '?';
            const parts = clean.split(/\s+/).filter(Boolean);
            if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
            return clean.slice(0, 2).toUpperCase();
        },

        rvDate(dateStr) {
            if (!dateStr) return '';
            const d = new Date(dateStr);
            if (isNaN(d.getTime())) return String(dateStr);
            const now = new Date();
            const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            const startOfDate = new Date(d.getFullYear(), d.getMonth(), d.getDate());
            const diffDays = Math.round((startOfToday - startOfDate) / 86400000);
            if (diffDays === 0) return this.isArabic ? 'اليوم' : 'Today';
            if (diffDays === 1) return this.isArabic ? 'أمس' : 'Yesterday';
            const sameYear = d.getFullYear() === now.getFullYear();
            const opts = sameYear ? { day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: 'numeric' };
            try {
                return d.toLocaleDateString(this.isArabic ? 'ar-EG-u-nu-latn' : 'en-GB', opts);
            } catch (e) {
                return d.toISOString().slice(0, 10);
            }
        },

        rvAmount(val) {
            const num = parseFloat(val || 0);
            if (isNaN(num)) return '0.00';
            return num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
        },

        rvFilterStorageKey() {
            const u = this.user || {};
            const id = (u.email || u.username || 'guest').toLowerCase();
            return `redivio_saved_filters_${id}`;
        },

        rvSaveFilter(key, val) {
            try {
                const storeKey = this.rvFilterStorageKey();
                const current = JSON.parse(localStorage.getItem(storeKey) || '{}');
                current[key] = val;
                localStorage.setItem(storeKey, JSON.stringify(current));
            } catch (e) {}
        },

        rvRestoreSavedFilters() {
            try {
                const storeKey = this.rvFilterStorageKey();
                const saved = JSON.parse(localStorage.getItem(storeKey) || '{}');
                ['soStatusFilter', 'piStatusFilter', 'payTypeFilter', 'vendorTypeFilter', 'materialFilter'].forEach((k) => {
                    if (saved[k] !== undefined && saved[k] !== null && saved[k] !== '') {
                        this[k] = saved[k];
                    }
                });
            } catch (e) {}
        },

        // =====================================================================
        // 🚀 Phase 3 Competitive Methods: AR Aging, ETA E-Invoice, Bank Matching
        // =====================================================================
        async fetchARAging() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/accounting/ar-aging/?opco=${this.activeOpcoId}`);
                if (res.ok) this.arAgingData = await res.json();
            } catch (e) { console.error('AR Aging fetch error:', e); }
        },

        sendAgingReminder(customer, channel = 'whatsapp') {
            const cur = this.activeOpcoCurrency || 'EGP';
            const amt = this.rvAmount(customer.total_due);
            const msg = this.isArabic
                ? `مرحباً ${customer.customer_name}، تذكير ودي بوجود رصيد مستحق بقيمة ${amt} ${cur} (${customer.invoice_count} فاتورة). نرجو التكرم بالسداد.`
                : `Hello ${customer.customer_name}, friendly reminder that your account has an overdue balance of ${amt} ${cur} across ${customer.invoice_count} invoice(s).`;
            if (channel === 'whatsapp') {
                const phone = String(customer.phone || '').replace(/[^0-9]/g, '');
                const url = phone ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`;
                window.open(url, '_blank');
            } else if (customer.email) {
                window.location.href = `mailto:${customer.email}?subject=${encodeURIComponent('Payment Reminder')}&body=${encodeURIComponent(msg)}`;
            }
            this.showToast(this.isArabic ? 'تم تجهيز رسالة التذكير للعميل' : 'Payment reminder prepared', 'success');
        },

        async fetchETAData() {
            if (!this.activeOpcoId) return;
            try {
                const [cfgRes, docsRes] = await Promise.all([
                    fetch(`/api/accounting/eta/config/?opco=${this.activeOpcoId}`),
                    fetch(`/api/accounting/eta/documents/?opco=${this.activeOpcoId}`)
                ]);
                if (cfgRes.ok) this.etaConfig = { ...(await cfgRes.json()), client_secret: '' };
                if (docsRes.ok) this.etaDocuments = await docsRes.json();
            } catch (e) { console.error('ETA fetch error:', e); }
        },

        async saveETAConfig() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/accounting/eta/config/?opco=${this.activeOpcoId}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify(this.etaConfig)
                });
                if (res.ok) {
                    this.etaConfig = { ...(await res.json()), client_secret: '' };
                    this.showETAConfig = false;
                    this.showToast(this.isArabic ? 'تم حفظ إعدادات الفاتورة الإلكترونية (ETA)' : 'ETA settings saved', 'success');
                } else {
                    const err = await res.json();
                    this.showToast(err.error || 'Failed to save ETA config', 'error');
                }
            } catch (e) { this.showToast('Network error saving ETA config', 'error'); }
        },

        async submitETAInvoice(invoiceId, dryRun = false) {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/accounting/eta/submit-invoice/?opco=${this.activeOpcoId}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({ invoice_id: invoiceId, dry_run: dryRun })
                });
                const data = await res.json();
                if (res.ok) {
                    if (data.mode === 'DRY_RUN') {
                        const warnText = (data.warnings || []).length ? ` (${data.warnings[0]})` : '';
                        this.showToast((this.isArabic ? 'تم بناء وفحص JSON الفاتورة الإلكترونية v1.0 بنجاح' : 'ETA v1.0 JSON validated cleanly') + warnText, (data.warnings || []).length ? 'warning' : 'success');
                    } else {
                        this.showToast(this.isArabic ? 'تم إرسال الفاتورة إلى بوابة الضرائب (ETA)' : 'Invoice submitted to ETA', 'success');
                        await this.fetchETAData();
                    }
                } else {
                    this.showToast(data.error || 'ETA submission failed', 'error');
                }
            } catch (e) { this.showToast('Network error contacting ETA', 'error'); }
        },

        async fetchBankReconciliation() {
            if (!this.activeOpcoId) return;
            try {
                const q = this.bankRecSelectedId ? `&account_id=${this.bankRecSelectedId}` : '';
                const res = await fetch(`/api/accounting/bank-reconciliation/summary/?opco=${this.activeOpcoId}${q}`);
                if (res.ok) {
                    this.bankRecData = await res.json();
                    if (!this.bankRecSelectedId && this.bankRecData.selected_account) {
                        this.bankRecSelectedId = this.bankRecData.selected_account.id;
                    }
                }
            } catch (e) { console.error('Bank reconciliation fetch error:', e); }
        },

        async toggleBankGLMatch(glRow) {
            if (!this.bankRecSelectedId) return;
            const nextState = !glRow.reconciled;
            try {
                const res = await fetch(`/api/accounting/bank-reconciliation/toggle-match/?opco=${this.activeOpcoId}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({ account_id: this.bankRecSelectedId, gl_ids: [glRow.id], reconciled: nextState })
                });
                if (res.ok) await this.fetchBankReconciliation();
            } catch (e) { this.showToast('Error updating bank match', 'error'); }
        },

        async uploadBankStatementCSV(event) {
            const file = event?.target?.files?.[0];
            if (!file || !this.bankRecSelectedId) return;
            const fd = new FormData();
            fd.append('account_id', this.bankRecSelectedId);
            fd.append('file', file);
            try {
                const res = await fetch(`/api/accounting/bank-reconciliation/import-csv/?opco=${this.activeOpcoId}`, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: fd
                });
                const data = await res.json();
                if (res.ok) {
                    this.showToast(
                        this.isArabic
                            ? `تمت مطابقة ${data.matched_count} حركة من إجمالي ${data.total_lines} سطر في كشف الحساب`
                            : `Auto-matched ${data.matched_count} of ${data.total_lines} bank statement lines`,
                        'success'
                    );
                    await this.fetchBankReconciliation();
                } else {
                    this.showToast(data.error || 'CSV import failed', 'error');
                }
            } catch (e) { this.showToast('Network error uploading CSV', 'error'); }
            if (event?.target) event.target.value = '';
        },

        // =====================================================================
        // 📦 Phase 3b: Batch, Serial & Expiry Tracking (FEFO)
        // =====================================================================
        async fetchBatches() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/wms/batches/?opco=${this.activeOpcoId}`);
                if (res.ok) this.batchData = await res.json();
            } catch (e) { console.error('Fetch batches error:', e); }
        },

        async submitReceiveBatch() {
            if (!this.activeOpcoId) return;
            try {
                const res = await fetch(`/api/wms/batches/receive/?opco=${this.activeOpcoId}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({ ...this.batchForm, opco: this.activeOpcoId })
                });
                const data = await res.json();
                if (res.ok) {
                    this.showBatchReceiveForm = false;
                    this.batchForm = { material_id: '', lot_number: '', serial_number: '', quantity: 1, expiry_date: '', bin_id: '' };
                    this.showToast(this.isArabic ? 'تم استلام التشغيلة بنجاح' : 'Batch received successfully', 'success');
                    await this.fetchBatches();
                } else {
                    this.showToast(data.error || 'Failed to receive batch', 'error');
                }
            } catch (e) { this.showToast('Network error receiving batch', 'error'); }
        },

        async dispatchFromBatch(batch) {
            const qtyStr = window.prompt(
                this.isArabic
                    ? `الكمية المراد صرفها من الدفعة ${batch.lot_number || batch.serial_number} (المتاح: ${batch.quantity}):`
                    : `Quantity to dispatch from ${batch.lot_number || batch.serial_number} (available: ${batch.quantity}):`,
                '1'
            );
            if (!qtyStr) return;
            const qty = parseFloat(qtyStr);
            if (isNaN(qty) || qty <= 0) {
                this.showToast(this.isArabic ? 'الرجاء إدخال كمية صحيحة' : 'Please enter a valid quantity', 'error');
                return;
            }
            try {
                const res = await fetch(`/api/wms/batches/dispatch/?opco=${this.activeOpcoId}`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({
                        opco: this.activeOpcoId,
                        material_id: batch.material_id,
                        lot_number: batch.lot_number,
                        serial_number: batch.serial_number,
                        bin_id: batch.bin_id,
                        quantity: qty
                    })
                });
                const data = await res.json();
                if (res.ok) {
                    this.showToast(this.isArabic ? 'تم صرف الكمية من الدفعة بنجاح' : 'Batch dispatched successfully', 'success');
                    await this.fetchBatches();
                } else {
                    this.showToast(data.error || 'Dispatch failed', 'error');
                }
            } catch (e) { this.showToast('Network error dispatching batch', 'error'); }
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

        // Core API & CSRF Helpers (extracted to core/api.js)
        ...apiMethods,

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
                    extra_images: Array.isArray(itemData.extra_images) ? [...itemData.extra_images] : [],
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
                    bom_definitions: itemData.bom_definitions ? JSON.parse(JSON.stringify(itemData.bom_definitions)) : [],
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
                        else if (type === 'material' && key === 'extra_images') {
                            payload.append('extra_images', JSON.stringify(Array.isArray(data[key]) ? data[key] : []));
                        }
                        else if (type === 'material' && key === 'bom_definitions') {
                            payload.append('bom_definitions', JSON.stringify(Array.isArray(data[key]) ? data[key] : []));
                        }
                        else if (data[key] !== null && data[key] !== undefined && !['logo', 'image', 'assigned_bins', 'primary_bin', 'company_assignments', 'recipe_lines', 'combo_lines', 'allowed_terminals', 'variants', 'stock_details', 'plant_prices', 'on_hand', 'bom_definitions'].includes(key)) {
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

        async refreshAllData(forceAll = false) {
            if (this._refreshingPromise) return this._refreshingPromise;
            this.loading = true;
            this._refreshingPromise = (async () => {
                try {
                    await this.fetchAll();
                    // Guard against opco=null calls before activeOpcoId is ready
                    if (!this.activeOpcoId && this.opcos && this.opcos.length > 0) {
                        this.activeOpcoId = this.opcos[0].id;
                    }
                    // ERP-47: Lean view-aware loading instead of eagerly firing 16+ cross-module calls on Overview
                    const v = this.view || 'dashboard';
                    const tasks = [
                        this.fetchDashboardData(),
                        this.checkInventoryFreezeStatus(),
                        this.fetchMyActivities()
                    ];
                    // ERP-106: Ensure Home/Overview top cards & Needs Attention populate immediately on login
                    if (forceAll || v === 'dashboard') {
                        tasks.push(
                            this.fetchSalesOrders(),
                            this.fetchPurchaseOrders(),
                            this.fetchSalesInvoices(),
                            this.fetchMaterialsList()
                        );
                        if (typeof this.fetchBrandExecutiveInsights === 'function') {
                            tasks.push(this.fetchBrandExecutiveInsights());
                        }
                    }
                    if (forceAll || v === 'inventory_module' || v === 'ecommerce_module' || v === 'restaurant_pos_module') {
                        tasks.push(this.getListData(), this.fetchWMSStats(), this.fetchMaterialsList(), this.fetchCategories());
                    }
                    if (forceAll || v === 'procurement_module' || v === 'vendors_list' || v === 'vendor_ledger' || v === 'inventory_module') {
                        tasks.push(this.fetchPurchaseOrders(), this.fetchVendors(), this.fetchPurchaseInvoices());
                    }
                    if (forceAll || v === 'sales_module' || v === 'inventory_module' || v === 'ecommerce_module') {
                        tasks.push(this.fetchSalesOrders(), this.fetchCustomers(), this.fetchSalesInvoices());
                    }
                    if (forceAll || v === 'accounting_module') {
                        tasks.push(this.fetchAccountingData(), this.fetchSalesInvoices(), this.fetchPurchaseInvoices(), this.fetchCustomers(), this.fetchVendors());
                        // ERP-162: Also load active Finance sub-tab data immediately on page reload
                        if (this.accountingTab === 'ar_aging' && typeof this.fetchARAging === 'function') tasks.push(this.fetchARAging());
                        if (this.accountingTab === 'eta_einvoice' && typeof this.fetchETAConfig === 'function') tasks.push(this.fetchETAConfig());
                        if (this.accountingTab === 'bank_reconciliation' && typeof this.fetchBankReconciliation === 'function') tasks.push(this.fetchBankReconciliation());
                    }
                    if (forceAll || v === 'contracting_module') {
                        tasks.push(this.fetchProjects(), this.fetchContractingData());
                    }
                    if (forceAll || v === 'restaurant_pos_module') {
                        tasks.push(this.fetchPOSTerminals(), this.fetchCompanyUsers(), this.fetchFloorsAndTables(), this.fetchPOSDashboard(), this.fetchSaleGroups());
                        if (typeof this.fetchOrdersHistory === 'function') tasks.push(this.fetchOrdersHistory());
                        // ERP-162: Always load POS shifts history on POS reload so Orders History never opens empty
                        if (typeof this.fetchSessionsHistory === 'function') tasks.push(this.fetchSessionsHistory());
                        if (this.posTab === 'direct_move') tasks.push(this.fetchInventoryMoves());
                    }
                    if (forceAll || v === 'users') {
                        tasks.push(this.fetchCompanyUsers());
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

                    if (data.company_id) {
                        this.activeOpcoId = data.company_id;
                    }
                    await this.refreshAllData();
                    if (!this.activeOpcoId && this.allOpcos && this.allOpcos[0]) {
                        this.activeOpcoId = this.allOpcos[0].id;
                    }
                    this.syncGlobalConfig(this.activeOpcoId);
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
            this.fetchExecutiveInsights();
        },

        async fetchExecutiveInsights(period = null) {
            if (period) this.insightsPeriod = period;
            this.executiveInsightsLoading = true;
            try {
                const opcoParam = this.activeOpcoId ? `&opco=${this.activeOpcoId}` : '';
                const res = await fetch(`/api/dashboard-data/executive-insights/?period=${encodeURIComponent(this.insightsPeriod || 'this_month')}${opcoParam}`);
                if (res.ok) {
                    const data = await res.json();
                    this.executiveInsights = data;
                }
            } catch (e) {
                console.error("Executive insights error:", e);
            } finally {
                this.executiveInsightsLoading = false;
            }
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
                    has_bom: false, alternative_bom_no: 1, is_component: false, component_definitions: [], bom_definitions: []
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
                            code: (() => {
                                const nums = (this.vendors || []).map(v => parseInt((v.code || '').replace(/^V-/i, ''), 10)).filter(n => !isNaN(n));
                                const nextNum = nums.length ? Math.max(...nums) + 1 : 1;
                                return `V-${String(nextNum).padStart(4, '0')}`;
                            })(),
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
                    code: (() => {
                        const nums = (this.vendors || []).map(v => parseInt((v.code || '').replace(/^V-/i, ''), 10)).filter(n => !isNaN(n));
                        const nextNum = nums.length ? Math.max(...nums) + 1 : 1;
                        return `V-${String(nextNum).padStart(4, '0')}`;
                    })(),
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
        onBrandSidebarEnter() {
            if (this.brandSidebarHoverTimer) clearTimeout(this.brandSidebarHoverTimer);
            this.brandSidebarHoverTimer = setTimeout(() => {
                this.brandSidebarHovered = true;
            }, 140);
        },
        onBrandSidebarLeave() {
            if (this.brandSidebarHoverTimer) {
                clearTimeout(this.brandSidebarHoverTimer);
                this.brandSidebarHoverTimer = null;
            }
            this.brandSidebarHovered = false;
        },
        openLightbox(imageUrl, title = '', galleryList = null, startIndex = 0) {
            if (!imageUrl) return;
            if (Array.isArray(galleryList) && galleryList.length > 0) {
                this.lightboxImages = galleryList;
                this.lightboxIndex = Math.max(0, Math.min(startIndex, galleryList.length - 1));
                this.lightboxImageUrl = galleryList[this.lightboxIndex].url;
                this.lightboxTitle = galleryList[this.lightboxIndex].title || title;
            } else {
                this.lightboxImages = [{ url: imageUrl, title }];
                this.lightboxIndex = 0;
                this.lightboxImageUrl = imageUrl;
                this.lightboxTitle = title;
            }
            this.lightboxZoomed = false;
            this.showImageLightboxModal = true;
        },
        openMaterialLightbox(startIndex = 0) {
            const imgs = [];
            const name = (this.forms.material && this.forms.material.name) || 'Product';
            if (this.imagePreview) {
                imgs.push({ url: this.fixImagePath(this.imagePreview), title: `${name} (${this.isArabic ? 'الرئيسية' : 'Main'})` });
            }
            (this.forms.material.extra_images || []).forEach((u, idx) => {
                imgs.push({ url: this.fixImagePath(u), title: `${name} #${idx + 1}` });
            });
            if (!imgs.length) return;
            const safeIdx = Math.max(0, Math.min(startIndex, imgs.length - 1));
            this.openLightbox(imgs[safeIdx].url, imgs[safeIdx].title, imgs, safeIdx);
        },
        lightboxPrev() {
            if (!this.lightboxImages || this.lightboxImages.length < 2) return;
            this.lightboxIndex = (this.lightboxIndex - 1 + this.lightboxImages.length) % this.lightboxImages.length;
            this.lightboxImageUrl = this.lightboxImages[this.lightboxIndex].url;
            this.lightboxTitle = this.lightboxImages[this.lightboxIndex].title;
            this.lightboxZoomed = false;
        },
        lightboxNext() {
            if (!this.lightboxImages || this.lightboxImages.length < 2) return;
            this.lightboxIndex = (this.lightboxIndex + 1) % this.lightboxImages.length;
            this.lightboxImageUrl = this.lightboxImages[this.lightboxIndex].url;
            this.lightboxTitle = this.lightboxImages[this.lightboxIndex].title;
            this.lightboxZoomed = false;
        },
        async _uploadGalleryFiles(filesList) {
            const files = Array.from(filesList || []).filter(f => f && f.type && f.type.startsWith('image/'));
            if (!files.length) return;
            try {
                this.loading = true;
                const formData = new FormData();
                files.forEach(f => formData.append('images', f));
                const res = await fetch('/api/materials/upload-gallery-image/', {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: formData
                });
                if (res.ok) {
                    const data = await res.json();
                    if (!Array.isArray(this.forms.material.extra_images)) {
                        this.forms.material.extra_images = [];
                    }
                    const uploaded = data.urls || (data.url ? [data.url] : []);
                    uploaded.forEach(u => this.forms.material.extra_images.push(u));
                    if (uploaded.length) {
                        this.showToast(
                            this.isArabic ? `تم رفع ${uploaded.length} صورة للمعرض بنجاح` : `Uploaded ${uploaded.length} photo(s) to gallery`,
                            'success'
                        );
                    }
                } else {
                    this.showToast(this.isArabic ? 'تعذر رفع الصورة' : 'Failed to upload photo', 'error');
                }
            } catch (err) {
                console.error(err);
                this.showToast(this.isArabic ? 'خطأ في رفع الصور' : 'Error uploading photos', 'error');
            } finally {
                this.loading = false;
            }
        },
        async addGalleryImage(e) {
            await this._uploadGalleryFiles(e.target.files);
            if (e.target) e.target.value = '';
        },
        async handleGalleryDrop(e) {
            this.galleryDragOver = false;
            if (e.dataTransfer && e.dataTransfer.files) {
                await this._uploadGalleryFiles(e.dataTransfer.files);
            }
        },
        async setGalleryImageAsMain(gIdx) {
            const extras = this.forms.material.extra_images || [];
            const chosenUrl = extras[gIdx];
            if (!chosenUrl) return;
            try {
                const res = await fetch(this.fixImagePath(chosenUrl));
                const blob = await res.blob();
                const ext = (blob.type && blob.type.includes('png')) ? 'png' : 'jpg';
                const file = new File([blob], `main_${Date.now()}.${ext}`, { type: blob.type || 'image/jpeg' });
                const oldMain = this.imagePreview;
                this.selectedFile = file;
                this.imagePreview = this.fixImagePath(chosenUrl);
                extras.splice(gIdx, 1);
                if (oldMain && !oldMain.startsWith('data:') && !oldMain.startsWith('blob:')) {
                    extras.unshift(oldMain);
                }
                this.showToast(this.isArabic ? 'تم تعيين الصورة كصورة رئيسية (اضغط حفظ لتأكيد التغيير)' : 'Set as Main Photo (click Save to apply)', 'success');
            } catch (err) {
                this.showToast(this.isArabic ? 'تعذر تبديل الصورة الرئيسية' : 'Could not set main photo', 'error');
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

        // =========================================================================
        // 💰 ACCOUNTING & FINANCE MODULE METHODS (extracted to modules/accounting.js)
        // =========================================================================
        ...accountingMethods,

        // =====================================================================
        // 🏗️ RCMS Contracting & Construction Methods (extracted to modules/contracting.js)
        // =====================================================================
        ...contractingMethods
    }
}).mount('#app');
