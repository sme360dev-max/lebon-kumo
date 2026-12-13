from django.core.management.base import BaseCommand
from django.db import transaction

from menu.models import MenuItem, MenuSection
from menu.seed import load_menu, read_menu


class Command(BaseCommand):
    help = "Create/update menu sections and items from website/src/data/menu.json (or the bundled copy)."

    def add_arguments(self, parser):
        parser.add_argument("--file", help="Path to a menu.json (default: the website's, else menu/data/menu.json).")
        parser.add_argument("--keep-prices", action="store_true", help="Keep prices edited in the admin.")
        parser.add_argument("--keep-text", action="store_true", help="Keep names and descriptions edited in the admin.")

    def handle(self, *args, **options):
        data = read_menu(options.get("file"))
        with transaction.atomic():
            created, updated = load_menu(MenuSection, MenuItem, data, update_prices=not options["keep_prices"], update_text=not options["keep_text"])
        self.stdout.write(self.style.SUCCESS(f"Menu synced: {created} created, {updated} updated."))
