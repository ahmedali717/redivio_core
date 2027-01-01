// Redivio Core Status & Number Formatters

export const formatterMethods = {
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

    getStatusClass(status) {
        const classes = {
            'DRAFT': 'bg-slate-50 text-slate-500 border-slate-200',
            'CONFIRMED': 'bg-blue-50 text-blue-600 border-blue-200',
            'DELIVERED': 'bg-emerald-50 text-emerald-600 border-emerald-200',
            'SHIPPED': 'bg-indigo-50 text-indigo-600 border-indigo-200',
            'UNPAID': 'bg-amber-50 text-amber-600 border-amber-200',
            'PAID': 'bg-emerald-50 text-emerald-600 border-emerald-200',
            'PARTIAL': 'bg-amber-50 text-amber-600 border-amber-200',
            'CANCELLED': 'bg-slate-50 text-slate-500 border-slate-200'
        };
        return classes[status] || 'bg-slate-50 text-slate-400 border-slate-200';
    },

    formatNumber(num) {
        return parseFloat(num || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }
};
