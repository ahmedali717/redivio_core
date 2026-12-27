from django.db import migrations


def restore_purchaseorder_columns(apps, schema_editor):
    """
    ERP-143: On SQLite, migration 0007 rebuilt procurement_purchaseorder using
    only the columns known to historical migrations 0001..0006 (where 0006 was empty),
    dropping columns that had been added outside migrations.
    This migration idempotently restores any missing columns on procurement_purchaseorder
    and backfills financial totals from PurchaseOrderLine rows.
    """
    table_name = 'procurement_purchaseorder'
    connection = schema_editor.connection
    with connection.cursor() as cursor:
        existing_cols = {
            col.name
            for col in connection.introspection.get_table_description(cursor, table_name)
        }

        columns_to_ensure = [
            ('pr_id', 'BIGINT NULL'),
            ('rfq_id', 'BIGINT NULL'),
            ('comparison_id', 'BIGINT NULL'),
            ('expected_delivery_date', 'DATE NULL'),
            ('currency', "VARCHAR(10) NULL DEFAULT 'EGP'"),
            ('exchange_rate', 'DECIMAL(10, 4) NOT NULL DEFAULT 1.0000'),
            ('payment_terms', "VARCHAR(50) NULL DEFAULT 'NET 30'"),
            ('shipping_terms', 'VARCHAR(100) NULL'),
            ('shipping_address', 'TEXT NULL'),
            ('billing_address', 'TEXT NULL'),
            ('subtotal', 'DECIMAL(12, 2) NOT NULL DEFAULT 0.00'),
            ('discount_rate', 'DECIMAL(5, 2) NOT NULL DEFAULT 0.00'),
            ('discount_amount', 'DECIMAL(12, 2) NOT NULL DEFAULT 0.00'),
            ('tax_rate', 'DECIMAL(5, 2) NOT NULL DEFAULT 14.00'),
            ('tax_amount', 'DECIMAL(12, 2) NOT NULL DEFAULT 0.00'),
            ('grand_total', 'DECIMAL(12, 2) NOT NULL DEFAULT 0.00'),
            ('terms_and_conditions', 'TEXT NULL'),
            ('notes', 'TEXT NULL'),
        ]

        added_any = False
        for col_name, col_def in columns_to_ensure:
            if col_name not in existing_cols:
                cursor.execute(f'ALTER TABLE {table_name} ADD COLUMN {col_name} {col_def}')
                added_any = True

        # Backfill totals from lines for any POs whose totals were reset to 0
        if added_any:
            try:
                cursor.execute("""
                    UPDATE procurement_purchaseorder
                    SET
                        subtotal = COALESCE((
                            SELECT SUM(quantity * unit_price)
                            FROM procurement_purchaseorderline
                            WHERE procurement_purchaseorderline.po_id = procurement_purchaseorder.id
                        ), 0),
                        discount_amount = COALESCE((
                            SELECT SUM(discount_amount)
                            FROM procurement_purchaseorderline
                            WHERE procurement_purchaseorderline.po_id = procurement_purchaseorder.id
                        ), 0),
                        tax_amount = COALESCE((
                            SELECT SUM(tax_amount)
                            FROM procurement_purchaseorderline
                            WHERE procurement_purchaseorderline.po_id = procurement_purchaseorder.id
                        ), 0),
                        grand_total = COALESCE((
                            SELECT SUM(line_total)
                            FROM procurement_purchaseorderline
                            WHERE procurement_purchaseorderline.po_id = procurement_purchaseorder.id
                        ), 0)
                    WHERE grand_total = 0
                """)
            except Exception:
                pass


class Migration(migrations.Migration):

    dependencies = [
        ('procurement', '0007_po_number_per_opco'),
    ]

    operations = [
        migrations.RunPython(restore_purchaseorder_columns, migrations.RunPython.noop),
    ]
