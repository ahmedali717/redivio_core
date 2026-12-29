import datetime
import decimal
from django.db import models
from django.apps import apps
from django.conf import settings

class Vendor(models.Model):
    """ موديل الموردين """
    VENDOR_TYPE_CHOICES = [
        ('COMPANY', 'شركة / مؤسسة'),
        ('INDIVIDUAL', 'فرد / مورد مستقل'),
    ]
    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    code = models.CharField(max_length=50)
    name = models.CharField(max_length=200)
    vendor_type = models.CharField(max_length=20, choices=VENDOR_TYPE_CHOICES, default='COMPANY', verbose_name="نوع المورد")
    vendor_group = models.CharField(max_length=100, default='Local', blank=True, null=True, verbose_name="مجموعة الموردين")
    country = models.CharField(max_length=100, default='Egypt', blank=True, null=True, verbose_name="الدولة")
    city = models.CharField(max_length=100, blank=True, null=True, verbose_name="المدينة")
    tax_id = models.CharField(max_length=50, blank=True, null=True, verbose_name="الرقم الضريبي")
    email = models.EmailField(blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True, null=True)
    contact_name = models.CharField(max_length=150, blank=True, null=True, verbose_name="اسم الشخص المسؤول")
    website = models.URLField(blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    credit_limit = models.DecimalField(max_digits=15, decimal_places=2, default=0, verbose_name="الحد الائتماني")
    payment_terms = models.CharField(max_length=50, default='NET 30', blank=True, null=True, verbose_name="شروط السداد")
    currency = models.CharField(max_length=10, default='EGP', blank=True, null=True, verbose_name="عملة التعامل")
    balance = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    extra_data = models.JSONField(default=dict, blank=True, verbose_name="حقول مخصصة (Custom Fields)")

    class Meta:
        unique_together = ('opco', 'code')

    def __str__(self):
        return f"{self.code} - {self.name}"


class PurchaseRequisition(models.Model):
    """ طلب شراء داخلي (PR - Purchase Requisition) """
    STATUS_CHOICES = [
        ('DRAFT', 'مسودة'),
        ('SUBMITTED', 'مقدم للمراجعة'),
        ('APPROVED', 'معتمد'),
        ('REJECTED', 'مرفوض'),
        ('CONVERTED', 'تم تحويله لطلب أسعار / أمر توريد'),
        ('CANCELLED', 'ملغى'),
    ]
    
    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    requisition_number = models.CharField(max_length=50, unique=True, blank=True)
    plant = models.ForeignKey('wms.Plant', on_delete=models.SET_NULL, null=True, blank=True)
    requested_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)
    date = models.DateField(auto_now_add=True)
    required_date = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='DRAFT')
    notes = models.TextField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def save(self, *args, **kwargs):
        if not self.requisition_number:
            year = datetime.date.today().year
            last_pr = PurchaseRequisition.objects.filter(requisition_number__contains=f'PR-{year}').order_by('id').last()
            new_no = (int(last_pr.requisition_number.split('-')[-1]) + 1) if last_pr else 1
            self.requisition_number = f"PR-{year}-{new_no:04d}"
        super().save(*args, **kwargs)

    def __str__(self):
        return self.requisition_number


class PurchaseRequisitionLine(models.Model):
    """ سطور طلب الشراء """
    requisition = models.ForeignKey(PurchaseRequisition, related_name='lines', on_delete=models.CASCADE)
    material = models.ForeignKey('item_master.Material', on_delete=models.CASCADE)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    notes = models.CharField(max_length=255, blank=True, null=True)

    def __str__(self):
        return f"{self.requisition.requisition_number} - {self.material.name}"


class RequestForQuotation(models.Model):
    """ طلب عروض أسعار للموردين (RFQ - Request For Quotation) """
    STATUS_CHOICES = [
        ('DRAFT', 'مسودة'),
        ('SENT', 'مرسل للموردين'),
        ('RESPONSES_RECEIVED', 'تم تلقي عروض الأسعار'),
        ('CLOSED', 'مغلق'),
        ('CANCELLED', 'ملغى'),
    ]

    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    rfq_number = models.CharField(max_length=50, unique=True, blank=True)
    pr = models.ForeignKey(PurchaseRequisition, on_delete=models.SET_NULL, null=True, blank=True, related_name='rfqs')
    date = models.DateField(auto_now_add=True)
    deadline = models.DateField(null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='DRAFT')
    notes = models.TextField(blank=True, null=True)
    vendors = models.ManyToManyField(Vendor, related_name='rfqs', blank=True)
    portal_token = models.CharField(max_length=64, blank=True, null=True, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def save(self, *args, **kwargs):
        if not self.rfq_number:
            year = datetime.date.today().year
            last_rfq = RequestForQuotation.objects.filter(rfq_number__contains=f'RFQ-{year}').order_by('id').last()
            new_no = (int(last_rfq.rfq_number.split('-')[-1]) + 1) if last_rfq else 1
            self.rfq_number = f"RFQ-{year}-{new_no:04d}"
        if not self.portal_token:
            import secrets
            self.portal_token = secrets.token_urlsafe(16)
        super().save(*args, **kwargs)

    def __str__(self):
        return self.rfq_number


class RFQLine(models.Model):
    rfq = models.ForeignKey(RequestForQuotation, related_name='lines', on_delete=models.CASCADE)
    material = models.ForeignKey('item_master.Material', on_delete=models.CASCADE)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    target_price = models.DecimalField(max_digits=12, decimal_places=2, default=0, blank=True)

    def __str__(self):
        return f"{self.rfq.rfq_number} - {self.material.name}"


class SupplierQuotation(models.Model):
    """ عرض سعر مسجل من مورد (Supplier Quotation / Offer) """
    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    quotation_number = models.CharField(max_length=50, unique=True, blank=True)
    rfq = models.ForeignKey(RequestForQuotation, related_name='supplier_quotations', on_delete=models.CASCADE)
    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name='quotations')
    date = models.DateField(auto_now_add=True)
    valid_until = models.DateField(null=True, blank=True)
    delivery_lead_time_days = models.IntegerField(default=1)
    payment_terms = models.CharField(max_length=100, default="CASH")
    notes = models.TextField(blank=True, null=True)
    attachment = models.FileField(upload_to='procurement/quotations/', null=True, blank=True)
    total_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)

    def save(self, *args, **kwargs):
        if not self.quotation_number:
            year = datetime.date.today().year
            last_sq = SupplierQuotation.objects.filter(quotation_number__contains=f'SQ-{year}').order_by('id').last()
            new_no = (int(last_sq.quotation_number.split('-')[-1]) + 1) if last_sq else 1
            self.quotation_number = f"SQ-{year}-{new_no:04d}"
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.quotation_number} ({self.vendor.name})"


class SupplierQuotationLine(models.Model):
    quotation = models.ForeignKey(SupplierQuotation, related_name='lines', on_delete=models.CASCADE)
    material = models.ForeignKey('item_master.Material', on_delete=models.CASCADE)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    discount_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=14)
    line_total = models.DecimalField(max_digits=15, decimal_places=2, default=0)

    def save(self, *args, **kwargs):
        subtotal = self.quantity * self.unit_price * (1 - (self.discount_rate / 100))
        self.line_total = subtotal * (1 + (self.tax_rate / 100))
        super().save(*args, **kwargs)


class QuotationComparison(models.Model):
    """ مصفوفة مقارنة عروض الأسعار واختيار العرض الفائز """
    STATUS_CHOICES = [
        ('DRAFT', 'تحت المقارنة'),
        ('APPROVED', 'تم الاعتماد واختيار المورد'),
        ('PO_GENERATED', 'تم إنشاء امر التوريد'),
    ]

    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    comparison_number = models.CharField(max_length=50, unique=True, blank=True)
    rfq = models.ForeignKey(RequestForQuotation, on_delete=models.CASCADE, related_name='comparisons')
    date = models.DateField(auto_now_add=True)
    winning_vendor = models.ForeignKey(Vendor, on_delete=models.SET_NULL, null=True, blank=True)
    winning_quotation = models.ForeignKey(SupplierQuotation, on_delete=models.SET_NULL, null=True, blank=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='DRAFT')
    notes = models.TextField(blank=True, null=True)

    def save(self, *args, **kwargs):
        if not self.comparison_number:
            year = datetime.date.today().year
            last_comp = QuotationComparison.objects.filter(comparison_number__contains=f'COMP-{year}').order_by('id').last()
            new_no = (int(last_comp.comparison_number.split('-')[-1]) + 1) if last_comp else 1
            self.comparison_number = f"COMP-{year}-{new_no:04d}"
        super().save(*args, **kwargs)

    def generate_purchase_order(self):
        """ تحويل المقارنة المعتمدة إلى أمر توريد تلقائياً (ERP-121) """
        if self.status == 'PO_GENERATED' or PurchaseOrder.objects.filter(comparison=self).exists():
            raise ValueError("A Purchase Order has already been generated from this quotation comparison.")
        if not self.winning_quotation:
            raise ValueError("No winning quotation selected.")
        
        po = PurchaseOrder.objects.create(
            opco=self.opco,
            vendor=self.winning_vendor or self.winning_quotation.vendor,
            rfq=self.rfq,
            comparison=self,
            status='APPROVED',
            extra_data={'generated_from': self.comparison_number}
        )
        
        for q_line in self.winning_quotation.lines.all():
            PurchaseOrderLine.objects.create(
                po=po,
                material=q_line.material,
                quantity=q_line.quantity,
                unit_price=q_line.unit_price,
                discount_rate=getattr(q_line, 'discount_rate', 0) or 0,
                tax_rate=getattr(q_line, 'tax_rate', 14) if getattr(q_line, 'tax_rate', None) is not None else 14,
            )
        po.calculate_totals()
            
        self.status = 'PO_GENERATED'
        self.save()
        return po

    def __str__(self):
        return self.comparison_number


class PurchaseOrder(models.Model):
    STATUS_CHOICES = [
        ('DRAFT', 'مسودة (Draft)'),
        ('CONFIRMED', 'مؤكد من المشتري (Confirmed)'),
        ('RELEASED', 'معتمد ومطلق (Released)'),
        ('APPROVED', 'معتمد (Approved)'),
        ('PARTIAL_RECEIVED', 'استلام جزئي'),
        ('RECEIVED', 'تم الاستلام بالكامل'),
        ('CANCELLED', 'ملغى')
    ]
    
    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    po_number = models.CharField(max_length=50, blank=True)
    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name='purchase_orders')
    pr = models.ForeignKey(PurchaseRequisition, on_delete=models.SET_NULL, null=True, blank=True, related_name='purchase_orders')
    rfq = models.ForeignKey(RequestForQuotation, on_delete=models.SET_NULL, null=True, blank=True, related_name='purchase_orders')
    comparison = models.ForeignKey(QuotationComparison, on_delete=models.SET_NULL, null=True, blank=True, related_name='purchase_orders')
    date = models.DateField(auto_now_add=True)
    expected_delivery_date = models.DateField(null=True, blank=True, verbose_name="تاريخ الاستلام المتوقع")
    currency = models.CharField(max_length=10, default='EGP', blank=True, null=True, verbose_name="العملة")
    exchange_rate = models.DecimalField(max_digits=10, decimal_places=4, default=1.0, verbose_name="سعر الصرف")
    payment_terms = models.CharField(max_length=50, default='NET 30', blank=True, null=True, verbose_name="شروط السداد")
    shipping_terms = models.CharField(max_length=100, blank=True, null=True, verbose_name="شروط الشحن والتسليم")
    shipping_address = models.TextField(blank=True, null=True, verbose_name="عنوان مستودع الاستلام")
    billing_address = models.TextField(blank=True, null=True, verbose_name="عنوان الفاتورة")
    status = models.CharField(max_length=25, choices=STATUS_CHOICES, default='DRAFT')
    
    # Financials (ERPNext Style Subtotal, Discounts, Net & Tax)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0, verbose_name="نسبة الخصم %")
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0, verbose_name="مبلغ الخصم")
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=14.0, verbose_name="نسبة الضريبة %")
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    grand_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    terms_and_conditions = models.TextField(blank=True, null=True, verbose_name="الشروط والأحكام")
    notes = models.TextField(blank=True, null=True)
    extra_data = models.JSONField(default=dict, blank=True, null=True, verbose_name="حقول مخصصة (Custom Fields)")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ('opco', 'po_number')

    def save(self, *args, **kwargs):
        if not self.po_number or (self.po_number.startswith('PO-') and len(self.po_number) > 13 and self.po_number[3:5].isdigit()):
            year = datetime.date.today().year
            # ERP-105: Scope PO numbering strictly per company (OpCo)
            qs = PurchaseOrder.objects.filter(po_number__startswith=f'PO-{year}-')
            if self.opco_id:
                qs = qs.filter(opco_id=self.opco_id)
            last_po = qs.order_by('id').last()
            if last_po and last_po.po_number:
                try:
                    new_no = int(last_po.po_number.split('-')[-1]) + 1
                except (ValueError, IndexError):
                    new_no = qs.count() + 1
            else:
                new_no = 1
            candidate = f"PO-{year}-{new_no:04d}"
            while qs.filter(po_number=candidate).exclude(pk=self.pk).exists():
                new_no += 1
                candidate = f"PO-{year}-{new_no:04d}"
            self.po_number = candidate
        super().save(*args, **kwargs)

    @property
    def total_amount(self):
        calculated = sum(line.quantity * line.unit_price for line in self.lines.all())
        return self.grand_total if self.grand_total > 0 else calculated

    def calculate_totals(self):
        lines = list(self.lines.all())
        line_subtotals = sum((line.quantity * line.unit_price for line in lines), decimal.Decimal('0.00'))
        line_discounts = sum((line.discount_amount for line in lines), decimal.Decimal('0.00'))
        self.subtotal = line_subtotals
        disc_rate = decimal.Decimal(str(self.discount_rate or 0))
        order_discount = decimal.Decimal('0.00')
        if disc_rate > 0:
            order_discount = (self.subtotal * (disc_rate / decimal.Decimal(100))).quantize(decimal.Decimal('0.01'))
        self.discount_amount = line_discounts + order_discount
        net = max(decimal.Decimal('0.00'), self.subtotal - self.discount_amount)
        # ERP-159: Calculate VAT AFTER order-level discount (scale line taxes proportionally by order discount factor)
        raw_line_tax = sum((line.tax_amount for line in lines), decimal.Decimal('0.00'))
        if disc_rate > 0 and self.subtotal > 0:
            factor = max(decimal.Decimal('0.00'), decimal.Decimal('1.00') - (order_discount / self.subtotal))
            self.tax_amount = (raw_line_tax * factor).quantize(decimal.Decimal('0.01'))
        else:
            self.tax_amount = raw_line_tax
        self.grand_total = (net + self.tax_amount).quantize(decimal.Decimal('0.01'))
        self.save()

    def __str__(self):
        return self.po_number


    def receive_items(self, target_bin, items_data=None):
        """ 
        استلام البضاعة وزيادة رصيد المخزون في الرف المحدد.
        items_data format: [{'line_id': 1, 'qty': 10}, ...]
        """
        if self.status in ['DRAFT', 'CANCELLED']:
            raise ValueError(f"Cannot receive stock for PO {self.po_number} with status '{self.status}'. Please approve the PO first.")
        if self.status == 'RECEIVED': 
            return
        
        StockMove = apps.get_model('wms', 'StockMove')
        
        receipt = StockReceipt.objects.create(
            opco=self.opco,
            po=self
        )

        all_received = True
        
        for line in self.lines.all():
            qty_to_receive = line.remaining_quantity
            if items_data:
                item_spec = next((item for item in items_data if item.get('line_id') == line.id), None)
                if item_spec:
                    qty_to_receive = min(decimal.Decimal(str(item_spec.get('qty'))), line.remaining_quantity)

            if qty_to_receive > 0:
                StockMove.objects.create(
                    opco=self.opco,
                    material=line.material,
                    quantity=qty_to_receive,
                    move_type='IN',
                    dest_bin=target_bin,
                    source_bin=None,
                    vendor=self.vendor,
                    unit_cost=line.unit_price,
                    reference=f"PO: {self.po_number} (GRN: {receipt.receipt_number})"
                )
                
                StockReceiptLine.objects.create(
                    receipt=receipt,
                    material=line.material,
                    quantity=qty_to_receive,
                    storage_bin=target_bin
                )
                
                line.received_quantity += qty_to_receive
                line.save()

            if line.received_quantity < line.quantity:
                all_received = False

        self.status = 'RECEIVED' if all_received else 'PARTIAL_RECEIVED'
        self.save()


class PurchaseOrderLine(models.Model):
    po = models.ForeignKey(PurchaseOrder, related_name='lines', on_delete=models.CASCADE)
    material = models.ForeignKey('item_master.Material', on_delete=models.CASCADE)
    uom = models.CharField(max_length=30, default='Unit', blank=True, null=True, verbose_name="وحدة القياس")
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    discount_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0, verbose_name="نسبة الخصم %")
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0, verbose_name="مبلغ الخصم")
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=14.0, verbose_name="نسبة الضريبة %")
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    line_total = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    received_quantity = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    notes = models.CharField(max_length=255, blank=True, null=True)
    extra_data = models.JSONField(default=dict, blank=True, verbose_name="حقول مخصصة (Custom Fields)")

    @property
    def remaining_quantity(self):
        return self.quantity - self.received_quantity

    def save(self, *args, **kwargs):
        qty = decimal.Decimal(str(self.quantity or 0))
        price = decimal.Decimal(str(self.unit_price or 0))
        disc_rate = decimal.Decimal(str(self.discount_rate or 0))
        tax_r = decimal.Decimal(str(self.tax_rate or 0))
        gross = qty * price
        if disc_rate > 0:
            self.discount_amount = (gross * (disc_rate / decimal.Decimal(100))).quantize(decimal.Decimal('0.01'))
        else:
            self.discount_amount = decimal.Decimal('0.00')
        net = max(decimal.Decimal('0.00'), gross - decimal.Decimal(str(self.discount_amount or 0)))
        if tax_r > 0:
            self.tax_amount = (net * (tax_r / decimal.Decimal(100))).quantize(decimal.Decimal('0.01'))
        else:
            self.tax_amount = decimal.Decimal('0.00')
        self.discount_rate = disc_rate
        self.tax_rate = tax_r
        self.line_total = net + self.tax_amount
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.po.po_number} - {self.material.name}"


class StockReceipt(models.Model):
    """ مستند إيصال الاستلام (GRN) """
    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    receipt_number = models.CharField(max_length=50, unique=True, blank=True)
    po = models.ForeignKey(PurchaseOrder, on_delete=models.CASCADE, related_name='receipts', null=True, blank=True)
    date = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)

    def save(self, *args, **kwargs):
        if not self.receipt_number:
            year = datetime.date.today().year
            last_receipt = StockReceipt.objects.filter(receipt_number__startswith=f'GRN-{year}-').order_by('id').last()
            try:
                new_no = (int(last_receipt.receipt_number.split('-')[-1]) + 1) if last_receipt else 1
            except (ValueError, IndexError):
                new_no = StockReceipt.objects.filter(receipt_number__startswith=f'GRN-{year}-').count() + 1
            from apps.accounting.models import GLEntry
            candidate = f"GRN-{year}-{new_no:04d}"
            # ERP-150: Never reuse a receipt number that exists in StockReceipt or GLEntry
            while (
                StockReceipt.objects.filter(receipt_number=candidate).exclude(pk=self.pk).exists()
                or GLEntry.objects.filter(opco_id=self.opco_id, voucher_no=candidate).exists()
            ):
                new_no += 1
                candidate = f"GRN-{year}-{new_no:04d}"
            self.receipt_number = candidate
        super().save(*args, **kwargs)

    def __str__(self):
        return self.receipt_number


class StockReceiptLine(models.Model):
    """ تفاصيل الأصناف المستلمة في كل حركة """
    receipt = models.ForeignKey(StockReceipt, related_name='items', on_delete=models.CASCADE)
    material = models.ForeignKey('item_master.Material', on_delete=models.CASCADE)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    storage_bin = models.ForeignKey('wms.StorageBin', on_delete=models.CASCADE, null=True, blank=True)

    def __str__(self):
        return f"{self.receipt.receipt_number} - {self.material.name}"


class PurchaseReturn(models.Model):
    """ مردودات مشتريات (Return To Vendor - RTV) """
    STATUS_CHOICES = [
        ('DRAFT', 'مسودة'),
        ('APPROVED', 'معتمد للمرتجع'),
        ('COMPLETED', 'تم إرجاع البضاعة خصماً'),
        ('CANCELLED', 'ملغى')
    ]

    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    return_number = models.CharField(max_length=50, unique=True, blank=True)
    vendor = models.ForeignKey(Vendor, on_delete=models.CASCADE, related_name='returns')
    po = models.ForeignKey(PurchaseOrder, on_delete=models.SET_NULL, null=True, blank=True, related_name='returns')
    grn = models.ForeignKey(StockReceipt, on_delete=models.SET_NULL, null=True, blank=True, related_name='returns')
    date = models.DateField(auto_now_add=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='DRAFT')
    reason = models.TextField(blank=True, null=True)
    total_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)

    def save(self, *args, **kwargs):
        if not self.return_number:
            year = datetime.date.today().year
            last_ret = PurchaseReturn.objects.filter(return_number__contains=f'RTV-{year}').order_by('id').last()
            new_no = (int(last_ret.return_number.split('-')[-1]) + 1) if last_ret else 1
            self.return_number = f"RTV-{year}-{new_no:04d}"
        super().save(*args, **kwargs)

    def process_return(self, storage_bin):
        """ تنفذ حركة الخروج المخزنية وتعديل حساب المورد (شامل الضريبة ERP-144) """
        if self.status == 'COMPLETED':
            return
        
        StockMove = apps.get_model('wms', 'StockMove')
        net_ret = decimal.Decimal('0.00')
        tax_ret = decimal.Decimal('0.00')

        for line in self.lines.all():
            qty = decimal.Decimal(str(line.quantity or 0))
            price = decimal.Decimal(str(line.unit_price or 0))
            if qty <= 0:
                raise ValueError("Return quantity must be greater than zero.")
            StockMove.objects.create(
                opco=self.opco,
                material=line.material,
                quantity=qty,
                move_type='OUT',
                source_bin=storage_bin,
                dest_bin=None,
                vendor=self.vendor,
                unit_cost=price,
                reference=f"RTV: {self.return_number}"
            )
            line_net = (qty * price).quantize(decimal.Decimal('0.01'))
            # Resolve VAT rate from PO line if available, else material tax_rate, else 14%
            tax_rate = None
            if self.po_id:
                po_line = PurchaseOrderLine.objects.filter(po_id=self.po_id, material=line.material).first()
                if po_line is not None and po_line.tax_rate is not None:
                    tax_rate = decimal.Decimal(str(po_line.tax_rate))
            if tax_rate is None:
                mat_tax = getattr(line.material, 'tax_rate', None)
                tax_rate = decimal.Decimal(str(mat_tax)) if mat_tax is not None else decimal.Decimal('14.00')
            line_tax = (line_net * (tax_rate / decimal.Decimal('100'))).quantize(decimal.Decimal('0.01'))
            net_ret += line_net
            tax_ret += line_tax

        total_ret = (net_ret + tax_ret).quantize(decimal.Decimal('0.01'))
        self.total_amount = total_ret
        self.status = 'COMPLETED'
        self.save()
        
        # خصم مديونية / مستحقات المورد (شامل الضريبة)
        self.vendor.balance = decimal.Decimal(str(self.vendor.balance or 0)) - total_ret
        self.vendor.save()

        # ERP-116 & ERP-144: Post Purchase Return (with VAT) to General Ledger
        try:
            from apps.accounting.models import Account, GLEntry
            if total_ret > 0 and not GLEntry.objects.filter(opco=self.opco, voucher_type='PurchaseReturn', voucher_no=self.return_number).exists():
                ap_acc = Account.objects.filter(opco=self.opco, account_number='2111', is_group=False).first() or Account.objects.filter(opco=self.opco, account_type='PAYABLE', is_group=False).first()
                inv_acc = Account.objects.filter(opco=self.opco, account_number='1151', is_group=False).first() or Account.objects.filter(opco=self.opco, account_type='STOCK', is_group=False).first()
                tax_acc = Account.objects.filter(opco=self.opco, account_type='TAX', is_group=False).first()
                posting_date = datetime.date.today()
                if ap_acc and inv_acc:
                    GLEntry.objects.create(opco=self.opco, posting_date=posting_date, account=ap_acc, party_type='VENDOR', party_id=self.vendor_id, party_name=self.vendor.name, debit=total_ret, credit=decimal.Decimal('0'), voucher_type='PurchaseReturn', voucher_no=self.return_number, remarks=f"Purchase Return {self.return_number}")
                    ap_acc.recalculate_balance()
                    if tax_ret > 0 and tax_acc:
                        GLEntry.objects.create(opco=self.opco, posting_date=posting_date, account=inv_acc, debit=decimal.Decimal('0'), credit=net_ret, voucher_type='PurchaseReturn', voucher_no=self.return_number, remarks=f"Purchase Return {self.return_number}")
                        GLEntry.objects.create(opco=self.opco, posting_date=posting_date, account=tax_acc, debit=decimal.Decimal('0'), credit=tax_ret, voucher_type='PurchaseReturn', voucher_no=self.return_number, remarks=f"VAT Reversal on Purchase Return {self.return_number}")
                        inv_acc.recalculate_balance()
                        tax_acc.recalculate_balance()
                    else:
                        GLEntry.objects.create(opco=self.opco, posting_date=posting_date, account=inv_acc, debit=decimal.Decimal('0'), credit=total_ret, voucher_type='PurchaseReturn', voucher_no=self.return_number, remarks=f"Purchase Return {self.return_number}")
                        inv_acc.recalculate_balance()
        except Exception:
            pass

    def __str__(self):
        return self.return_number


class PurchaseReturnLine(models.Model):
    return_doc = models.ForeignKey(PurchaseReturn, related_name='lines', on_delete=models.CASCADE)
    material = models.ForeignKey('item_master.Material', on_delete=models.CASCADE)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)

    def __str__(self):
        return f"{self.return_doc.return_number} - {self.material.name}"
