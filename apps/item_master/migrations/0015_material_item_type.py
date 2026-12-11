from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('item_master', '0014_material_bom_and_components'),
    ]

    operations = [
        migrations.AddField(
            model_name='material',
            name='item_type',
            field=models.CharField(
                choices=[('GOODS', 'Storable Goods / بضاعة مخزنية'), ('SERVICE', 'Service / خدمة')],
                default='GOODS',
                max_length=20,
                verbose_name='نوع الصنف',
            ),
        ),
    ]
