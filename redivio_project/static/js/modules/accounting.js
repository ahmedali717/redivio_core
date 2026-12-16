// Redivio Accounting & Finance (RAMS) Module Methods

export const accountingMethods = {
    async fetchAccountingData() {
        try {
            await Promise.all([
                this.fetchAccounts(),
                this.fetchJournalEntries(),
                this.fetchGLEntries(),
                this.fetchPurchaseInvoices(),
                this.fetchPaymentEntries(),
                this.fetchSalesInvoices(),
                this.fetchCostCenters(),
                this.fetchRetailInsights(),
                this.fetchFinanceHub()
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
        } else if (this.activeReportTab === 'retail_insights') {
            await this.fetchRetailInsights();
        }
    },

    async fetchRetailInsights() {
        try {
            this.loading = true;
            const params = new URLSearchParams();
            if (this.activeOpcoId) params.append('opco', this.activeOpcoId);
            if (this.reportFilters && this.reportFilters.from_date) params.append('from_date', this.reportFilters.from_date);
            if (this.reportFilters && this.reportFilters.to_date) params.append('to_date', this.reportFilters.to_date);

            const res = await fetch(`/api/accounting/reports/retail-ecommerce-insights/?${params.toString()}`);
            if (res.ok) {
                this.accountingReports.retailInsights = await res.json();
            } else {
                const err = await res.json().catch(() => ({}));
                this.showToast(err.error || (this.isArabic ? `فشل تحميل المؤشرات المالية (${res.status})` : `Failed to load Financial KPIs (${res.status})`), 'error');
            }
        } catch (e) {
            console.error("fetchRetailInsights error:", e);
        } finally {
            this.loading = false;
        }
    },

    async settleCodOrder(orderId) {
        if (!orderId || this.settlingCodId) return;
        this.settlingCodId = orderId;
        const csrftoken = this.getCookie('csrftoken');
        try {
            const res = await fetch('/api/accounting/reports/settle-cod/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': csrftoken
                },
                body: JSON.stringify({
                    order_id: orderId,
                    opco_id: this.activeOpcoId || null
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                this.showToast(data.message || (this.isArabic ? 'تمت تسوية الطلب وترحيل القيد بنجاح' : 'Order settled and posted to GL'), 'success');
                await this.fetchRetailInsights();
                await this.fetchAccounts();
                await this.fetchGLEntries();
            } else {
                this.showToast(data.error || (this.isArabic ? 'فشل تسوية الطلب' : 'Settlement failed'), 'error');
            }
        } catch (e) {
            console.error("settleCodOrder error:", e);
            this.showToast(this.isArabic ? 'خطأ في الاتصال' : 'Network error', 'error');
        } finally {
            this.settlingCodId = null;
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

    async fetchFinanceHub(periodOverride = null) {
        try {
            if (periodOverride) this.financeHubPeriod = periodOverride;
            const params = new URLSearchParams();
            if (this.activeOpcoId) params.append('opco', this.activeOpcoId);
            if (this.financeHubPeriod) params.append('period', this.financeHubPeriod);
            const res = await fetch(`/api/accounting/reports/finance-hub/?${params.toString()}`);
            if (res.ok) {
                this.financeHub = await res.json();
            }
        } catch (e) {
            console.error("fetchFinanceHub error:", e);
        }
    },

    openQuickTxModal(txType = 'EXPENSE', presetTreasuryId = null) {
        const treasuries = (this.financeHub && this.financeHub.treasury && this.financeHub.treasury.accounts) || [];
        const expenses = (this.financeHub && this.financeHub.expense_accounts) || [];
        const incomes = (this.financeHub && this.financeHub.income_accounts) || [];

        const defaultTreasury = presetTreasuryId || (treasuries[0] ? treasuries[0].id : '');
        let defaultCounter = '';
        if (txType === 'EXPENSE' && expenses.length) {
            const opExp = expenses.find(e => e.account_type !== 'COST_OF_GOODS_SOLD') || expenses[0];
            defaultCounter = opExp ? opExp.id : '';
        } else if (txType === 'RECEIVE' && incomes.length) {
            defaultCounter = incomes[0].id;
        } else if (txType === 'TRANSFER' && treasuries.length > 1) {
            const other = treasuries.find(t => t.id !== defaultTreasury);
            defaultCounter = other ? other.id : '';
        } else if (txType === 'CUSTODY_SETTLE' && expenses.length) {
            const opExp = expenses.find(e => e.account_type !== 'COST_OF_GOODS_SOLD') || expenses[0];
            defaultCounter = opExp ? opExp.id : '';
        }

        this.quickTxModal = {
            show: true,
            tx_type: txType,
            amount: '',
            treasury_account_id: defaultTreasury,
            counter_account_id: defaultCounter,
            party_name: '',
            description: '',
            date: new Date().toISOString().split('T')[0]
        };
    },

    async submitQuickTx() {
        if (this.savingQuickTx) return;
        const amt = parseFloat(this.quickTxModal.amount);
        if (!amt || amt <= 0) {
            this.showToast(this.isArabic ? 'يرجى إدخال مبلغ صحيح أكبر من صفر' : 'Please enter a valid amount', 'warning');
            return;
        }
        this.savingQuickTx = true;
        const csrftoken = this.getCookie('csrftoken');
        try {
            const res = await fetch('/api/accounting/reports/quick-transaction/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrftoken },
                body: JSON.stringify({
                    opco_id: this.activeOpcoId || null,
                    tx_type: this.quickTxModal.tx_type,
                    amount: amt,
                    treasury_account_id: this.quickTxModal.treasury_account_id || null,
                    counter_account_id: this.quickTxModal.counter_account_id || null,
                    party_name: this.quickTxModal.party_name || '',
                    description: this.quickTxModal.description || '',
                    date: this.quickTxModal.date
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                this.quickTxModal.show = false;
                this.showToast(data.message || (this.isArabic ? 'تم تسجيل الحركة وترحيلها بنجاح' : 'Transaction posted successfully'), 'success');
                await Promise.all([
                    this.fetchFinanceHub(),
                    this.fetchAccounts(),
                    this.fetchGLEntries(),
                    this.fetchJournalEntries(),
                    this.fetchRetailInsights()
                ]);
            } else {
                this.showToast(data.error || (this.isArabic ? 'فشل تسجيل الحركة' : 'Failed to post transaction'), 'error');
            }
        } catch (e) {
            console.error("submitQuickTx error:", e);
            this.showToast(this.isArabic ? 'خطأ في الاتصال' : 'Network error', 'error');
        } finally {
            this.savingQuickTx = false;
        }
    },

    openAddTreasuryModal() {
        this.treasuryModal = {
            show: true,
            name: '',
            treasury_type: 'CASH',
            opening_balance: ''
        };
    },

    async submitCreateTreasury() {
        if (this.savingQuickTx) return;
        if (!this.treasuryModal.name || !this.treasuryModal.name.trim()) {
            this.showToast(this.isArabic ? 'يرجى إدخال اسم الخزينة أو البنك' : 'Please enter a safe or bank name', 'warning');
            return;
        }
        this.savingQuickTx = true;
        const csrftoken = this.getCookie('csrftoken');
        try {
            const res = await fetch('/api/accounting/reports/create-treasury/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': csrftoken },
                body: JSON.stringify({
                    opco_id: this.activeOpcoId || null,
                    name: this.treasuryModal.name.trim(),
                    treasury_type: this.treasuryModal.treasury_type,
                    opening_balance: parseFloat(this.treasuryModal.opening_balance) || 0
                })
            });
            const data = await res.json().catch(() => ({}));
            if (res.ok) {
                this.treasuryModal.show = false;
                this.showToast(data.message || (this.isArabic ? 'تمت إضافة الخزينة / البنك بنجاح' : 'Treasury account added'), 'success');
                await Promise.all([this.fetchFinanceHub(), this.fetchAccounts()]);
            } else {
                this.showToast(data.error || (this.isArabic ? 'فشل إضافة الحساب' : 'Failed to create account'), 'error');
            }
        } catch (e) {
            console.error("submitCreateTreasury error:", e);
            this.showToast(this.isArabic ? 'خطأ في الاتصال' : 'Network error', 'error');
        } finally {
            this.savingQuickTx = false;
        }
    },

    toggleFinanceSection(key) {
        this.financeSections = {
            ...this.financeSections,
            [key]: !this.financeSections[key]
        };
        try { localStorage.setItem('redivio_finance_sections', JSON.stringify(this.financeSections)); } catch (e) {}
    },

    areAllFinanceSectionsOpen() {
        const s = this.financeSections || {};
        return !!(s.treasury && s.pnl && s.activity && s.retail);
    },

    toggleAllFinanceSections() {
        const nextVal = !this.areAllFinanceSectionsOpen();
        this.financeSections = {
            quickActions: true,
            treasury: nextVal,
            pnl: nextVal,
            activity: nextVal,
            retail: nextVal
        };
        try { localStorage.setItem('redivio_finance_sections', JSON.stringify(this.financeSections)); } catch (e) {}
    },

    toggleTreasuryHideZero() {
        this.treasuryHideZero = !this.treasuryHideZero;
        try { localStorage.setItem('redivio_treasury_hide_zero', String(this.treasuryHideZero)); } catch (e) {}
    },

    toggleFinancePrivacy() {
        this.financePrivacyMode = !this.financePrivacyMode;
        try { localStorage.setItem('redivio_finance_privacy', String(this.financePrivacyMode)); } catch (e) {}
    },

    maskAmt(val) {
        if (this.financePrivacyMode) return '••••••';
        return this.formatNumber(val);
    },

    getVisibleTreasuryAccounts() {
        const list = (this.financeHub && this.financeHub.treasury && this.financeHub.treasury.accounts) || [];
        if (!this.treasuryHideZero) return list;
        return list.filter(t => Math.abs(Number(t.balance || 0)) > 0.001);
    },

    printCurrentReport() {
        window.print();
    }
};
