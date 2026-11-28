r"""
   \==================================================================
   \==   @ Henvo                                                    ==
   \==   @ author: Mai Quoc Viet                                    ==
   \==   @ project: knowledge                                       ==
   \==   @ copyright: (c) 2026 Henvo. All rights reserved.          ==
   \==================================================================
"""

from django import template
from django.utils import timezone
from django.utils.html import format_html
from django.templatetags.static import static

from admin_ui.nav import build_nav
from admin_ui.text_format import group_digits

register = template.Library()

ICON_SPRITE = "admin_ui/img/admin-icons.svg"

@register.simple_tag(takes_context=True)
def admin_nav(context):
    """The sidebar sections for the signed-in staff member, or none."""
    request = context.get("request")
    if request is None or not getattr(request.user, "is_staff", False):
        return []
    return build_nav(request)


@register.simple_tag
def icon(name, extra=""):
    """
    One glyph from the admin's own icon sprite.

    A sprite rather than an icon font: every glyph is drawn in the same 24-unit
    grid with the same stroke, takes its colour from the text around it, and
    nothing is fetched from a third party.
    """
    classes = f"hv-i {extra}".strip()
    return format_html(
        '<svg class="{}" aria-hidden="true" focusable="false"><use href="{}#{}"></use></svg>',
        classes,
        static(ICON_SPRITE),
        name,
    )


@register.filter
def initials(user):
    """Two letters for the avatar circle: first and last name, else the username."""
    first = (getattr(user, "first_name", "") or "").strip()
    last = (getattr(user, "last_name", "") or "").strip()
    if first or last:
        letters = (last[:1] + first[:1]) if last and first else (first or last)[:2]
    else:
        letters = (getattr(user, "username", "") or "?")[:2]
    return letters.upper()


@register.filter
def digits(value):
    """450000 as 450,000, for numbers set in running text."""
    return group_digits(value)


# The colour of a status chip, the same everywhere: waiting = amber, in hand = blue, done = green.
STATUS_TONES = {
    "new": "warn", "received": "warn",
    "contacted": "info", "preparing": "info",
    "confirmed": "good", "ready": "good", "completed": "live",
    "cancelled": "bad",
}


@register.filter
def status_tone(status):
    return STATUS_TONES.get(status, "quiet")

@register.simple_tag
def today_label():
    """Today at the venue (Adelaide), e.g. "Sunday 22 November 2026"."""
    today = timezone.localdate()
    return f"{today:%A} {today.day} {today:%B %Y}"


@register.simple_tag
def greeting():
    """A greeting based on the venue's local time (Adelaide)."""
    hour = timezone.localtime().hour
    if hour < 12:
        return "Good morning"
    if hour < 17:
        return "Good afternoon"
    return "Good evening"


@register.simple_tag
def lebon_dashboard():
    """The overview's figures and short lists, in a handful of small queries."""
    empty = {"bookings_new": 0, "tables_today": 0, "guests_today": 0, "enquiries_new": 0, "orders_open": 0,
             "orders_today": 0, "takings_today": "$0.00", "sold_out": 0, "members": 0, "members_week": 0,
             "upcoming": [], "orders": [], "enquiries": [], "cards": [], "redeemed_week": 0, "stamps_week": 0}
    try:
        from datetime import timedelta

        from django.db.models import Count, Q, Sum

        from accounts.models import Account
        from bookings.models import Enquiry, Status, TableBooking
        from menu.models import MenuItem
        from orders.models import Order
        from passport.models import Redemption, Stamp

        from django.conf import settings

        target = settings.PASSPORT_STAMPS_FOR_REWARD
        now = timezone.localtime()
        today = now.date()
        week_ago = now - timedelta(days=7)
        tables = TableBooking.objects.exclude(status=Status.CANCELLED)
        todays = tables.filter(date=today)
        open_orders = (Order.Status.RECEIVED, Order.Status.PREPARING, Order.Status.READY)
        orders_today = Order.objects.exclude(status=Order.Status.CANCELLED).filter(created_at__date=today)
        takings = orders_today.aggregate(total=Sum("total_cents"))["total"] or 0
        cards = (
            Account.objects.filter(is_active=True)
            .annotate(on_card=Count("stamps", filter=Q(stamps__redemption__isnull=True)))
            .filter(on_card__gt=0)
            .order_by("-on_card", "name")[:5]
        )
        return {
            "bookings_new": TableBooking.objects.filter(status=Status.NEW).count(),
            "tables_today": todays.count(),
            "guests_today": todays.aggregate(n=Sum("guests"))["n"] or 0,
            "enquiries_new": Enquiry.objects.filter(status=Status.NEW).count(),
            "orders_open": Order.objects.filter(status__in=open_orders).count(),
            "orders_today": orders_today.count(),
            "takings_today": f"${takings / 100:,.2f}",
            "sold_out": MenuItem.objects.filter(is_available=False).count(),
            "members": Account.objects.filter(is_active=True).count(),
            "members_week": Account.objects.filter(created_at__gte=week_ago).count(),
            "upcoming": list(tables.filter(date__gte=today).order_by("date", "time")[:6]),
            "orders": list(Order.objects.select_related("account").order_by("-created_at")[:5]),
            "enquiries": list(Enquiry.objects.exclude(status=Status.CANCELLED).order_by("-created_at")[:4]),
            "cards": [
                {"account": a, "stamps": a.on_card, "dots": [i < a.on_card for i in range(target)], "full": a.on_card >= target}
                for a in cards
            ],
            "target": target,
            "stamps_week": Stamp.objects.filter(created_at__gte=week_ago).count(),
            "redeemed_week": Redemption.objects.filter(created_at__gte=week_ago).count(),
        }
    except Exception:
        return empty