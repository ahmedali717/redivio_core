from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('item_master', '0015_material_item_type'),
    ]

    operations = [
        migrations.AddField(
            model_name='material',
            name='is_ecommerce_item',
            field=models.BooleanField(default=False, help_text='عرض هذا الصنف في التجارة الإلكترونية وقنوات البيع'),
        ),
        migrations.AddField(
            model_name='material',
            name='ecommerce_price',
            field=models.DecimalField(blank=True, decimal_places=2, help_text='سعر خاص بالتجارة الإلكترونية (اختياري)', max_digits=12, null=True),
        ),
    ]
