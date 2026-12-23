// Redivio Procurement (RPMS) Module Methods

export const procurementMethods = {
    addPOLine() {
        if (!this.forms.po.lines) this.forms.po.lines = [];
        this.forms.po.lines.push({ material: '', uom: 'Unit', quantity: 1, unit_price: 0, discount_rate: 0, tax_rate: 14 });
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
            line.tax_rate = mat.tax_rate !== undefined ? mat.tax_rate : 14;
        }
    },

    // --- Sales Order Line Management & Odoo Calculations ---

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
};
