"""Load the menu from menu.json (the website's src/data/menu.json) into the database."""

import json
import re
import unicodedata
from decimal import Decimal
from pathlib import Path

BUNDLED_MENU = Path(__file__).resolve().parent / "data" / "menu.json"
WEBSITE_MENU = Path(__file__).resolve().parents[2] / "website" / "src" / "data" / "menu.json"


def slugify(text):
    """Exactly the website's slugify (src/lib/content.ts), so item ids match."""
    text = unicodedata.normalize("NFKD", text.lower())
    text = "".join(ch for ch in text if not unicodedata.combining(ch))
    text = text.replace("&", " and ")
    text = re.sub(r"[^a-z0-9]+", "-", text)
    return text.strip("-")


def item_id(section_name, item_name):
    return f"{slugify(section_name)}--{slugify(item_name)}"


def read_menu(path=None):
    path = Path(path) if path else (WEBSITE_MENU if WEBSITE_MENU.exists() else BUNDLED_MENU)
    return json.loads(path.read_text(encoding="utf-8"))


def load_menu(MenuSection, MenuItem, data, update_prices=True, update_text=True):
    """Create or update every section and item. Returns (created, updated) item counts.

    Availability set by staff is never touched. With update_prices=False, prices edited
    in the admin are kept too (only new items get the JSON price); with update_text=False, so are
    names and descriptions.
    """
    created = updated = 0
    for s_index, section in enumerate(data["sections"]):
        sec, _ = MenuSection.objects.update_or_create(
            slug=slugify(section["name"]), defaults={"name": section["name"], "order": s_index}
        )
        for i_index, item in enumerate(section["items"]):
            defaults = {
                "section": sec,
                "name": item["name"],
                "description": item.get("description", ""),
                "order": i_index,
            }
            obj = MenuItem.objects.filter(item_id=item_id(section["name"], item["name"])).first()
            if obj is None:
                MenuItem.objects.create(
                    item_id=item_id(section["name"], item["name"]), price=Decimal(str(item["price"])), **defaults
                )
                created += 1
            else:
                for key, value in defaults.items():
                    if update_text or key not in ("name", "description"):
                        setattr(obj, key, value)
                if update_prices:
                    obj.price = Decimal(str(item["price"]))
                obj.save()
                updated += 1
    return created, updated
