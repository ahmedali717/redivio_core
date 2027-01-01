// The tabs at the top of every module page: the same places as the sub menu on the left.
// When you add a page to a module, add it here and in templates/components/brand_sidebar.html.
const { h } = Vue;

const FILE = '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>';
const BOARD = '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>';
const ICONS = {
    overview: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
    levels: '<path d="M3 3v18h18"/><path d="M8 17v-3"/><path d="M13 17V5"/><path d="M18 17V9"/>',
    box: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7Z"/><path d="m2 12 10 5 10-5"/><path d="m2 17 10 5 10-5"/>',
    moves: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
    count: BOARD + '<path d="m9 14 2 2 4-4"/>',
    clipboard: BOARD,
    file: FILE,
    report: FILE + '<path d="M16 13H8"/><path d="M16 17H8"/>',
    contract: FILE + '<path d="m9 15 2 2 4-4"/>',
    calendar: '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
    tag: '<path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/>',
    scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
    people: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
    store: '<path d="M3 9 5 3h14l2 6"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 13v8h14v-8"/><path d="M9 21v-5h6v5"/>',
    receipt: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 8h8"/><path d="M8 13h8"/>',
    cash: '<rect width="20" height="12" x="2" y="6" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01"/><path d="M18 12h.01"/>',
    tree: '<path d="M21 12h-8"/><path d="M21 6H8"/><path d="M21 18h-8"/><path d="M3 6v4c0 1.1.9 2 2 2h3"/><path d="M3 10v6c0 1.1.9 2 2 2h3"/>',
    journal: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
    ledger: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    pie: '<path d="M21.21 15.89A10 10 0 1 1 8 2.83"/><path d="M22 12A10 10 0 0 0 12 2v10z"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    bank: '<path d="M3 22h18"/><path d="M6 18v-7"/><path d="M10 18v-7"/><path d="M14 18v-7"/><path d="M18 18v-7"/><path d="m12 2 8 5H4Z"/>',
    building: '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
    factory: '<path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/>',
    truck: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
    wallet: '<path d="M21 12V7H5a2 2 0 0 1 0-4h14v4"/><path d="M3 5v14a2 2 0 0 0 2 2h16v-5"/><path d="M18 12a2 2 0 0 0 0 4h4v-4Z"/>',
    monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
    calculator: '<rect width="16" height="20" x="4" y="2" rx="2"/><path d="M8 6h8"/><path d="M8 11h.01"/><path d="M12 11h.01"/><path d="M16 11h.01"/><path d="M8 16h.01"/><path d="M12 16h.01"/><path d="M16 14v4"/>',
    cheque: '<rect width="20" height="12" x="2" y="6" rx="2"/><path d="M6 10h7"/><path d="M6 14h4"/><path d="m14 15 1.500-1.500 1.500 1 2-1.500"/>',
    grid: '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>',
    kitchen: '<path d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3Zm0 0v7"/>',
    sliders: '<path d="M4 21v-7"/><path d="M4 10V3"/><path d="M12 21v-9"/><path d="M12 8V3"/><path d="M20 21v-5"/><path d="M20 12V3"/><path d="M1 14h6"/><path d="M9 8h6"/><path d="M17 16h6"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
    before: '<path d="m15 18-6-6 6-6"/>',
    after: '<path d="m9 18 6-6-6-6"/>'
};
const icon = name => h('svg', {
    viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.75,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', innerHTML: ICONS[name]
});

export const submenuComputed = {
    // Tabs of the module that is open. Empty on Home. Each one: name, icon, is it open, what a click does.
    moduleTabs() {
        const ar = this.isArabic;
        const list = (view, open, rows) => rows.filter(Boolean).map(([key, iconName, en, arabic, more = {}]) => ({
            key, icon: iconName, label: ar ? arabic : en, on: open === key,
            go: () => this.navigateTo(view, key), ...more
        }));

        if (this.view === 'inventory_module') {
            const manager = ['admin', 'administrator', 'manager'].includes((this.user.role || '').toLowerCase()) || this.user.is_superuser;
            return list(this.view, this.inventoryTab === 'moves' ? 'reports' : this.inventoryTab, [
                ['levels', 'levels', 'Stock Levels', 'الأرصدة والنظرة العامة'],
                ['items', 'box', 'Items', 'الأصناف'],
                ['categories', 'layers', 'Item Groups', 'المجموعات المخزنية'],
                this.systemMode !== 'standalone' && ['item_ledger', 'moves', 'Inventory Moves', 'العمليات المخزنية'],
                this.systemMode === 'standalone' && ['direct_move', 'moves', 'Direct Stock Move', 'الحركة المباشرة'],
                manager && ['opening_count', 'count', 'Opening Count', 'جرد الرصيد الافتتاحي'],
                ['reports', 'report', 'Inventory Reports', 'تقارير المخزون'],
                ['batches', 'calendar', 'Batches & Expiry', 'الدفعات والصلاحية', {
                    go: () => { this.navigateTo('inventory_module', 'batches'); this.fetchBatches(); }
                }]
            ]);
        }
        if (['procurement_module', 'vendors_list', 'vendor_ledger'].includes(this.view)) {
            const step = tab => ({ go: () => { if (this.view !== 'procurement_module') this.navigateTo('procurement_module'); this.procTab = tab; } });
            return list(this.view, this.view === 'procurement_module' ? this.procTab : 'vendors', [
                ['pos', 'file', 'Purchase orders', 'أوامر الشراء', step('pos')],
                ['prs', 'clipboard', 'Requisitions (PR)', 'طلبات الشراء', step('prs')],
                ['rfqs', 'tag', 'RFQs & quotes', 'عروض الأسعار', step('rfqs')],
                ['matrix', 'scale', 'Comparison matrix', 'مقارنة الأسعار', step('matrix')],
                ['rtv', 'undo', 'Purchase returns', 'مردودات المشتريات', step('rtv')],
                ['vendors', 'people', 'Vendors', 'الموردين', { go: () => this.navigateTo('vendors_list') }]
            ]);
        }
        if (this.view === 'sales_module') {
            const orders = filter => ({ go: () => { this.navigateTo('sales_module', 'orders'); this.soStatusFilter = filter; } });
            const open = this.salesTab !== 'orders' ? this.salesTab : (this.soStatusFilter === 'DRAFT' ? 'quotes' : 'orders');
            return list(this.view, open, [
                ['dashboard', 'overview', 'Sales Overview', 'نظرة عامة للمبيعات'],
                ['quotes', 'tag', 'Quotations', 'عروض الأسعار', orders('DRAFT')],
                ['orders', 'cart', 'Sales Orders', 'أوامر البيع', orders('ALL')]
            ]);
        }
        if (this.view === 'accounting_module') {
            const open = this.accountingTab === 'reports' && this.activeReportTab === 'retail_insights' ? 'retail' : this.accountingTab;
            const then = (tab, load) => ({ go: () => { this.navigateTo('accounting_module', tab); load(); } });
            return list(this.view, open, [
                ['dashboard', 'overview', 'Overview', 'لوحة المالية'],
                ['retail', 'store', 'Retail & COD Finance', 'مالية التجزئة والـ COD', { go: () => this.openFinanceReports(true), note: ar ? 'جديد' : 'NEW' }],
                ['invoices', 'receipt', 'Sales Invoices', 'فواتير المبيعات'],
                ['purchase_invoices', 'file', 'Purchase Bills', 'فواتير المشتريات'],
                ['payments', 'cash', 'Payments', 'سندات القبض والصرف'],
                ['customers', 'people', 'Customers', 'العملاء'],
                ['chart_of_accounts', 'tree', 'Accounts', 'الحسابات'],
                ['journal_entries', 'journal', 'Journal Entries', 'قيود اليومية'],
                ['general_ledger', 'ledger', 'General Ledger', 'الأستاذ العام'],
                ['reports', 'pie', 'Financial Reports', 'التقارير المالية', { go: () => this.openFinanceReports(false) }],
                ['ar_aging', 'clock', 'AR Aging', 'تقادم الديون (AR Aging)', then('ar_aging', () => this.fetchARAging())],
                ['eta_einvoice', 'contract', 'ETA E-Invoice', 'الفاتورة الإلكترونية (ETA)', then('eta_einvoice', () => this.fetchETAData())],
                ['bank_reconciliation', 'bank', 'Bank Matching', 'التسوية البنكية', then('bank_reconciliation', () => this.fetchBankReconciliation())]
            ]);
        }
        if (this.view === 'contracting_module') {
            return list(this.view, this.contractingTab, [
                ['dashboard', 'overview', 'Overview', 'لوحة المشاريع'],
                ['projects', 'building', 'Projects', 'المشاريع'],
                ['contracts', 'contract', 'Contracts', 'العقود'],
                ['cost_sheets', 'calculator', 'Cost Sheets', 'دراسات التكلفة'],
                ['fabrication', 'factory', 'Fabrication', 'أوامر التصنيع'],
                ['loading_notes', 'truck', 'Loading Notes', 'بوالص التحميل'],
                ['abstracts', 'receipt', 'Abstracts', 'المستخلصات'],
                ['checks', 'cheque', 'Checks', 'الشيكات'],
                ['custody', 'cash', 'Site Custody', 'عهد المواقع'],
                ['payment_requests', 'wallet', 'Payment Requests', 'طلبات الصرف']
            ]);
        }
        if (this.view === 'restaurant_pos_module') {
            const stock = this.canAccess('pos_recipes');
            return list(this.view, this.posTab, [
                ['cashier', 'monitor', 'Cashier Terminal', 'شاشة الكاشير'],
                ['dashboard', 'overview', 'POS Dashboard', 'لوحة المبيعات'],
                ['orders', 'history', 'Orders History', 'سجل الطلبات'],
                ['floor_layout', 'grid', 'Floors & Tables', 'الصالات والطاولات'],
                ['kitchen', 'kitchen', 'Kitchen (KDS)', 'شاشة المطبخ (KDS)'],
                stock && ['direct_move', 'moves', 'Direct Stock Move', 'الحركة المباشرة'],
                stock && ['recipes', 'layers', 'Recipes & BOM', 'الوصفات والمكونات'],
                ['settings', 'sliders', 'POS Settings', 'إعدادات نقاط البيع']
            ]);
        }
        if (this.view === 'ecommerce_module') {
            return list(this.view, this.ecommerceTab, [
                ['overview', 'overview', 'Overview', 'نظرة عامة'],
                ['channels', 'store', 'Channels & Integrations', 'القنوات والربط', { note: this.ecommerceChannels.length }],
                ['mappings', 'link', 'Product & SKU Mapping', 'ربط المنتجات والمخزون', { note: this.ecommerceMappings.length }],
                ['orders', 'cart', 'Unified Orders', 'الطلبات الموحدة', { note: this.ecommerceOrders.length }],
                ['logs', 'history', 'Sync Logs', 'سجل المزامنة']
            ]);
        }
        if (['global_config', 'org_builder', 'users'].includes(this.view)) {
            const page = view => ({ go: () => this.navigateTo(view) });
            return list(this.view, this.view, [
                ['global_config', 'sliders', 'General Settings', 'الإعدادات العامة', page('global_config')],
                ['org_builder', 'tree', 'Org Structure', 'الهيكل التنظيمي', page('org_builder')],
                ['users', 'people', 'Users', 'المستخدمين', page('users')]
            ]);
        }
        return [];
    }
};

export const submenuMethods = {
    // "Retail & COD Finance" and "Financial Reports" are the same page showing a different report
    openFinanceReports(retail) {
        this.navigateTo('accounting_module', 'reports');
        const isRetail = this.activeReportTab === 'retail_insights';
        if (retail !== isRetail) this.activeReportTab = retail ? 'retail_insights' : 'trial_balance';
        this.loadReportData();
    }
};

// One line of tabs. When they do not all fit, it slides, and an arrow shows on the side that has more.
export const RvTabs = {
    props: { items: { type: Array, required: true }, label: String },
    data: () => ({ before: false, after: false }),
    mounted() {
        this.watcher = new ResizeObserver(() => this.show('instant')); // opening the side menu narrows the line
        this.watcher.observe(this.$refs.row);
        this.show('instant');
        if (document.fonts) document.fonts.ready.then(() => this.$refs.row && this.show('instant'));
    },
    updated() { this.measure(); },
    beforeUnmount() { this.watcher.disconnect(); },
    computed: { open() { return (this.items.find(t => t.on) || {}).key; }, names() { return this.items.map(t => t.key).join(); } },
    watch: {
        names() { this.$nextTick(() => this.show('instant')); },
        open() { this.$nextTick(() => this.show('smooth')); }
    },
    methods: {
        measure() {
            const row = this.$refs.row;
            const at = Math.abs(row.scrollLeft), rest = row.scrollWidth - row.clientWidth;
            this.before = at > 2;
            this.after = rest - at > 2;
        },
        // Bring the open tab to the middle of the line
        show(behavior) {
            const row = this.$refs.row, tab = row.querySelector('[aria-current]');
            if (tab) {
                const a = row.getBoundingClientRect(), b = tab.getBoundingClientRect();
                this.slide(b.left + b.width / 2 - a.left - a.width / 2, behavior);
            }
            this.measure();
        },
        slide(left, behavior = 'smooth') {
            const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            this.$refs.row.scrollBy({ left, behavior: calm ? 'instant' : behavior });
        },
        step(way) {
            const rtl = getComputedStyle(this.$refs.row).direction === 'rtl' ? -1 : 1;
            this.slide(way * rtl * this.$refs.row.clientWidth * 0.7);
        }
    },
    render() {
        // The arrows are for the mouse. The keyboard and screen readers go through the tabs themselves.
        const arrow = (side, way) => h('button', { type: 'button', class: ['rv-tabs-more', 'is-' + side, this[side] && 'is-on'], tabindex: -1, 'aria-hidden': 'true', onClick: () => this.step(way) }, [icon(side)]);
        return h('nav', { class: 'rv-tabs brand-surface', 'aria-label': this.label }, [
            h('div', { ref: 'row', class: 'rv-tabs-row', onScrollPassive: this.measure }, this.items.map(t =>
                h('button', { key: t.key, type: 'button', class: ['rv-tab', t.on && 'is-on'], 'aria-current': t.on ? 'page' : null, onClick: t.go }, [
                    icon(t.icon), h('span', t.label), t.note === undefined ? null : h('b', { class: 'rv-tab-note' }, String(t.note))
                ])
            )),
            arrow('before', -1), arrow('after', 1)
        ]);
    }
};
