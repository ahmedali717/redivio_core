# Generated manually for BOM & Component Integration

from django.db import migrations, models
import django.db.models.deletion

def add_bom_columns_and_table_safe(apps, schema_editor):
    table_name = 'item_master_material'
    with schema_editor.connection.cursor() as cursor:
        if schema_editor.connection.vendor == 'sqlite':
            cursor.execute(f"PRAGMA table_info({table_name})")
            columns = [row[1] for row in cursor.fetchall()]
            if 'has_bom' not in columns:
                cursor.execute(f'ALTER TABLE "{table_name}" ADD COLUMN "has_bom" bool NOT NULL DEFAULT 0')
            if 'alternative_bom_no' not in columns:
                cursor.execute(f'ALTER TABLE "{table_name}" ADD COLUMN "alternative_bom_no" integer NULL')
            if 'is_component' not in columns:
                cursor.execute(f'ALTER TABLE "{table_name}" ADD COLUMN "is_component" bool NOT NULL DEFAULT 0')

            # Create MaterialComponent table if not exists
            cursor.execute("""
                CREATE TABLE IF NOT EXISTS "item_master_materialcomponent" (
                    "id" integer NOT NULL PRIMARY KEY AUTOINCREMENT,
                    "bom_qty" decimal NOT NULL,
                    "alternative_header_bom_no" integer NOT NULL,
                    "component_material_id" bigint NOT NULL REFERENCES "item_master_material" ("id") DEFERRABLE INITIALLY DEFERRED,
                    "header_material_id" bigint NOT NULL REFERENCES "item_master_material" ("id") DEFERRABLE INITIALLY DEFERRED,
                    CONSTRAINT "item_master_materialcomponent_unique" UNIQUE ("component_material_id", "header_material_id", "alternative_header_bom_no")
                )
            """)
        else: # postgres / mysql / other
            for col, col_type in [
                ('has_bom', 'boolean NOT NULL DEFAULT false'),
                ('alternative_bom_no', 'integer NULL'),
                ('is_component', 'boolean NOT NULL DEFAULT false')
            ]:
                cursor.execute("SELECT column_name FROM information_schema.columns WHERE table_name=%s AND column_name=%s", [table_name, col])
                if not cursor.fetchone():
                    cursor.execute(f'ALTER TABLE "{table_name}" ADD COLUMN "{col}" {col_type}')

            cursor.execute("""
                CREATE TABLE IF NOT EXISTS "item_master_materialcomponent" (
                    "id" bigserial NOT NULL PRIMARY KEY,
                    "bom_qty" numeric(12, 4) NOT NULL,
                    "alternative_header_bom_no" integer NOT NULL,
                    "component_material_id" bigint NOT NULL REFERENCES "item_master_material" ("id") DEFERRABLE INITIALLY DEFERRED,
                    "header_material_id" bigint NOT NULL REFERENCES "item_master_material" ("id") DEFERRABLE INITIALLY DEFERRED,
                    CONSTRAINT "item_master_materialcomponent_unique" UNIQUE ("component_material_id", "header_material_id", "alternative_header_bom_no")
                )
            """)

class Migration(migrations.Migration):

    dependencies = [
        ('item_master', '0013_material_default_vendor_and_procurement'),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            database_operations=[
                migrations.RunPython(add_bom_columns_and_table_safe, reverse_code=migrations.RunPython.noop),
            ],
            state_operations=[
                migrations.AddField(
                    model_name='material',
                    name='has_bom',
                    field=models.BooleanField(default=False, verbose_name='له قائمة مواد (Has BOM)'),
                ),
                migrations.AddField(
                    model_name='material',
                    name='alternative_bom_no',
                    field=models.PositiveIntegerField(blank=True, null=True, verbose_name='رقم BOM البديل (Alternative BOM No.)'),
                ),
                migrations.AddField(
                    model_name='material',
                    name='is_component',
                    field=models.BooleanField(default=False, verbose_name='مكون في صنف آخر (Is Component)'),
                ),
                migrations.CreateModel(
                    name='MaterialComponent',
                    fields=[
                        ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                        ('bom_qty', models.DecimalField(decimal_places=4, default=1.0, max_digits=12, verbose_name='الكمية المطلوبة (BOM Qty)')),
                        ('alternative_header_bom_no', models.PositiveIntegerField(default=1, verbose_name='رقم BOM البديل للصنف الأم')),
                        ('component_material', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='as_components', to='item_master.material', verbose_name='المكون (Component Material)')),
                        ('header_material', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='bom_components', to='item_master.material', verbose_name='الصنف الأم (Header Material)')),
                    ],
                    options={
                        'verbose_name': 'مكون صنف (Material Component)',
                        'verbose_name_plural': 'مكونات الأصناف (Material Components)',
                        'unique_together': {('component_material', 'header_material', 'alternative_header_bom_no')},
                    },
                ),
            ],
        ),
    ]
