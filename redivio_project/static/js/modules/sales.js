// Redivio Sales & CRM (RCMS) Module Methods

export const salesMethods = {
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
        const soNum = so.so_number || `#${so.id}`;
        const confirmMsg = this.isArabic
            ? `هل تريد إصدار فاتورة مبيعات لأمر البيع ${soNum}؟`
            : `Generate sales invoice for Sales Order ${soNum}?`;
        if (!confirm(confirmMsg)) return;
        this.showToast(this.isArabic ? "جاري إصدار الفاتورة..." : "Generating invoice...", "info");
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
                const invNo = data.invoice_number || '';
                const successMsg = this.isArabic
                    ? (invNo ? `تم إصدار الفاتورة ${invNo} بنجاح` : "تم إصدار الفاتورة بنجاح")
                    : (invNo ? `Invoice ${invNo} generated successfully` : "Invoice generated successfully");
                this.showToast(successMsg, "success");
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

    startDelivery(so) {
        const soId = (so && typeof so === 'object') ? so.id : so;
        if (soId && typeof this.openDeliveryModal === 'function') {
            return this.openDeliveryModal(soId);
        }
        this.view = 'inventory_module';
        this.inventoryTab = 'item_ledger';
        this.activeOperation = 'so_delivery';
        if (typeof this.fetchPendingSOs === 'function') this.fetchPendingSOs();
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
    }
};
