"""The kitchen screen and the 80 mm kitchen ticket for website pickup orders.

/admin/orders/order/kitchen/ stays open on a computer or tablet next to the kitchen
printer. Every few seconds it asks for the open orders, chimes when a new one comes in
and, when "Print tickets on this device" is on, prints each new order's ticket once.
Chrome started with --kiosk-printing sends the ticket straight to the default printer,
with no print dialog (see README, "Kitchen tickets").

Each ticket prints automatically once, however many screens are open: a screen first
claims the order (kitchen_printed_at goes from empty to now in a single UPDATE) and only
the screen that wins prints it. "Print" on a card or on the order page always prints,
marked COPY when the ticket already printed before.

Only the part between the two rules below differs between Lumi Lane, ŚOLE and Le Bon.
"""

from django.contrib import admin
from django.core.exceptions import PermissionDenied
from django.http import HttpResponseNotAllowed, HttpResponseRedirect, JsonResponse
from django.shortcuts import get_object_or_404
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils import timezone
from django.utils.formats import date_format
from django.views.decorators.clickjacking import xframe_options_sameorigin

from .models import Order

# ── Le Bon ─────────────────────────────────────────────────────────────────────

OPEN_STATUSES = (Order.Status.RECEIVED, Order.Status.PREPARING, Order.Status.READY)
# status -> (next status, button label) for the one button on each kitchen card.
NEXT_STEP = {
    Order.Status.RECEIVED: (Order.Status.PREPARING, "Start preparing"),
    Order.Status.PREPARING: (Order.Status.READY, "Ready for pickup"),
    Order.Status.READY: (Order.Status.COMPLETED, "Picked up"),
}
PAYMENT_LINE = "Due at pickup"


def orders():
    return Order.objects.select_related("account")


def open_orders():
    return orders().filter(status__in=OPEN_STATUSES).order_by("created_at", "pk")


def is_for_today(order, today):
    """Orders have no pickup time: they are made as soon as they come in."""
    return True


def ticket_data(order):
    placed = timezone.localtime(order.created_at)
    return {
        "id": order.pk,
        "number": order.reference,
        "name": order.account.name,
        "phone": order.account.phone,
        "pickupTime": None,  # "ASAP"
        "pickupDay": None,
        "placed": date_format(placed, "g:i A" if placed.date() == timezone.localdate() else "D j M, g:i A"),
        "lines": [{"qty": line.get("qty"), "name": line.get("name"), "option": ""} for line in order.lines],
        "notes": order.notes,
        "total": order.total_display,
        "status": order.status,
        "statusLabel": order.get_status_display(),
    }


def set_status(order, status):
    order.status = status
    order.save()  # Order.save() gives the Passport stamp back when an order is cancelled

# ─────────────────────────────────────────────────────────────────────────────

POLL_SECONDS = 8


def _require(request, action):
    if not request.user.has_perm(f"orders.{action}_order"):
        raise PermissionDenied


def _claim(pk):
    """True when this call is the first print of the order's ticket."""
    return bool(Order.objects.filter(pk=pk, kitchen_printed_at__isnull=True).update(kitchen_printed_at=timezone.now()))


def screen(request, admin_site):
    _require(request, "view")
    context = {
        **admin_site.each_context(request),
        "title": "Kitchen",
        "feed_url": reverse("admin:orders_order_kitchen_feed"),
        "list_url": reverse("admin:orders_order_changelist"),
        # "/0/" is swapped for the order id in the page's script.
        "print_url": reverse("admin:orders_order_kitchen_print", args=[0]),
        "ticket_url": reverse("admin:orders_order_kitchen_ticket", args=[0]),
        "status_url": reverse("admin:orders_order_kitchen_status", args=[0]),
        "poll_seconds": POLL_SECONDS,
        "time_zone": timezone.get_current_timezone_name(),
    }
    return TemplateResponse(request, "orders/kitchen_screen.html", context)


def feed(request):
    _require(request, "view")
    today = timezone.localdate()
    can_change = request.user.has_perm("orders.change_order")
    orders, later = [], 0
    for order in open_orders():
        if not is_for_today(order, today):
            later += 1
            continue
        step = NEXT_STEP.get(order.status)
        orders.append({
            **ticket_data(order),
            "printed": order.kitchen_printed_at is not None,
            "next": {"status": step[0], "label": step[1]} if step and can_change else None,
        })
    return JsonResponse({"orders": orders, "later": later, "now": timezone.now().isoformat()})


def print_ticket(request, pk):
    """POST: record that the ticket is being printed.

    auto=1 (the kitchen screen printing new orders) answers {"print": false} when another
    screen already printed it. Otherwise it always prints, marked COPY after the first time.
    A plain form post (the order page's button) goes on to the ticket page, which prints itself.
    """
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    _require(request, "view")
    order = get_object_or_404(Order, pk=pk)
    first = _claim(order.pk)
    if request.POST.get("auto") == "1":
        return JsonResponse({"print": first, "copy": False})
    if request.headers.get("Accept", "").startswith("application/json"):
        return JsonResponse({"print": True, "copy": not first})
    url = reverse("admin:orders_order_kitchen_ticket", args=[order.pk]) + "?autoprint=1" + ("" if first else "&copy=1")
    return HttpResponseRedirect(url)


@xframe_options_sameorigin  # the kitchen screen prints it from a hidden frame
def ticket(request, pk):
    _require(request, "view")
    order = get_object_or_404(orders(), pk=pk)
    context = {
        "brand": admin.site.site_header,
        "ticket": ticket_data(order),
        "copy": request.GET.get("copy") == "1",
        "autoprint": request.GET.get("autoprint") == "1",
        "printed_at": date_format(timezone.localtime(), "D j M, g:i A"),
        "payment_line": PAYMENT_LINE,
        "back_url": reverse("admin:orders_order_change", args=[order.pk]),
    }
    return TemplateResponse(request, "orders/kitchen_ticket.html", context)


def change_status(request, pk):
    if request.method != "POST":
        return HttpResponseNotAllowed(["POST"])
    _require(request, "change")
    order = get_object_or_404(Order, pk=pk)
    step = NEXT_STEP.get(order.status)
    if not step or request.POST.get("status") != step[0]:
        return JsonResponse({"ok": False, "error": "This order has already moved on. The screen will refresh."}, status=409)
    set_status(order, step[0])
    return JsonResponse({"ok": True, "status": order.status, "statusLabel": order.get_status_display()})


def urls(admin_site):
    """The kitchen URLs, mounted under the order admin by OrderAdmin.get_urls()."""
    wrap = admin_site.admin_view
    return [
        path("kitchen/", wrap(lambda request: screen(request, admin_site)), name="orders_order_kitchen"),
        path("kitchen/feed/", wrap(feed), name="orders_order_kitchen_feed"),
        path("kitchen/<int:pk>/print/", wrap(print_ticket), name="orders_order_kitchen_print"),
        path("kitchen/<int:pk>/ticket/", wrap(ticket), name="orders_order_kitchen_ticket"),
        path("kitchen/<int:pk>/status/", wrap(change_status), name="orders_order_kitchen_status"),
    ]
