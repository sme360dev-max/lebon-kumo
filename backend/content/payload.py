"""The saved content as the website's build reads it (website/scripts/pull-content.mjs)."""

import hashlib
import json

from menu.models import MenuItem
from menu.seed import item_id, read_menu

from .models import ContentText, SitePhoto
from .schema import DISH, decode, fields, image_slots


def _original_dishes():
    return {item_id(section["name"], item["name"]): item for section in read_menu()["sections"] for item in section["items"]}


def content_payload():
    """Only what differs from the website's own copy. `version` is "" while nothing does; otherwise it
    changes whenever the content does, so the admin can tell whether the website shows it yet."""
    known = fields()
    text = {}
    for row in ContentText.objects.all():
        field = known.get(row.key)
        if field is None:
            continue  # a field the website no longer has
        text[row.key] = decode(field, row.value)

    originals = _original_dishes()
    menu, dish_names = {}, {}
    for item in MenuItem.objects.all():
        original = originals.get(item.item_id)
        if original is None:
            continue  # added in the admin only: the website's menu.json does not list it
        dish_names[item.item_id] = item.name
        changed = {}
        if item.name != original["name"]:
            changed["name"] = item.name
        if item.description != original.get("description", ""):
            changed["description"] = item.description
        if changed:
            menu[item.item_id] = changed

    images = {}
    for photo in SitePhoto.objects.defer("data"):
        dish = photo.slot.removeprefix(DISH) if photo.slot.startswith(DISH) else None
        if dish is not None and dish not in dish_names or dish is None and photo.slot not in image_slots():
            continue
        images[photo.slot] = {
            "url": f"/api/content/photos/{photo.digest}/",
            "hash": photo.digest,
            "focus": [photo.focus_x / 100, photo.focus_y / 100],
            "alt": dish_names[dish] if dish is not None else photo.alt,
        }

    body = {"text": text, "menu": menu, "images": images}
    version = ""
    if any(body.values()):
        version = hashlib.sha256(json.dumps(body, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]
    return {"version": version, **body}
