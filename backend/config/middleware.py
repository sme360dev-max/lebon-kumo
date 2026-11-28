from django.conf import settings
from django.http import HttpResponse, JsonResponse


class ApiErrorMiddleware:
    """Under /api/ every error is JSON with an "error" sentence, even Django's own bare ones
    (405 from @require_POST, for example), so the website can always show something useful."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if (
            request.path.startswith("/api/")
            and response.status_code >= 400
            and "application/json" not in response.get("Content-Type", "")
        ):
            from .errors import API_MESSAGES

            message = API_MESSAGES.get(response.status_code, "Something went wrong. Please try again.")
            replacement = JsonResponse({"error": message}, status=response.status_code)
            if response.has_header("Allow"):
                replacement["Allow"] = response["Allow"]
            return replacement
        return response


class CorsMiddleware:
    """Let the website (another origin) call /api/. Bearer tokens, no cookies."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        origin = request.headers.get("Origin")
        allowed = bool(origin) and ("*" in settings.CORS_ALLOWED_ORIGINS or origin in settings.CORS_ALLOWED_ORIGINS)
        if request.method == "OPTIONS" and request.path.startswith("/api/"):
            response = HttpResponse(status=204)
        else:
            response = self.get_response(request)
        if allowed:
            response["Access-Control-Allow-Origin"] = origin
            response["Access-Control-Allow-Methods"] = "GET, POST, PUT, PATCH, DELETE, OPTIONS"
            response["Access-Control-Allow-Headers"] = "Content-Type, Authorization"
            response["Access-Control-Max-Age"] = "600"
            response["Vary"] = "Origin"
        return response
