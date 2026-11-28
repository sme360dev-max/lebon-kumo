import hashlib
import secrets
from datetime import timedelta
from functools import wraps

from django.http import JsonResponse
from django.utils import timezone

from .models import AccountToken

TOKEN_DAYS = 60


def token_digest(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def issue_token(account):
    raw = secrets.token_urlsafe(40)
    AccountToken.objects.create(
        account=account, token_hash=token_digest(raw), expires_at=timezone.now() + timedelta(days=TOKEN_DAYS)
    )
    return raw


def account_from_request(request):
    """The signed-in member for an `Authorization: Bearer <token>` header, else None."""
    scheme, _, raw = request.headers.get("Authorization", "").partition(" ")
    if scheme.lower() != "bearer" or not raw:
        return None
    token = (
        AccountToken.objects.select_related("account")
        .filter(token_hash=token_digest(raw), expires_at__gt=timezone.now(), account__is_active=True)
        .first()
    )
    if token is None:
        return None
    AccountToken.objects.filter(pk=token.pk).update(last_used_at=timezone.now())
    request.account_token = token
    return token.account


def account_required(view):
    @wraps(view)
    def wrapped(request, *args, **kwargs):
        account = account_from_request(request)
        if account is None:
            return JsonResponse({"error": "Please sign in to continue."}, status=401)
        request.account = account
        return view(request, *args, **kwargs)

    return wrapped
