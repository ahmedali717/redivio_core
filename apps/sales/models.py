from django.db import models, transaction
from django.apps import apps
import decimal

class Customer(models.Model):
    CUSTOMER_TYPE_CHOICES = [
        ('COMPANY', 'شركة / مؤسسة'),
        ('INDIVIDUAL', 'فرد / عميل نهائي'),
    ]
    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    code = models.CharField(max_length=50)
    name = models.CharField(max_length=200)
    customer_type = models.CharField(max_length=20, choices=CUSTOMER_TYPE_CHOICES, default='COMPANY')
    customer_group = models.CharField(max_length=100, default='Commercial', blank=True, null=True, verbose_name="مجموعة العملاء")
    territory = models.CharField(max_length=100, blank=True, null=True, verbose_name="المنطقة البيعية")
    country = models.CharField(max_length=100, default='Egypt', blank=True, null=True)
    city = models.CharField(max_length=100, blank=True, null=True)
    tax_id = models.CharField(max_length=50, blank=True, null=True, verbose_name="الرقم الضريبي")
    email = models.EmailField(blank=True, null=True)
    phone = models.CharField(max_length=20, blank=True, null=True)
    contact_name = models.CharField(max_length=150, blank=True, null=True, verbose_name="اسم الشخص المسؤول")
    website = models.URLField(blank=True, null=True)
    address = models.TextField(blank=True, null=True)
    credit_limit = models.DecimalField(max_digits=15, decimal_places=2, default=0, verbose_name="الحد الائتماني")
    payment_terms = models.CharField(max_length=50, default='IMMEDIATE', blank=True, null=True, verbose_name="شروط السداد")
    currency = models.CharField(max_length=10, default='EGP', blank=True, null=True)
    balance = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    extra_data = models.JSONField(default=dict, blank=True, verbose_name="حقول مخصصة (Custom Fields)")
    
    def __str__(self): return f"{self.code} - {self.name}"

class SalesOrder(models.Model):
    STATUS_CHOICES = [
        ('DRAFT', 'Draft'), 
        ('CONFIRMED', 'Confirmed'), 
        ('SHIPPED', 'Shipped'),
        ('DELIVERED', 'Delivered'),
        ('CANCELLED', 'Cancelled')
    ]
    
    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    so_number = models.CharField(max_length=50, unique=True)
    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name='orders')
    date = models.DateField(auto_now_add=True)
    delivery_date = models.DateField(blank=True, null=True, verbose_name="تاريخ التسليم المطلوب")
    customer_po_reference = models.CharField(max_length=100, blank=True, null=True, verbose_name="رقم أمر شراء العميل المرجعي")
    customer_po_date = models.DateField(blank=True, null=True, verbose_name="تاريخ أمر شراء العميل")
    currency = models.CharField(max_length=10, default='EGP', blank=True, null=True)
    exchange_rate = models.DecimalField(max_digits=10, decimal_places=4, default=1.0)
    payment_terms = models.CharField(max_length=50, default='IMMEDIATE', blank=True, null=True, verbose_name="شروط السداد")
    shipping_terms = models.CharField(max_length=100, blank=True, null=True, verbose_name="شروط الشحن والتسليم")
    shipping_address = models.TextField(blank=True, null=True, verbose_name="عنوان الشحن والتسليم")
    billing_address = models.TextField(blank=True, null=True, verbose_name="عنوان الفوترة")
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='DRAFT')
    
    # Financials (ERPNext Style Subtotal, Discounts, Net & Tax)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    grand_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)

    terms_and_conditions = models.TextField(blank=True, null=True, verbose_name="الشروط والأحكام")
    notes = models.TextField(blank=True, null=True)
    extra_data = models.JSONField(default=dict, blank=True, verbose_name="حقول مخصصة (Custom Fields)")

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    def __str__(self): return self.so_number

    def save(self, *args, **kwargs):
        if not self.so_number or (self.so_number.startswith('SO-') and len(self.so_number) > 13 and self.so_number[3:5].isdigit()):
            import datetime
            year = datetime.datetime.now().year
            last_so = SalesOrder.objects.filter(so_number__startswith=f"SO-{year}-").order_by('-id').first()
            if last_so and last_so.so_number:
                try:
                    new_no = int(last_so.so_number.split('-')[-1]) + 1
                except (ValueError, IndexError):
                    new_no = SalesOrder.objects.count() + 1
            else:
                new_no = 1
            self.so_number = f"SO-{year}-{new_no:04d}"
        super().save(*args, **kwargs)

    def calculate_totals(self):
        lines = list(self.lines.all())
        line_subtotals = sum((line.gross_total for line in lines), decimal.Decimal('0.00'))
        line_discounts = sum((line.discount_amount for line in lines), decimal.Decimal('0.00'))
        self.subtotal = line_subtotals

        disc_rate = decimal.Decimal(str(self.discount_rate or 0))
        order_discount = decimal.Decimal('0.00')
        if disc_rate > 0:
            order_discount = (self.subtotal * (disc_rate / decimal.Decimal(100))).quantize(decimal.Decimal('0.01'))
        self.discount_amount = order_discount + line_discounts

        self.total_amount = max(decimal.Decimal('0.00'), self.subtotal - self.discount_amount)
        # ERP-159: Calculate VAT AFTER order-level discount
        raw_line_tax = sum((line.tax_amount for line in lines), decimal.Decimal('0.00'))
        if disc_rate > 0 and self.subtotal > 0:
            factor = max(decimal.Decimal('0.00'), decimal.Decimal('1.00') - (order_discount / self.subtotal))
            self.tax_amount = (raw_line_tax * factor).quantize(decimal.Decimal('0.01'))
        else:
            self.tax_amount = raw_line_tax
        self.grand_total = (self.total_amount + self.tax_amount).quantize(decimal.Decimal('0.01'))
        self.save()

    def deliver_items(self, source_bin):
        """ Robust delivery logic with invoice generation. """
        if self.status in ['DELIVERED', 'SHIPPED']:
            return
        
        StockMove = apps.get_model('wms', 'StockMove')
        StockQuant = apps.get_model('wms', 'StockQuant')

        with transaction.atomic():
            for line in self.lines.all():
                # التحقق من الرصيد في الرف المصدر
                quant = StockQuant.objects.filter(storage_bin=source_bin, material=line.material).first()
                if not quant or quant.quantity < line.quantity:
                    raise Exception(f"Insufficient stock for {line.material.name} in bin {source_bin.code}")

                # تسجيل الحركة
                StockMove.objects.create(
                    opco=self.opco,
                    material=line.material,
                    quantity=line.quantity,
                    move_type='OUT',
                    source_bin=source_bin,
                    dest_bin=None,
                    reference=f"SO: {self.so_number}"
                )
                # تحديث الكمية المشحونة
                line.shipped_quantity += line.quantity
                line.save()

            self.status = 'SHIPPED'
            self.save()
            
            # إنشاء فاتورة تلقائياً
            self.create_invoice()

    def create_invoice(self, delivery=None, policy='AUTO'):
        """ 
        Creates a Sales Invoice (Odoo 3-way matching standard).
        - If 'delivery' is provided: bills only the items in that warehouse delivery.
        - If policy == 'DELIVERED': bills shipped items that haven't been invoiced yet.
        - If policy == 'ORDERED' or fallback: bills based on ordered items (for advance payments or order-based invoicing).
        """
        import datetime
        year = datetime.datetime.now().year
        if delivery:
            invoice_number = f"INV-{delivery.delivery_number}"
        else:
            last_inv = SalesInvoice.objects.filter(invoice_number__startswith=f"INV-{year}-").order_by('-id').first()
            if last_inv and last_inv.invoice_number:
                try:
                    new_no = int(last_inv.invoice_number.split('-')[-1]) + 1
                except (ValueError, IndexError):
                    new_no = SalesInvoice.objects.count() + 1
            else:
                new_no = 1
            invoice_number = f"INV-{year}-{new_no:04d}"
        
        # ERP-102: Explicitly reject orders with no lines
        if not self.lines.exists():
            raise Exception("Cannot generate invoice: this sales order has no lines. / لا يمكن إصدار فاتورة لأن أمر البيع لا يحتوي على بنود.")

        # التأكد من عدم تكرار الفاتورة
        existing = SalesInvoice.objects.filter(invoice_number=invoice_number).first()
        if existing:
            return existing
        
        subtotal_amount = decimal.Decimal('0.00')
        total_discount = decimal.Decimal('0.00')
        total_tax = decimal.Decimal('0.00')
        lines_to_update = []

        def _process_line(line, qty):
            nonlocal subtotal_amount, total_discount, total_tax
            gross = qty * line.unit_price
            disc = (gross * (line.discount_rate / decimal.Decimal(100))).quantize(decimal.Decimal('0.01')) if line.discount_rate > 0 else decimal.Decimal('0.00')
            net = max(decimal.Decimal('0.00'), gross - disc)
            tax_rate = line.tax_rate if line.tax_rate is not None else decimal.Decimal('14.0')
            tax = (net * (tax_rate / decimal.Decimal(100))).quantize(decimal.Decimal('0.01')) if tax_rate > 0 else decimal.Decimal('0.00')
            subtotal_amount += gross
            total_discount += disc
            total_tax += tax
            line.billed_quantity += qty
            lines_to_update.append(line)

        if delivery:
            # 1. فوترة بناءً على إذن الصرف المخزني الفعلي (Delivered Quantities)
            for item in delivery.items.all():
                so_line = self.lines.filter(material=item.material).first()
                if so_line:
                    qty_to_bill = item.quantity
                    _process_line(so_line, qty_to_bill)
        else:
            # 2. قاعدة الفوترة:
            # - الخدمات (SERVICE): مسموح بفوترتها مباشرة حسب الكمية المطلوبة بدون إذن صرف مخزني
            # - البضائع المخزنية (GOODS): يجب صرفها مخزنياً أولاً، وتُفوتر الكمية المنصرفة غير المفوترة فقط
            has_unshipped_goods = False
            for line in self.lines.select_related('material', 'material__category').all():
                is_service = getattr(line.material, 'is_service', False)
                if is_service:
                    unbilled_qty = max(decimal.Decimal('0.00'), line.quantity - line.billed_quantity)
                else:
                    unbilled_qty = max(decimal.Decimal('0.00'), line.shipped_quantity - line.billed_quantity)
                    if unbilled_qty <= 0 and (line.quantity - line.billed_quantity) > 0:
                        has_unshipped_goods = True
                if unbilled_qty > 0:
                    _process_line(line, unbilled_qty)

            if subtotal_amount <= 0 and has_unshipped_goods:
                raise Exception("Cannot invoice storable goods before warehouse delivery. Please deliver items first. / لا يمكن إصدار فاتورة لبضائع مخزنية قبل صرفها من المخزن.")

        if subtotal_amount <= 0:
            raise Exception("All lines on this order are already fully invoiced. / جميع بنود هذا الأمر مفوترة بالفعل بالكامل.")

        grand_total = max(decimal.Decimal('0.00'), subtotal_amount - total_discount) + total_tax
        inv_currency = self.currency or getattr(self.opco, 'currency', 'EGP') or 'EGP'

        with transaction.atomic():
            invoice = SalesInvoice.objects.create(
                opco=self.opco,
                invoice_number=invoice_number,
                sales_order=self,
                customer=self.customer,
                currency=inv_currency,
                exchange_rate=getattr(self, 'exchange_rate', 1.0) or 1.0,
                due_date=datetime.date.today() + datetime.timedelta(days=30),
                subtotal=subtotal_amount,
                discount_amount=total_discount,
                tax_amount=total_tax,
                total_amount=grand_total,
                status='UNPAID',
                notes=f"فاتورة مبيعات مرتبطة بأمر البيع {self.so_number}"
            )
            # تحديث الكميات المفوترة في سطور الأوردر
            for l in lines_to_update:
                l.save()
            return invoice

class SalesOrderLine(models.Model):
    so = models.ForeignKey(SalesOrder, related_name='lines', on_delete=models.CASCADE)
    material = models.ForeignKey('item_master.Material', on_delete=models.CASCADE)
    uom = models.CharField(max_length=30, default='Unit', blank=True, null=True, verbose_name="وحدة القياس")
    quantity = models.DecimalField(max_digits=10, decimal_places=2)
    unit_price = models.DecimalField(max_digits=10, decimal_places=2)
    discount_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0, verbose_name="نسبة الخصم %")
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0, verbose_name="مبلغ الخصم")
    gross_total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=14.0, verbose_name="نسبة الضريبة %")
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    shipped_quantity = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    billed_quantity = models.DecimalField(max_digits=10, decimal_places=2, default=0)
    storage_bin = models.ForeignKey('wms.StorageBin', on_delete=models.SET_NULL, null=True, blank=True, verbose_name="المستودع / الرف")
    notes = models.CharField(max_length=255, blank=True, null=True)
    extra_data = models.JSONField(default=dict, blank=True, verbose_name="حقول مخصصة (Custom Fields)")

    @property
    def remaining_quantity(self):
        return max(decimal.Decimal('0.00'), self.quantity - self.shipped_quantity)

    @property
    def unbilled_quantity(self):
        return max(decimal.Decimal('0.00'), self.quantity - self.billed_quantity)

    def save(self, *args, **kwargs):
        qty = decimal.Decimal(str(self.quantity or 0))
        price = decimal.Decimal(str(self.unit_price or 0))
        disc_rate = decimal.Decimal(str(self.discount_rate or 0))
        tax_r = decimal.Decimal(str(self.tax_rate or 0))
        if disc_rate < 0:
            disc_rate = decimal.Decimal('0.00')
        elif disc_rate > 100:
            disc_rate = decimal.Decimal('100.00')
        self.discount_rate = disc_rate
        self.tax_rate = tax_r
        self.gross_total = max(decimal.Decimal('0.00'), qty * price)
        if disc_rate > 0:
            self.discount_amount = (self.gross_total * (disc_rate / decimal.Decimal(100))).quantize(decimal.Decimal('0.01'))
        else:
            self.discount_amount = decimal.Decimal('0.00')
        self.total = max(decimal.Decimal('0.00'), self.gross_total - self.discount_amount)
        if tax_r > 0:
            self.tax_amount = (self.total * (tax_r / decimal.Decimal(100))).quantize(decimal.Decimal('0.01'))
        else:
            self.tax_amount = decimal.Decimal('0.00')
        super().save(*args, **kwargs)

class SalesInvoice(models.Model):
    STATUS_CHOICES = [
        ('UNPAID', 'Unpaid / غير مدفوعة'), 
        ('PARTIAL', 'Partial / سداد جزئي'), 
        ('PAID', 'Paid / مدفوعة بالكامل'),
        ('CANCELLED', 'Cancelled / ملغاة')
    ]
    
    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    invoice_number = models.CharField(max_length=50, unique=True)
    sales_order = models.ForeignKey(SalesOrder, on_delete=models.SET_NULL, null=True, blank=True, related_name='invoices')
    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name='invoices')
    date = models.DateField(auto_now_add=True)
    due_date = models.DateField()
    
    currency = models.CharField(max_length=10, default='EGP', blank=True, null=True)
    exchange_rate = models.DecimalField(max_digits=10, decimal_places=4, default=1.0)
    payment_terms = models.CharField(max_length=50, default='IMMEDIATE', blank=True, null=True, verbose_name="شروط السداد")
    billing_address = models.TextField(blank=True, null=True, verbose_name="عنوان الفوترة")
    
    subtotal = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    discount_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2)
    paid_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='UNPAID')
    notes = models.TextField(blank=True, null=True)
    extra_data = models.JSONField(default=dict, blank=True, verbose_name="حقول مخصصة (Custom Fields)")

    def __str__(self): return self.invoice_number

    def save(self, *args, **kwargs):
        is_new = self.pk is None
        if is_new:
            # زيادة مديونية العميل عند إصدار فاتورة جديدة
            self.customer.balance += self.total_amount
            self.customer.save()
        super().save(*args, **kwargs)

class CustomerPayment(models.Model):
    PAYMENT_METHODS = [
        ('CASH', 'Cash / نقدي'), 
        ('BANK', 'Bank Transfer / تحويل بنكي'), 
        ('CHECK', 'Check / شيك'),
        ('CARD', 'Credit/Debit Card / بطاقة مصرفية')
    ]
    
    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    payment_number = models.CharField(max_length=50, unique=True)
    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name='payments')
    invoice = models.ForeignKey(SalesInvoice, on_delete=models.SET_NULL, null=True, blank=True, related_name='payments')
    date = models.DateField(auto_now_add=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=10, default='EGP', blank=True, null=True)
    exchange_rate = models.DecimalField(max_digits=10, decimal_places=4, default=1.0)
    method = models.CharField(max_length=20, choices=PAYMENT_METHODS, default='CASH')
    reference = models.CharField(max_length=100, blank=True, null=True, verbose_name="رقم المرجع / الحوالة")
    bank_account = models.CharField(max_length=100, blank=True, null=True, verbose_name="الحساب البنكي / الخزينة")
    notes = models.TextField(blank=True, null=True)
    extra_data = models.JSONField(default=dict, blank=True, verbose_name="حقول مخصصة (Custom Fields)")

    def __str__(self): return self.payment_number

    def save(self, *args, **kwargs):
        is_new = self.pk is None
        if is_new:
            # تقليل مديونية العميل عند استلام دفعة
            self.customer.balance -= self.amount
            self.customer.save()
            
            # لو الدفعة مرتبطة بفاتورة، نحدث المبالغ في الفاتورة
            if self.invoice:
                self.invoice.paid_amount += self.amount
                if self.invoice.paid_amount >= self.invoice.total_amount:
                    self.invoice.status = 'PAID'
                elif self.invoice.paid_amount > 0:
                    self.invoice.status = 'PARTIAL'
                self.invoice.save()
                
        super().save(*args, **kwargs)

import datetime
class StockDelivery(models.Model):
    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    delivery_number = models.CharField(max_length=50, unique=True, blank=True)
    so = models.ForeignKey(SalesOrder, on_delete=models.CASCADE, related_name='deliveries', null=True, blank=True)
    date = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey('auth.User', on_delete=models.SET_NULL, null=True)
    tracking_number = models.CharField(max_length=100, blank=True, null=True, verbose_name="رقم البوليصة / التتبع")
    driver_name = models.CharField(max_length=100, blank=True, null=True, verbose_name="اسم السائق")
    vehicle_plate = models.CharField(max_length=50, blank=True, null=True, verbose_name="رقم اللوحة / المركبة")
    delivery_address = models.TextField(blank=True, null=True, verbose_name="عنوان التسليم")
    notes = models.TextField(blank=True, null=True)
    extra_data = models.JSONField(default=dict, blank=True, verbose_name="حقول مخصصة (Custom Fields)")

    def save(self, *args, **kwargs):
        if not self.delivery_number:
            year = datetime.date.today().year
            last_delivery = StockDelivery.objects.filter(delivery_number__startswith=f'DN-{year}-').order_by('id').last()
            try:
                new_no = (int(last_delivery.delivery_number.split('-')[-1]) + 1) if last_delivery else 1
            except (ValueError, IndexError):
                new_no = StockDelivery.objects.filter(delivery_number__startswith=f'DN-{year}-').count() + 1
            from apps.accounting.models import GLEntry
            candidate = f"DN-{year}-{new_no:04d}"
            # ERP-150: Never reuse a delivery number that exists in StockDelivery or GLEntry
            while (
                StockDelivery.objects.filter(delivery_number=candidate).exclude(pk=self.pk).exists()
                or GLEntry.objects.filter(opco_id=self.opco_id, voucher_no=candidate).exists()
            ):
                new_no += 1
                candidate = f"DN-{year}-{new_no:04d}"
            self.delivery_number = candidate
        super().save(*args, **kwargs)

    def __str__(self): return self.delivery_number

class StockDeliveryLine(models.Model):
    delivery = models.ForeignKey(StockDelivery, related_name='items', on_delete=models.CASCADE)
    material = models.ForeignKey('item_master.Material', on_delete=models.CASCADE)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    storage_bin = models.ForeignKey('wms.StorageBin', on_delete=models.CASCADE, null=True, blank=True)

    def __str__(self): return f"{self.delivery.delivery_number} - {self.material.name}"

from django.conf import settings

class SalesReturn(models.Model):
    """ مرتجعات مبيعات (Return From Customer - RFC) """
    STATUS_CHOICES = [
        ('DRAFT', 'مسودة'),
        ('APPROVED', 'معتمد للمرتجع'),
        ('COMPLETED', 'تم استلام البضاعة وإضافة المخزون'),
        ('CANCELLED', 'ملغى')
    ]

    opco = models.ForeignKey('core.OpCo', on_delete=models.CASCADE)
    return_number = models.CharField(max_length=50, unique=True, blank=True)
    customer = models.ForeignKey(Customer, on_delete=models.CASCADE, related_name='returns')
    sales_order = models.ForeignKey(SalesOrder, on_delete=models.SET_NULL, null=True, blank=True, related_name='returns')
    invoice = models.ForeignKey(SalesInvoice, on_delete=models.SET_NULL, null=True, blank=True, related_name='returns')
    date = models.DateField(auto_now_add=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='DRAFT')
    reason = models.TextField(blank=True, null=True)
    total_amount = models.DecimalField(max_digits=15, decimal_places=2, default=0)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True)

    def save(self, *args, **kwargs):
        if not self.return_number:
            year = datetime.date.today().year
            last_ret = SalesReturn.objects.filter(return_number__contains=f'RFC-{year}').order_by('id').last()
            new_no = (int(last_ret.return_number.split('-')[-1]) + 1) if last_ret else 1
            self.return_number = f"RFC-{year}-{new_no:04d}"
        super().save(*args, **kwargs)

    def process_return(self, target_bin):
        """ تنفذ حركة الدخول المخزنية وتخصم مديونية العميل (شامل الضريبة ERP-144) """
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
                move_type='IN',
                dest_bin=target_bin,
                source_bin=None,
                customer=self.customer,
                sales_price=price,
                reference=f"RFC: {self.return_number}"
            )
            line_net = (qty * price).quantize(decimal.Decimal('0.01'))
            tax_rate = None
            if self.sales_order_id:
                so_line = SalesOrderLine.objects.filter(so_id=self.sales_order_id, material=line.material).first()
                if so_line is not None and so_line.tax_rate is not None:
                    tax_rate = decimal.Decimal(str(so_line.tax_rate))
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
        
        self.customer.balance = decimal.Decimal(str(self.customer.balance or 0)) - total_ret
        self.customer.save()

        # ERP-160: Also reduce linked invoice outstanding balance and reverse Inventory/COGS
        total_cogs_ret = decimal.Decimal('0.00')
        for line in self.lines.all():
            qty = decimal.Decimal(str(line.quantity or 0))
            cost = decimal.Decimal(str(getattr(line.material, 'standard_price', 0) or 0))
            total_cogs_ret += (qty * cost).quantize(decimal.Decimal('0.01'))

        target_inv = self.invoice
        if not target_inv and self.sales_order_id:
            target_inv = SalesInvoice.objects.filter(sales_order_id=self.sales_order_id).exclude(status='CANCELLED').order_by('-id').first()
        if target_inv and total_ret > 0:
            inv_total = decimal.Decimal(str(target_inv.total_amount or 0))
            new_paid = min(inv_total, decimal.Decimal(str(target_inv.paid_amount or 0)) + total_ret)
            target_inv.paid_amount = new_paid
            if new_paid >= inv_total - decimal.Decimal('0.01'):
                target_inv.status = 'PAID'
            elif new_paid > 0:
                target_inv.status = 'PARTIAL'
            target_inv.save(update_fields=['paid_amount', 'status'])

        # ERP-116, ERP-144 & ERP-160: Post Sales Return (AR + VAT + Inventory/COGS reversal) to General Ledger
        try:
            from apps.accounting.models import Account, GLEntry
            if total_ret > 0 and not GLEntry.objects.filter(opco=self.opco, voucher_type='SalesReturn', voucher_no=self.return_number, is_cancelled=False).exists():
                ret_acc = Account.objects.filter(opco=self.opco, account_number='4191', is_group=False).first() or Account.objects.filter(opco=self.opco, root_type='INCOME', is_group=False).first()
                ar_acc = Account.objects.filter(opco=self.opco, account_number='1131', is_group=False).first() or Account.objects.filter(opco=self.opco, account_type='RECEIVABLE', is_group=False).first()
                vat_acc = Account.objects.filter(opco=self.opco, account_number='2121', is_group=False).first() or Account.objects.filter(opco=self.opco, root_type='LIABILITY', account_type='TAX', is_group=False).first()
                posting_date = datetime.date.today()
                if ret_acc and ar_acc:
                    if tax_ret > 0 and vat_acc:
                        GLEntry.objects.create(opco=self.opco, posting_date=posting_date, account=ret_acc, debit=net_ret, credit=decimal.Decimal('0'), voucher_type='SalesReturn', voucher_no=self.return_number, remarks=f"Sales Return {self.return_number}")
                        GLEntry.objects.create(opco=self.opco, posting_date=posting_date, account=vat_acc, debit=tax_ret, credit=decimal.Decimal('0'), voucher_type='SalesReturn', voucher_no=self.return_number, remarks=f"VAT Output Reversal on Sales Return {self.return_number}")
                        ret_acc.recalculate_balance()
                        vat_acc.recalculate_balance()
                    else:
                        GLEntry.objects.create(opco=self.opco, posting_date=posting_date, account=ret_acc, debit=total_ret, credit=decimal.Decimal('0'), voucher_type='SalesReturn', voucher_no=self.return_number, remarks=f"Sales Return {self.return_number}")
                        ret_acc.recalculate_balance()
                    GLEntry.objects.create(opco=self.opco, posting_date=posting_date, account=ar_acc, party_type='CUSTOMER', party_id=self.customer_id, party_name=self.customer.name, debit=decimal.Decimal('0'), credit=total_ret, voucher_type='SalesReturn', voucher_no=self.return_number, remarks=f"Sales Return {self.return_number}")
                    ar_acc.recalculate_balance()
                # ERP-160: Reverse COGS and restore Stock in Hand in GL
                if total_cogs_ret > 0:
                    inv_acc = Account.objects.filter(opco=self.opco, account_number='1151', is_group=False).first() or Account.objects.filter(opco=self.opco, account_type='STOCK', is_group=False).first()
                    cogs_acc = Account.objects.filter(opco=self.opco, account_number='5110', is_group=False).first() or Account.objects.filter(opco=self.opco, account_type='COST_OF_GOODS_SOLD', is_group=False).first()
                    if inv_acc and cogs_acc:
                        GLEntry.objects.create(opco=self.opco, posting_date=posting_date, account=inv_acc, debit=total_cogs_ret, credit=decimal.Decimal('0'), voucher_type='SalesReturn', voucher_no=self.return_number, remarks=f"Inventory Restored on Sales Return {self.return_number}")
                        GLEntry.objects.create(opco=self.opco, posting_date=posting_date, account=cogs_acc, debit=decimal.Decimal('0'), credit=total_cogs_ret, voucher_type='SalesReturn', voucher_no=self.return_number, remarks=f"COGS Reversal on Sales Return {self.return_number}")
                        inv_acc.recalculate_balance()
                        cogs_acc.recalculate_balance()
        except Exception:
            pass

    def __str__(self):
        return self.return_number


class SalesReturnLine(models.Model):
    return_doc = models.ForeignKey(SalesReturn, related_name='lines', on_delete=models.CASCADE)
    material = models.ForeignKey('item_master.Material', on_delete=models.CASCADE)
    quantity = models.DecimalField(max_digits=12, decimal_places=2)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)

    def __str__(self):
        return f"{self.return_doc.return_number} - {self.material.name}"