"""Email to the café: Brevo's HTTPS API as a Django email backend, and the three alerts
(templates in config/templates/emails/: HTML in Le Bon's colours, with a plain-text twin)."""

import logging
import re
import threading
from email.utils import parseaddr

import requests
from django.conf import settings
from django.core.mail import EmailMultiAlternatives
from django.core.mail.backends.base import BaseEmailBackend
from django.template.loader import render_to_string
from django.utils import timezone

logger = logging.getLogger(__name__)


class BrevoEmailBackend(BaseEmailBackend):
    """Send Django email messages through Brevo (no SMTP needed on Render)."""

    def send_messages(self, email_messages):
        sent = 0
        for message in email_messages:
            sender_name, sender_email = parseaddr(message.from_email or settings.DEFAULT_FROM_EMAIL)
            payload = {
                "sender": {"name": sender_name or "Le Bon", "email": sender_email},
                "to": [{"email": address} for address in message.to],
                "subject": message.subject,
                "textContent": message.body,
            }
            for content, mimetype in getattr(message, "alternatives", None) or ():
                if mimetype == "text/html":
                    payload["htmlContent"] = content
            if message.reply_to:
                payload["replyTo"] = {"email": message.reply_to[0]}
            try:
                response = requests.post(
                    settings.BREVO_API_URL,
                    headers={"api-key": settings.BREVO_API_KEY, "accept": "application/json"},
                    json=payload,
                    timeout=12,
                )
                response.raise_for_status()
                sent += 1
            except requests.RequestException:
                logger.exception("Brevo failed to send an email")
                if not self.fail_silently:
                    raise
        return sent


def _send(subject, text, html, reply_to=None):
    if not settings.NOTIFICATION_EMAILS:
        return
    message = EmailMultiAlternatives(
        subject=subject, body=text, to=settings.NOTIFICATION_EMAILS, reply_to=[reply_to] if reply_to else None
    )
    message.attach_alternative(html, "text/html")
    try:
        message.send(fail_silently=False)
    except Exception:  # an email problem must never lose the booking or the order
        logger.exception("Notification email failed: %s", subject)


def notify(subject, template, context, reply_to=None):
    """Render now (in the request), send in the background so nobody waits on the email provider."""
    if not settings.NOTIFICATION_EMAILS:
        return
    text = render_to_string(f"emails/{template}.txt", context)
    html = render_to_string(f"emails/{template}.html", context)
    threading.Thread(target=_send, args=(subject, text, html, reply_to), daemon=True).start()


# ── shared wording ──

def admin_link(path):
    return f"{settings.PUBLIC_BACKEND_URL}/admin/{path}"


def _clock(t):
    return f"{t.strftime('%I').lstrip('0')}:{t:%M} {t:%p}"


def _when(day):
    days = (day - timezone.localdate()).days
    return {0: "Today", 1: "Tomorrow"}.get(days, f"In {days} days" if days > 1 else "In the past")


def _received(moment):
    moment = timezone.localtime(moment)
    return f"{moment.day} {moment:%b %Y}, {_clock(moment)}"


def _contact(phone, email):
    return {
        "phone_href": "tel:" + re.sub(r"[^\d+]", "", phone) if phone else "",
        "email_href": f"mailto:{email}" if email else "",
    }


def _date(day):
    return {"month": f"{day:%b}".upper(), "date_long": f"{day:%A} {day.day} {day:%B %Y}", "when_label": _when(day)}


# ── the three alerts ──

def notify_booking(b):
    guests = f"{b.guests} guest{'' if b.guests == 1 else 's'}"
    context = {
        "b": b, **_date(b.date), **_contact(b.phone, b.email),
        "time_label": _clock(b.time), "guests_label": guests, "time_guests": f"{_clock(b.time)} · {guests}",
        "member": f"{b.account.name} (signed in)" if b.account_id else "",
        "received": _received(b.created_at),
        "admin_url": admin_link(f"bookings/tablebooking/{b.pk}/change/"),
        "list_url": admin_link("bookings/tablebooking/?status__exact=new"),
    }
    subject = f"New table request · {b.name} · {b.date:%a} {b.date.day} {b.date:%b}, {_clock(b.time)} · {guests}"
    notify(subject, "booking", context, reply_to=b.email or None)


def notify_enquiry(e):
    people = f"{e.people} {'guests' if e.kind == 'function' else 'people'}"
    context = {
        "e": e, **_date(e.date), **_contact(e.phone, e.email),
        "kind": e.get_kind_display(), "time_label": _clock(e.time), "people_label": people,
        "time_people": f"{_clock(e.time)} · {people}",
        "details": [(str(k).replace("_", " ").capitalize(), v) for k, v in e.details.items()],
        "received": _received(e.created_at),
        "admin_url": admin_link(f"bookings/enquiry/{e.pk}/change/"),
    }
    notify(f"New {e.get_kind_display().lower()} quote · {e.summary} · {e.date:%a} {e.date.day} {e.date:%b}", "enquiry", context, reply_to=e.email or None)


def notify_order(o):
    from passport.logic import current_stamps, target

    account = o.account
    lines = [
        {**line, "each": f"${line['priceCents'] / 100:.2f}", "amount": f"${line['subtotalCents'] / 100:.2f}"}
        for line in o.lines
    ]
    stamps = current_stamps(account).count()
    context = {
        "o": o, "lines": lines, "item_count": sum(line["qty"] for line in o.lines), **_contact(account.phone, account.email),
        "passport": f"{stamps} of {target()} stamps" + (" · card full, free coffee ready" if stamps >= target() else ""),
        "received": _received(o.created_at),
        "admin_url": admin_link(f"orders/order/{o.pk}/change/"),
    }
    notify(f"New pickup order {o.reference} · {account.name} · {o.total_display}", "order", context, reply_to=account.email)
