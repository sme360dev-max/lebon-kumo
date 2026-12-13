from django.http import Http404, HttpResponse, JsonResponse
from django.views.decorators.http import require_GET

from .models import SitePhoto
from .payload import content_payload


@require_GET
def content(request):
    """What the café changed on the website, for its build. Nothing private: all of it ends up on the site."""
    response = JsonResponse(content_payload())
    response["Cache-Control"] = "no-store"
    return response


@require_GET
def photo(request, digest):
    """An uploaded photo, for the website's build and the admin's previews."""
    found = SitePhoto.objects.filter(digest=digest).first()
    if found is None:
        raise Http404
    response = HttpResponse(bytes(found.data), content_type=found.content_type)
    response["Cache-Control"] = "public, max-age=31536000, immutable"
    response["X-Content-Type-Options"] = "nosniff"
    return response
