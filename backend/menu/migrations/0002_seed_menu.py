from django.db import migrations


def seed(apps, schema_editor):
    from menu.seed import BUNDLED_MENU, load_menu, read_menu

    load_menu(apps.get_model("menu", "MenuSection"), apps.get_model("menu", "MenuItem"), read_menu(BUNDLED_MENU))


class Migration(migrations.Migration):
    dependencies = [("menu", "0001_initial")]
    operations = [migrations.RunPython(seed, migrations.RunPython.noop)]
