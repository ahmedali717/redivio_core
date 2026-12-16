from django.db import migrations, models

def _add_field_if_missing(schema_editor, model, columns, field_name, field_obj):
    if field_name not in columns:
        field_obj.set_attributes_from_name(field_name)
        schema_editor.add_field(model, field_obj)


def make_core_db_changes(apps, schema_editor):
    connection = schema_editor.connection
    
    # Check tables and columns safely
    table_names = connection.introspection.table_names()
    
    if 'core_opco' in table_names:
        with connection.cursor() as cursor:
            columns = [col.name for col in connection.introspection.get_table_description(cursor, 'core_opco')]
        
        OpCo = apps.get_model('core', 'OpCo')
        _add_field_if_missing(schema_editor, OpCo, columns, 'contact_name', models.CharField(blank=True, max_length=150, null=True))
        _add_field_if_missing(schema_editor, OpCo, columns, 'contact_phone', models.CharField(blank=True, max_length=20, null=True))
        _add_field_if_missing(schema_editor, OpCo, columns, 'industry', models.CharField(blank=True, max_length=100, null=True))
        _add_field_if_missing(schema_editor, OpCo, columns, 'database_name', models.CharField(blank=True, max_length=50, null=True, unique=True))
        _add_field_if_missing(schema_editor, OpCo, columns, 'system_mode', models.CharField(default='modular', max_length=20))
        _add_field_if_missing(schema_editor, OpCo, columns, 'purchased_modules', models.JSONField(blank=True, default=list))
            
    if 'core_companyuser' in table_names:
        with connection.cursor() as cursor:
            cu_columns = [col.name for col in connection.introspection.get_table_description(cursor, 'core_companyuser')]
        
        CompanyUser = apps.get_model('core', 'CompanyUser')
        _add_field_if_missing(schema_editor, CompanyUser, cu_columns, 'role', models.CharField(default='admin', max_length=20))

class Migration(migrations.Migration):

    dependencies = [
        ('core', '0008_alter_opco_plan'),
    ]

    operations = [
        migrations.SeparateDatabaseAndState(
            state_operations=[
                migrations.AddField(
                    model_name='opco',
                    name='contact_name',
                    field=models.CharField(blank=True, max_length=150, null=True, verbose_name='اسم المشترك'),
                ),
                migrations.AddField(
                    model_name='opco',
                    name='contact_phone',
                    field=models.CharField(blank=True, max_length=20, null=True, verbose_name='رقم الهاتف'),
                ),
                migrations.AddField(
                    model_name='opco',
                    name='industry',
                    field=models.CharField(blank=True, max_length=100, null=True, verbose_name='النشاط'),
                ),
                migrations.AddField(
                    model_name='opco',
                    name='database_name',
                    field=models.CharField(blank=True, max_length=50, null=True, unique=True, verbose_name='اسم قاعدة البيانات'),
                ),
                migrations.AddField(
                    model_name='opco',
                    name='system_mode',
                    field=models.CharField(choices=[('standalone', 'Stand Alone'), ('modular', 'Full Package')], default='modular', max_length=20, verbose_name='نوع النظام'),
                ),
                migrations.AddField(
                    model_name='opco',
                    name='purchased_modules',
                    field=models.JSONField(blank=True, default=list, verbose_name='الموديولات المشتراة'),
                ),
                migrations.AddField(
                    model_name='companyuser',
                    name='role',
                    field=models.CharField(choices=[('admin', 'Admin (كل الصلاحيات)'), ('cashier', 'Cashier (الكاشير)'), ('kitchen', 'Kitchen (المطبخ)'), ('warehouse', 'Warehouse (المخازن والتكاليف)'), ('manager', 'Manager (الإدارة والتقارير)')], default='admin', max_length=20),
                ),
            ],
            database_operations=[
                migrations.RunPython(make_core_db_changes),
            ]
        )
    ]
