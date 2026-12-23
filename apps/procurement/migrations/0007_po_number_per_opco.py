from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0001_initial'),
        ('procurement', '0006_purchaseorder_billing_address_purchaseorder_currency_and_more'),
    ]

    operations = [
        migrations.AlterField(
            model_name='purchaseorder',
            name='po_number',
            field=models.CharField(blank=True, max_length=50),
        ),
        migrations.AlterUniqueTogether(
            name='purchaseorder',
            unique_together={('opco', 'po_number')},
        ),
    ]
