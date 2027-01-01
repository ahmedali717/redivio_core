// Redivio Core Hash Router & Breadcrumbs

export const routerComputed = {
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
                items: ar ? 'الأصناف' : 'Items',
                batches: ar ? 'الدفعات والصلاحية' : 'Batches & Expiry',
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
                chart_of_accounts: ar ? 'الحسابات' : 'Accounts',
                journal_entries: ar ? 'قيود اليومية' : 'Journal Entries',
                general_ledger: ar ? 'الأستاذ العام' : 'General Ledger',
                reports: ar ? 'التقارير المالية' : 'Financial Reports',
                ar_aging: ar ? 'تقادم الديون (AR Aging)' : 'AR Aging',
                eta_einvoice: ar ? 'الفاتورة الإلكترونية (ETA)' : 'ETA E-Invoice',
                bank_reconciliation: ar ? 'التسوية البنكية' : 'Bank Matching'
            };
            return [home, { label: ar ? 'RAMS · المالية' : 'RAMS · Finance', view: 'accounting_module', tab: 'dashboard' }, { label: tabs[this.accountingTab] || this.accountingTab, view: 'accounting_module', tab: this.accountingTab }];
        }
        if (this.view === 'contracting_module') {
            const cTabs = {
                dashboard: ar ? 'نظرة عامة' : 'Overview',
                projects: ar ? 'المشاريع' : 'Projects',
                contracts: ar ? 'العقود' : 'Contracts',
                cost_sheets: ar ? 'دراسات التكلفة' : 'Cost Sheets',
                fabrication: ar ? 'التصنيع' : 'Fabrication',
                loading_notes: ar ? 'إشعارات التحميل' : 'Loading Notes',
                custody: ar ? 'عهد المواقع' : 'Site Custody',
                payment_requests: ar ? 'طلبات الصرف' : 'Payment Requests',
                ipc: ar ? 'المستخلصات' : 'IPCs',
                abstracts: ar ? 'المستخلصات' : 'Abstracts',
                checks: ar ? 'الشيكات' : 'Checks',
                qs: ar ? 'حصر الكميات' : 'Quantity Survey',
                boq: ar ? 'المقايسات' : 'BOQ',
                manufacturing: ar ? 'أوامر الإنتاج' : 'Manufacturing Orders'
            };
            const tabKey = this.contractingTab || 'dashboard';
            return [home, { label: ar ? 'المقاولات والمشاريع' : 'Contracting', view: 'contracting_module', tab: 'dashboard' }, { label: cTabs[tabKey] || tabKey, view: 'contracting_module', tab: tabKey }];
        }
        if (this.view === 'restaurant_pos_module') {
            const pTabs = {
                cashier: ar ? 'شاشة الكاشير' : 'Cashier Terminal',
                dashboard: ar ? 'لوحة المبيعات' : 'POS Dashboard',
                orders: ar ? 'سجل الطلبات' : 'Orders History',
                floor_layout: ar ? 'الصالات والطاولات' : 'Floors & Tables',
                kitchen: ar ? 'شاشة المطبخ (KDS)' : 'Kitchen (KDS)',
                settings: ar ? 'إعدادات نقاط البيع' : 'POS Settings',
                items: ar ? 'الأصناف' : 'Items',
                direct_move: ar ? 'الحركة المباشرة' : 'Direct Stock Move',
                recipes: ar ? 'الوصفات والمكونات' : 'Recipes & BOM'
            };
            const pKey = this.posTab || 'dashboard';
            return [home, { label: ar ? 'نقاط البيع · POS' : 'Point of Sale', view: 'restaurant_pos_module', tab: 'dashboard' }, { label: pTabs[pKey] || pKey, view: 'restaurant_pos_module', tab: pKey }];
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
            const sub = this.view === 'users' ? (ar ? 'المستخدمين' : 'Users')
                : (this.view === 'org_builder' ? (ar ? 'الهيكل التنظيمي' : 'Organization') : (ar ? 'الإعدادات العامة' : 'General'));
            return [home, { label: ar ? 'الإعدادات' : 'Settings', view: 'global_config', tab: null }, { label: sub, view: this.view, tab: null }];
        }
        return [home];
    }
};

export const routerMethods = {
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
        // ERP-47: Lazy-load module data on navigation
        if (targetView === 'inventory_module') {
            if (!this.materials_list || !this.materials_list.length) this.fetchMaterialsList();
            if (!this.categories || !this.categories.length) this.fetchCategories();
            this.getListData();
            this.fetchWMSStats();
        } else if (['procurement_module', 'vendors_list', 'vendor_ledger'].includes(targetView)) {
            this.fetchPurchaseOrders();
            this.fetchVendors();
            this.fetchPurchaseInvoices();
        } else if (targetView === 'sales_module') {
            this.fetchSalesOrders();
            this.fetchCustomers();
            this.fetchSalesInvoices();
        } else if (targetView === 'accounting_module') {
            this.fetchAccountingData();
            this.fetchSalesInvoices();
            this.fetchPurchaseInvoices();
            this.fetchCustomers();
            this.fetchVendors();
        } else if (targetView === 'contracting_module') {
            this.fetchProjects();
            this.fetchContractingData();
        } else if (targetView === 'restaurant_pos_module') {
            this.fetchPOSTerminals();
            this.fetchCompanyUsers();
            this.fetchMaterialsList();
            this.fetchFloorsAndTables();
            this.fetchPOSDashboard();
            if (typeof this.fetchOrdersHistory === 'function') this.fetchOrdersHistory();
        } else if (targetView === 'ecommerce_module') {
            this.fetchEcommerceData();
            if (!this.materials_list || !this.materials_list.length) this.fetchMaterialsList();
        } else if (targetView === 'users') {
            this.fetchCompanyUsers();
        }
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
        } catch (e) {}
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
    }
};
