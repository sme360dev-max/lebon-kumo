"""Small helpers shared by every JSON view."""

import json
import logging
import secrets

from django.db import DatabaseError, connection
from django.http import JsonResponse
from django.utils import timezone

logger = logging.getLogger(__name__)

# no 0/O or 1/I, so a reference read out over the phone is never ambiguous
_REFERENCE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def payload(request):
    """The JSON body as a dict, or None when it is not a JSON object."""
    try:
        data = json.loads(request.body or b"{}")
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None
    return data if isinstance(data, dict) else None


def error(message, status=400, errors=None):
    body = {"error": message}
    if errors:
        body["errors"] = errors
    return JsonResponse(body, status=status)


def bad_request():
    return error("The request could not be read.")


def new_reference(prefix, model):
    """A short, unique, human-friendly reference such as LB-7KQ2MX."""
    while True:
        ref = f"{prefix}-" + "".join(secrets.choice(_REFERENCE_ALPHABET) for _ in range(6))
        if not model.objects.filter(reference=ref).exists():
            return ref


def health(request):
    """Readiness probe (Render): healthy only when the database answers."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except DatabaseError:
        logger.exception("Health check database query failed")
        return JsonResponse({"status": "error", "database": "unavailable"}, status=503)
    return JsonResponse({"status": "ok", "database": "ok", "time": timezone.now().isoformat()})
