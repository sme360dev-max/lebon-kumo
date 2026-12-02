from django.db import migrations, models
from django.utils import timezone


def mark_existing_printed(apps, schema_editor):
    """Orders placed before the kitchen screen existed must not all print the first time it opens."""
    apps.get_model("orders", "Order").objects.filter(kitchen_printed_at__isnull=True).update(kitchen_printed_at=timezone.now())


class Migration(migrations.Migration):
    dependencies = [("orders", "0001_initial")]

    operations = [
        migrations.AddField(
            model_name="order",
            name="kitchen_printed_at",
            field=models.DateTimeField(
                blank=True, null=True, verbose_name="Kitchen ticket printed",
                help_text="Set the first time the 80 mm kitchen ticket prints, so the kitchen screen prints each order once.",
            ),
        ),
        migrations.RunPython(mark_existing_printed, migrations.RunPython.noop),
    ]
