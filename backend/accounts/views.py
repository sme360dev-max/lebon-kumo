from datetime import date

from django.contrib.auth.hashers import check_password, make_password
from django.db import transaction
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from bookings.serializers import booking_json, enquiry_json
from bookings.validation import EMAIL_RE
from config.api import bad_request, error, payload
from orders.views import order_json
from passport.logic import add_stamp, passport_json

from .auth import account_required, issue_token
from .models import Account


def account_json(account):
    data = {
        "name": account.name,
        "email": account.email,
        "since": timezone.localtime(account.created_at).date().isoformat(),
    }
    if account.phone:
        data["phone"] = account.phone
    if account.birthday:
        data["birthday"] = account.birthday.isoformat()
    return data


def _birthday(value):
    if value in (None, ""):
        return None, None
    try:
        day = date.fromisoformat(str(value))
    except ValueError:
        return None, "Enter a valid date."
    if day > timezone.localdate():
        return None, "That date is in the future."
    return day, None


@csrf_exempt
@require_POST
def register(request):
    data = payload(request)
    if data is None:
        return bad_request()
    name = str(data.get("name") or "").strip()
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    birthday, birthday_error = _birthday(data.get("birthday"))
    errors = {}
    if len(name) < 2 or len(name) > 60:
        errors["name"] = "Please tell us your name."
    if not EMAIL_RE.match(email) or len(email) > 254:
        errors["email"] = "Enter a valid email address."
    if len(password) < 8:
        errors["password"] = "Use at least 8 characters."
    if birthday_error:
        errors["birthday"] = birthday_error
    if errors:
        return error("Please check the highlighted details.", errors=errors)
    if Account.objects.filter(email__iexact=email).exists():
        return error("There's already an account with that email. Try signing in.", status=409,
                     errors={"email": "This email is already registered."})
    with transaction.atomic():
        account = Account.objects.create(email=email, name=name, password=make_password(password), birthday=birthday)
        add_stamp(account, "Welcome")  # a new member's first stamp is on the house
    return JsonResponse(
        {"token": issue_token(account), "account": account_json(account), "passport": passport_json(account)},
        status=201,
    )


@csrf_exempt
@require_POST
def login(request):
    data = payload(request)
    if data is None:
        return bad_request()
    email = str(data.get("email") or "").strip().lower()
    password = str(data.get("password") or "")
    account = Account.objects.filter(email__iexact=email, is_active=True).first()
    if account is None or not check_password(password, account.password):
        return error("That email and password don't match an account.", status=401)
    return JsonResponse({"token": issue_token(account), "account": account_json(account)})


@csrf_exempt
@require_POST
@account_required
def logout(request):
    request.account_token.delete()
    return JsonResponse({"ok": True})


@csrf_exempt
@require_http_methods(["GET", "PATCH"])
@account_required
def me(request):
    account = request.account
    if request.method == "GET":
        return JsonResponse({"account": account_json(account)})
    data = payload(request)
    if data is None:
        return bad_request()
    errors = {}
    name = str(data.get("name", account.name) or "").strip()
    email = str(data.get("email", account.email) or "").strip().lower()
    phone = str(data.get("phone", account.phone) or "").strip()
    if len(name) < 2 or len(name) > 60:
        errors["name"] = "Please tell us your name."
    if not EMAIL_RE.match(email):
        errors["email"] = "Enter a valid email address."
    elif Account.objects.filter(email__iexact=email).exclude(pk=account.pk).exists():
        errors["email"] = "Another account already uses that email."
    if len(phone) > 20:
        errors["phone"] = "That phone number is too long."
    birthday = account.birthday
    if "birthday" in data:
        birthday, birthday_error = _birthday(data.get("birthday"))
        if birthday_error:
            errors["birthday"] = birthday_error
    if errors:
        return error(next(iter(errors.values())), errors=errors)
    account.name, account.email, account.phone, account.birthday = name, email, phone, birthday
    account.save()
    return JsonResponse({"account": account_json(account)})


@require_GET
@account_required
def dashboard(request):
    """Everything the /account and /passport pages show, in one call."""
    account = request.account
    return JsonResponse({
        "account": account_json(account),
        "passport": passport_json(account),
        "bookings": [booking_json(b) for b in account.bookings.all()[:20]],
        "enquiries": [enquiry_json(e) for e in account.enquiries.all()[:20]],
        "orders": [order_json(o) for o in account.orders.all()[:20]],
    })
