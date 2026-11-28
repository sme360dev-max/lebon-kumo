"""The website's own rules (src/lib/booking.ts, src/lib/functions.ts), checked again on the server."""

import re
from datetime import date, time, timedelta

from django.utils import timezone

MAX_GUESTS = 8
MAX_DAYS_AHEAD = 60
FIRST_SEATING = time(7, 30)
LAST_SEATING = time(15, 0)
FUNCTION_GUESTS = (9, 40)
CATERING_PEOPLE = (10, 200)
EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")
AU_PHONE_RE = re.compile(r"^0[2-478]\d{8}$")


def normalise_phone(phone):
    return re.sub(r"^\+61", "0", re.sub(r"[\s().-]", "", phone))


def text(data, key, limit=None):
    value = str(data.get(key) or "").strip()
    return value[:limit] if limit else value


def parse_date(value):
    try:
        return date.fromisoformat(value) if re.fullmatch(r"\d{4}-\d{2}-\d{2}", value) else None
    except ValueError:
        return None


def parse_time(value):
    try:
        return time.fromisoformat(value) if re.fullmatch(r"\d{2}:\d{2}", value) else None
    except ValueError:
        return None


def check_phone(errors, phone, purpose):
    if not phone:
        errors["phone"] = f"We need a phone number to {purpose}."
    elif not AU_PHONE_RE.match(phone):
        errors["phone"] = "Enter an Australian number, e.g. 0412 345 678."


def check_email(errors, email):
    if email and not EMAIL_RE.match(email):
        errors["email"] = "That email doesn't look right."


def validate_table(data, now=None):
    """Returns (clean dict, errors)."""
    now = timezone.localtime(now or timezone.now())
    today = now.date()
    errors = {}
    name = text(data, "name")
    phone = normalise_phone(text(data, "phone"))
    email = text(data, "email")
    notes = text(data, "notes")
    if len(name) < 2:
        errors["name"] = "Please tell us your name."
    elif len(name) > 60:
        errors["name"] = "That name is a little long: 60 characters at most."
    check_phone(errors, phone, "confirm your table")
    check_email(errors, email)

    day = parse_date(text(data, "date"))
    if day is None:
        errors["date"] = "Pick a date."
    elif day < today:
        errors["date"] = "That date has already passed."
    elif day > today + timedelta(days=MAX_DAYS_AHEAD):
        errors["date"] = f"We take bookings up to {MAX_DAYS_AHEAD} days ahead."

    at = parse_time(text(data, "time"))
    if at is None:
        errors["time"] = "Pick a time."
    elif not FIRST_SEATING <= at <= LAST_SEATING:
        errors["time"] = "Tables are available 7:30am to 3:00pm."
    elif day == today and "date" not in errors and at <= now.time().replace(second=0, microsecond=0):
        errors["time"] = "That time has already passed today."

    try:
        guests = int(data.get("guests"))
    except (TypeError, ValueError):
        guests = 0
    if not 1 <= guests <= MAX_GUESTS:
        errors["guests"] = f"Tables seat 1 to {MAX_GUESTS}. For more, book a function."
    if len(notes) > 300:
        errors["notes"] = "Keep notes under 300 characters."
    clean = {"name": name, "phone": phone, "email": email, "date": day, "time": at, "guests": guests, "notes": notes}
    return clean, errors


def validate_enquiry(data, now=None):
    today = timezone.localtime(now or timezone.now()).date()
    errors = {}
    kind = text(data, "kind")
    if kind not in ("function", "catering"):
        return {}, {"kind": "Choose a function or catering."}
    low, high = FUNCTION_GUESTS if kind == "function" else CATERING_PEOPLE
    noun = "guests" if kind == "function" else "people"
    try:
        people = int(data.get("people"))
    except (TypeError, ValueError):
        people = 0
    if people < low:
        errors["people"] = f"{'Functions' if kind == 'function' else 'Catering'} start at {low} {noun}."
    elif people > high:
        errors["people"] = f"For more than {high} {noun}, please call us."
    day = parse_date(text(data, "date"))
    if day is None:
        errors["date"] = "Pick a day."
    elif day < today:
        errors["date"] = "That day has already passed."
    at = parse_time(text(data, "time"))
    if at is None:
        errors["time"] = "Pick a time."
    phone = normalise_phone(text(data, "phone"))
    check_phone(errors, phone, "call you with a quote")
    email = text(data, "email")
    check_email(errors, email)
    notes = text(data, "notes")
    if len(notes) > 500:
        errors["notes"] = "Keep notes under 500 characters."
    details = data.get("details") if isinstance(data.get("details"), dict) else {}
    details = {str(k)[:80]: v if isinstance(v, (int, float)) else str(v)[:120] for k, v in list(details.items())[:30]}
    clean = {
        "kind": kind, "people": people, "date": day, "time": at, "phone": phone, "email": email,
        "notes": notes, "summary": text(data, "summary", 200) or f"{kind.title()} for {people} {noun}", "details": details,
    }
    return clean, errors
