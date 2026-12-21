from django.core.management.base import BaseCommand
from django.db import transaction


class Command(BaseCommand):
    help = "Clean up legacy invalid QA test records (QA-1001, PRJ-QA-1, REC-2026-00001) and any negative/invalid test entries."

    def add_arguments(self, parser):
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help='Show matching records without deleting them.',
        )

    def handle(self, *args, **options):
        dry_run = options['dry_run']
        from django.db.models import Q
        from apps.item_master.models import Material
        from apps.contracting.models import Project
        from apps.accounting.models import PaymentEntry, GLEntry
        from apps.ecommerce.models import SalesChannel, ChannelProductMapping, EcommerceOrder

        deleted_summary = []

        with transaction.atomic():
            # 1. Invalid Item QA-1001 (negative cost/price or min > max)
            bad_items = Material.objects.filter(sku='QA-1001')
            count_items = bad_items.count()
            if count_items:
                deleted_summary.append(f"Material QA-1001: {count_items} record(s)")
                if not dry_run:
                    bad_items.delete()

            # 2. Invalid Project PRJ-QA-1 (negative value, 150%, end < start)
            bad_projects = Project.objects.filter(code='PRJ-QA-1')
            count_proj = bad_projects.count()
            if count_proj:
                deleted_summary.append(f"Project PRJ-QA-1: {count_proj} record(s)")
                if not dry_run:
                    bad_projects.delete()

            # 3. Invalid Payment REC-2026-00001 + orphan GL entries (ERP-67)
            bad_payments = PaymentEntry.objects.filter(entry_number='REC-2026-00001')
            count_pay = bad_payments.count()
            if count_pay:
                deleted_summary.append(f"PaymentEntry REC-2026-00001: {count_pay} record(s)")
                if not dry_run:
                    bad_payments.delete()
            orphan_gl = GLEntry.objects.filter(voucher_no='REC-2026-00001', voucher_type__in=['Payment Entry', 'PaymentEntry'])
            count_gl = orphan_gl.count()
            if count_gl:
                deleted_summary.append(f"Orphan GLEntry REC-2026-00001: {count_gl} record(s)")
                if not dry_run:
                    orphan_gl.delete()

            # 4. Invalid legacy E-Commerce channels, mappings & orders (ERP-94)
            bad_channels = SalesChannel.objects.filter(Q(commission_rate__lt=0) | Q(commission_rate__gt=100))
            if bad_channels.exists():
                deleted_summary.append(f"Invalid SalesChannel (commission <0 or >100): {bad_channels.count()} record(s)")
                if not dry_run:
                    bad_channels.delete()

            bad_mappings = ChannelProductMapping.objects.filter(
                Q(stock_buffer__lt=0) | Q(channel_price__lt=0) | Q(external_sku='QA-NEG')
            )
            if bad_mappings.exists():
                deleted_summary.append(f"Invalid ChannelProductMapping (negative buffer/price or QA-NEG): {bad_mappings.count()} record(s)")
                if not dry_run:
                    bad_mappings.delete()

            bad_ec_orders = EcommerceOrder.objects.filter(
                Q(subtotal__lt=0) | Q(grand_total__lt=0) | Q(platform_commission__lt=0)
            )
            if bad_ec_orders.exists():
                deleted_summary.append(f"Invalid EcommerceOrder (negative totals): {bad_ec_orders.count()} record(s)")
                if not dry_run:
                    bad_ec_orders.delete()

            # 5. Normalize legacy SAR currency records to EGP on EGP companies (ERP-31)
            from apps.sales.models import Customer, SalesOrder, SalesInvoice
            from apps.accounting.models import Account, PurchaseInvoice
            from apps.procurement.models import PurchaseOrder
            for label, qs in [
                ("Customer (SAR->EGP)", Customer.objects.filter(currency='SAR', opco__currency='EGP')),
                ("SalesOrder (SAR->EGP)", SalesOrder.objects.filter(currency='SAR', opco__currency='EGP')),
                ("SalesInvoice (SAR->EGP)", SalesInvoice.objects.filter(currency='SAR', opco__currency='EGP')),
                ("PurchaseOrder (SAR->EGP)", PurchaseOrder.objects.filter(currency='SAR', opco__currency='EGP')),
                ("PurchaseInvoice (SAR->EGP)", PurchaseInvoice.objects.filter(currency='SAR', opco__currency='EGP')),
                ("Account (SAR->EGP)", Account.objects.filter(currency='SAR', opco__currency='EGP')),
            ]:
                cnt = qs.count()
                if cnt:
                    deleted_summary.append(f"Normalized {label}: {cnt} record(s)")
                    if not dry_run:
                        qs.update(currency='EGP')

        if not deleted_summary:
            self.stdout.write(self.style.SUCCESS("No legacy invalid QA records found. Database is clean!"))
        elif dry_run:
            self.stdout.write(self.style.WARNING("DRY RUN — would delete:\n  - " + "\n  - ".join(deleted_summary)))
        else:
            self.stdout.write(self.style.SUCCESS("Cleaned up legacy invalid QA records:\n  - " + "\n  - ".join(deleted_summary)))
