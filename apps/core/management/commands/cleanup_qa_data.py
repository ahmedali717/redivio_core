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
        from apps.item_master.models import Material
        from apps.contracting.models import Project
        from apps.accounting.models import PaymentEntry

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

            # 3. Invalid Payment REC-2026-00001 (negative amount / same account)
            bad_payments = PaymentEntry.objects.filter(entry_number='REC-2026-00001')
            count_pay = bad_payments.count()
            if count_pay:
                deleted_summary.append(f"PaymentEntry REC-2026-00001: {count_pay} record(s)")
                if not dry_run:
                    bad_payments.delete()

        if not deleted_summary:
            self.stdout.write(self.style.SUCCESS("No legacy invalid QA records found. Database is clean!"))
        elif dry_run:
            self.stdout.write(self.style.WARNING("DRY RUN — would delete:\n  - " + "\n  - ".join(deleted_summary)))
        else:
            self.stdout.write(self.style.SUCCESS("Cleaned up legacy invalid QA records:\n  - " + "\n  - ".join(deleted_summary)))
