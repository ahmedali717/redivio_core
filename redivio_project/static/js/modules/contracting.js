// Redivio Contracting & Construction Module Methods

export const contractingMethods = {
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
            if (res.ok) this.projects = await res.json();
        } catch (e) { console.error("fetchProjects error:", e); }
    },

    async fetchJobContracts() {
        if (!this.activeOpcoId) return;
        try {
            const res = await fetch(`/api/contracting/contracts/?opco=${this.activeOpcoId}`);
            if (res.ok) this.jobContracts = await res.json();
        } catch (e) { console.error("fetchJobContracts error:", e); }
    },

    async fetchCostSheets() {
        if (!this.activeOpcoId) return;
        try {
            const res = await fetch(`/api/contracting/cost-sheets/?opco=${this.activeOpcoId}`);
            if (res.ok) this.costSheets = await res.json();
        } catch (e) { console.error("fetchCostSheets error:", e); }
    },

    async fetchAbstracts() {
        if (!this.activeOpcoId) return;
        try {
            const res = await fetch(`/api/contracting/abstracts/?opco=${this.activeOpcoId}`);
            if (res.ok) this.contractAbstracts = await res.json();
        } catch (e) { console.error("fetchAbstracts error:", e); }
    },

    async fetchCheckTransactions() {
        if (!this.activeOpcoId) return;
        try {
            const res = await fetch(`/api/contracting/checks/?opco=${this.activeOpcoId}`);
            if (res.ok) this.checkTransactions = await res.json();
        } catch (e) { console.error("fetchCheckTransactions error:", e); }
    },

    async fetchSiteCustodies() {
        if (!this.activeOpcoId) return;
        try {
            const res = await fetch(`/api/contracting/custodies/?opco=${this.activeOpcoId}`);
            if (res.ok) this.siteCustodies = await res.json();
        } catch (e) { console.error("fetchSiteCustodies error:", e); }
    },

    async fetchPaymentRequests() {
        if (!this.activeOpcoId) return;
        try {
            const res = await fetch(`/api/contracting/payment-requests/?opco=${this.activeOpcoId}`);
            if (res.ok) this.paymentRequests = await res.json();
        } catch (e) { console.error("fetchPaymentRequests error:", e); }
    },

    async fetchContractingStats() {
        if (!this.activeOpcoId) return;
        try {
            const res = await fetch(`/api/contracting/dashboard-stats/?opco=${this.activeOpcoId}`);
            if (res.ok) this.contractingStats = await res.json();
        } catch (e) { console.error("fetchContractingStats error:", e); }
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
            const res = await this.apiFetch(`/api/contracting/checks/${checkId}/`, {
                method: 'PATCH',
                json: { status: newStatus, action_date: new Date().toISOString().substring(0, 10) }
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
            const res = await this.apiFetch(`/api/contracting/payment-requests/${reqId}/`, {
                method: 'PATCH',
                json: { status: 'APPROVED', approved_by: this.user.name || 'Manager' }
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
            const res = await this.apiFetch(`/api/contracting/custodies/${custodyId}/`, {
                method: 'PATCH',
                json: { status: 'SETTLED', settled_date: new Date().toISOString().substring(0, 10) }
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

    async fetchFabricationOrders() {
        if (!this.activeOpcoId) return;
        try {
            const res = await fetch(`/api/contracting/fabrication-orders/?opco=${this.activeOpcoId}`);
            if (res.ok) this.fabricationOrders = await res.json();
        } catch (e) { console.error("fetchFabricationOrders error:", e); }
    },

    async fetchManufacturingOrders() {
        if (!this.activeOpcoId) return;
        try {
            const res = await fetch(`/api/contracting/manufacturing-orders/?opco=${this.activeOpcoId}`);
            if (res.ok) this.manufacturingOrders = await res.json();
        } catch (e) { console.error("fetchManufacturingOrders error:", e); }
    },

    async updateFabricationStatus(orderId, newStatus) {
        try {
            this.loading = true;
            const res = await this.apiFetch(`/api/contracting/fabrication-orders/${orderId}/`, {
                method: 'PATCH',
                json: {
                    status: newStatus,
                    progress_percent: newStatus === 'READY' ? 100 : (newStatus === 'IN_PRODUCTION' ? 50 : (newStatus === 'APPROVED' ? 25 : 0))
                }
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
            const res = await this.apiFetch(`/api/contracting/manufacturing-orders/${moId}/`, {
                method: 'PATCH',
                json: {
                    status: 'COMPLETED',
                    produced_qty: plannedQty,
                    actual_completion_date: new Date().toISOString().substring(0, 10)
                }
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

    async fetchLoadingNotes() {
        if (!this.activeOpcoId) return;
        try {
            const res = await fetch(`/api/contracting/loading-notes/?opco=${this.activeOpcoId}`);
            if (res.ok) this.loadingNotes = await res.json();
        } catch (e) { console.error("fetchLoadingNotes error:", e); }
    },

    async updateLoadingStatus(noteId, newStatus) {
        try {
            this.loading = true;
            const payload = { status: newStatus };
            if (newStatus === 'DELIVERED') {
                payload.actual_arrival_date = new Date().toISOString().substring(0, 10);
            }
            const res = await this.apiFetch(`/api/contracting/loading-notes/${noteId}/`, {
                method: 'PATCH',
                json: payload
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
            vehicle_type: this.isArabic ? 'تريلا نقل ثقيل / جامبو' : 'Heavy Truck / Jumbo',
            driver_name: '',
            driver_phone: '',
            driver_national_id: '',
            supervisor_name: fabricationOrder.responsible_engineer || '',
            destination_site: fabricationOrder.project_name || '',
            total_packages_count: Math.max(1, parseInt(fabricationOrder.total_qty || 1)),
            dispatch_date: new Date().toISOString().substring(0, 10),
            status: 'LOADED',
            notes: this.isArabic
                ? `إذن تحميل صادر عن أمر التصنيع ${fabricationOrder.order_number}`
                : `Loading note for fabrication order ${fabricationOrder.order_number}`
        };
        this.modalType = 'contracting_loading_note';
        this.showModal = true;
    },

    printLoadingNote(note) {
        const ar = this.isArabic;
        const printContent = `
            <div dir="${ar ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; padding: 20px;">
                <div style="border-bottom: 2px solid #3360BC; padding-bottom: 10px; margin-bottom: 20px;">
                    <h2 style="color: #1E3A8A; margin: 0;">${ar ? 'إذن تحميل وتسيير شاحنة للموقع' : 'Loading Note & Gate Pass'}</h2>
                    <p style="margin: 5px 0; color: #6b7280;">${ar ? 'رقم الإذن:' : 'Note #:'} <strong>${note.note_number}</strong> | ${ar ? 'التاريخ:' : 'Date:'} ${note.dispatch_date}</p>
                </div>
                <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px;">
                    <tr>
                        <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>${ar ? 'المشروع:' : 'Project:'}</strong> ${note.project_name}</td>
                        <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>${ar ? 'موقع الإنزال:' : 'Destination:'}</strong> ${note.destination_site || (ar ? 'الموقع الإنشائي' : 'Site')}</td>
                    </tr>
                    <tr>
                        <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>${ar ? 'رقم لوحة الشاحنة:' : 'Vehicle Plate:'}</strong> ${note.vehicle_plate}</td>
                        <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>${ar ? 'نوع الشاحنة:' : 'Vehicle Type:'}</strong> ${note.vehicle_type || ''}</td>
                    </tr>
                    <tr>
                        <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>${ar ? 'اسم السائق:' : 'Driver:'}</strong> ${note.driver_name}</td>
                        <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>${ar ? 'جوال السائق:' : 'Phone:'}</strong> ${note.driver_phone}</td>
                    </tr>
                    <tr>
                        <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>${ar ? 'عدد الطرود:' : 'Packages:'}</strong> ${note.total_packages_count || 1}</td>
                        <td style="padding: 8px; border: 1px solid #e5e7eb;"><strong>${ar ? 'أمر التصنيع:' : 'Fabrication Order:'}</strong> ${note.fabrication_order_number || '-'}</td>
                    </tr>
                </table>
                <div style="margin-top: 40px; display: flex; justify-content: space-between;">
                    <div>${ar ? 'توقيع مسؤول التحميل:' : 'Loading Officer:'} .....................</div>
                    <div>${ar ? 'توقيع السائق:' : 'Driver Signature:'} .....................</div>
                    <div>${ar ? 'توقيع مهندس الموقع:' : 'Site Engineer:'} .....................</div>
                </div>
            </div>
        `;
        const printWindow = window.open('', '_blank');
        if (printWindow) {
            printWindow.document.write(printContent);
            printWindow.document.close();
            printWindow.focus();
            setTimeout(() => { printWindow.print(); }, 300);
        }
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
};
