# Generated manually to prevent database errors safely

from django.db import migrations, models
import django.db.models.deletion
import django.utils.timezone

def _add_field_if_missing(schema_editor, model, columns, col_name, field_name, field_obj):
    if col_name not in columns:
        field_obj.set_attributes_from_name(field_name)
        schema_editor.add_field(model, field_obj)


def make_wms_db_changes(apps, schema_editor):
    connection = schema_editor.connection
    table_names = connection.introspection.table_names()
    
    if 'wms_stockmove' in table_names:
        with connection.cursor() as cursor:
            columns = [col.name for col in connection.introspection.get_table_description(cursor, 'wms_stockmove')]
        
        StockMove = apps.get_model('wms', 'StockMove')
        Vendor = apps.get_model('procurement', 'Vendor')
        Customer = apps.get_model('sales', 'Customer')
        
        # Remove date if exists
        if 'date' in columns:
            try:
                schema_editor.remove_field(StockMove, StockMove._meta.get_field('date'))
            except Exception:
                pass
            
        _add_field_if_missing(schema_editor, StockMove, columns, 'created_at', 'created_at', models.DateTimeField(default=django.utils.timezone.now))
        _add_field_if_missing(schema_editor, StockMove, columns, 'updated_at', 'updated_at', models.DateTimeField(default=django.utils.timezone.now))
        _add_field_if_missing(schema_editor, StockMove, columns, 'vendor_id', 'vendor', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to=Vendor))
        _add_field_if_missing(schema_editor, StockMove, columns, 'customer_id', 'customer', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to=Customer))

class Migration(migrations.Migration):

    dependencies = [
        ('wms', '0004_stockmove_payment_method_stockmove_sales_price_and_more'),
        ('core', '0009_opco_contact_name_opco_contact_phone_and_more'),
        ('procurement', '0001_initial'),
        ('sales', '0001_initial'),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.RemoveField(
                    model_name='stockmove',
                    name='date',
                ),
                migrations.AddField(
                    model_name='stockmove',
                    name='created_at',
                    field=models.DateTimeField(auto_now_add=True, default=django.utils.timezone.now),
                    preserve_default=False,
                ),
                migrations.AddField(
                    model_name='stockmove',
                    name='updated_at',
                    field=models.DateTimeField(auto_now=True),
                ),
                migrations.AddField(
                    model_name='stockmove',
                    name='vendor',
                    field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to='procurement.vendor'),
                ),
                migrations.AddField(
                    model_name='stockmove',
                    name='customer',
                    field=models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, to='sales.customer'),
                ),
            ],
            database_operations=[
                migrations.RunPython(make_wms_db_changes),
            ]
        )
    ]
