from django.db.models import Max
from django.http import JsonResponse
from django.views.decorators.http import require_GET

from .models import MenuItem


def item_json(item):
    return {
        "id": item.item_id,
        "name": item.name,
        "section": item.section.name,
        "description": item.description,
        "price": float(item.price),
        "available": item.is_available,
    }


@require_GET
def menu_list(request):
    """Prices and availability for the website. Never cached, so an edit in the admin shows on the next page load."""
    items = MenuItem.objects.select_related("section")
    stamp = items.aggregate(m=Max("updated_at"))["m"]
    response = JsonResponse({"items": [item_json(i) for i in items], "updatedAt": stamp.isoformat() if stamp else None})
    response["Cache-Control"] = "no-store"
    return response
