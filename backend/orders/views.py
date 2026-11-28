from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from accounts.auth import account_required
from config.api import bad_request, error, new_reference, payload
from config.email import notify_order
from menu.models import MenuItem
from passport.logic import add_stamp, passport_json

from .models import Order

MAX_QTY = 20


def order_json(order):
    return {
        "reference": order.reference, "createdAt": order.created_at.isoformat(), "status": order.status,
        "statusLabel": order.get_status_display(), "lines": order.lines, "totalCents": order.total_cents,
        "notes": order.notes,
    }


@csrf_exempt
@require_POST
@account_required
def order_create(request):
    """Body: {"lines": [{"id": "<menu item id>", "qty": 2}], "notes": ""}. Prices come from the database."""
    data = payload(request)
    if data is None or not isinstance(data.get("lines"), list):
        return bad_request()
    wanted = {}
    for line in data["lines"][:50]:
        if not isinstance(line, dict) or not isinstance(line.get("id"), str):
            return bad_request()
        qty = line.get("qty")
        if not isinstance(qty, int) or isinstance(qty, bool) or not 1 <= qty <= MAX_QTY:
            return error(f"Quantities are 1 to {MAX_QTY}.")
        wanted[line["id"]] = min(MAX_QTY, wanted.get(line["id"], 0) + qty)
    if not wanted:
        return error("Your order is empty.")

    items = {i.item_id: i for i in MenuItem.objects.filter(item_id__in=wanted)}
    missing = [item_id for item_id in wanted if item_id not in items]
    if missing:
        return error("Some items are no longer on the menu. Please refresh the page.", errors={"items": missing})
    sold_out = [items[item_id].name for item_id in wanted if not items[item_id].is_available]
    if sold_out:
        return error(f"Sold out today: {', '.join(sold_out)}. Remove it to order.", status=409, errors={"soldOut": sold_out})

    lines = []
    for item_id, qty in wanted.items():
        item = items[item_id]
        lines.append({
            "id": item_id, "name": item.name, "qty": qty,
            "priceCents": item.price_cents, "subtotalCents": item.price_cents * qty,
        })
    notes = str(data.get("notes") or "").strip()[:500]

    with transaction.atomic():
        order = Order.objects.create(
            reference=new_reference("LO", Order), account=request.account, lines=lines,
            total_cents=sum(line["subtotalCents"] for line in lines), notes=notes,
        )
        stamped = add_stamp(request.account, lines[0]["name"], order=order)
        transaction.on_commit(lambda: notify_order(order))
    return JsonResponse(
        {"order": order_json(order), "stamped": stamped, "passport": passport_json(request.account)}, status=201
    )
