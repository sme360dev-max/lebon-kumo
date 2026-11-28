"""Error responses. Under /api/ the website gets JSON it can show; anywhere else (the admin) a page
in the admin's own look (config/templates/error.html)."""

from django.http import JsonResponse
from django.shortcuts import render

PAGES = {
    400: ("Bad request", "That request couldn't be read.", "Go back and try again; if it keeps happening, sign in again."),
    403: ("No access", "You don't have access to this page.", "Sign in with an account that can open it, or ask the owner."),
    404: ("Page not found", "This page isn't here.", "The link may be old, or the item was deleted."),
    500: ("Something went wrong", "Something broke on our side.", "It has been logged. Try again in a moment."),
}

API_MESSAGES = {
    400: "The request could not be read.",
    403: "You don't have access to this.",
    404: "Not found.",
    405: "That method isn't allowed here.",
    500: "Something went wrong on our side. Please try again in a moment.",
}


def _respond(request, status, detail=None):
    if request.path.startswith("/api/"):
        return JsonResponse({"error": API_MESSAGES[status]}, status=status)
    eyebrow, title, line = PAGES[status]
    context = {"status": status, "eyebrow": eyebrow, "title": title, "line": detail or line}
    # a plain render: a 500 may come from the database, so nothing here needs it
    return render(request, "error.html", context, status=status)


def bad_request(request, exception=None):
    return _respond(request, 400)


def permission_denied(request, exception=None):
    return _respond(request, 403)


def page_not_found(request, exception=None):
    return _respond(request, 404)


def server_error(request):
    return _respond(request, 500)


def csrf_failure(request, reason=""):
    return _respond(request, 403, "This form expired. Go back, refresh the page and try again.")
