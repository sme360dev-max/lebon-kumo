"""Publish: ask the website's host (a Cloudflare Pages deploy hook) to build the site again. The build
reads the saved content from /api/content/, so what is online is always a whole, checked website.

On a developer's computer there is nothing to publish: saving brings the content straight into website/,
where `npm run dev` shows it (`refresh_local`)."""

import json
import logging
import shutil
import subprocess
import threading
from datetime import timedelta

import requests
from django.conf import settings
from django.contrib import messages
from django.utils import timezone

from .models import Publish
from .payload import content_payload

logger = logging.getLogger(__name__)
BUILD_TIME = timedelta(minutes=12)

WEBSITE_DIR = settings.BASE_DIR.parent / "website"
PULL_SECONDS = 90  # a new photo is prepared in several sizes
_pulling = threading.Lock()


def can_publish():
    return bool(settings.WEBSITE_DEPLOY_HOOK_URL)


def publish(user):
    """Start a build. Returns True when the host accepted it."""
    ok = False
    try:
        ok = requests.post(settings.WEBSITE_DEPLOY_HOOK_URL, timeout=20).ok
    except requests.RequestException as problem:
        # the hook's address is a secret and requests puts it in its messages: log the kind only
        logger.error("Publishing the website failed: %s", type(problem).__name__)
    Publish.objects.create(user=user, version=content_payload()["version"], ok=ok)
    return ok


def has_local_website():
    """Saving also updates website/ beside this backend: local development only, and not when Publish is set up."""
    return settings.DEBUG and not can_publish() and (WEBSITE_DIR / "node_modules").is_dir()


def refresh_local():
    """Run `npm run content:pull` in website/. Returns True when website/ now has everything saved here."""
    node = shutil.which("node")
    if not node:
        logger.error("Updating website/ failed: node was not found")
        return False
    try:
        with _pulling:  # two saves at once must not write the same files
            subprocess.run([node, "scripts/pull-content.mjs", "--dev"], cwd=WEBSITE_DIR, timeout=PULL_SECONDS, check=True)
        # with --dev the script carries on with its old copy when it cannot reach the API, so look at what it wrote
        pulled = json.loads((WEBSITE_DIR / "public/content-version.json").read_text(encoding="utf-8"))
        return pulled.get("version") == content_payload()["version"]
    except (OSError, ValueError, subprocess.SubprocessError) as problem:
        logger.error("Updating website/ failed: %s", problem)
        return False


def refresh_after_save(request):
    """After a save in the admin. Also when nothing changed: Save is how to try again."""
    if has_local_website() and not refresh_local():
        messages.warning(request, "The website on this computer was not updated. Run npm run content:pull in website/ to see why.")


def online_version():
    """The content version the website online was built with, or None when it can't be told."""
    try:
        response = requests.get(f"{settings.WEBSITE_URL}/content-version.json", timeout=6, headers={"Cache-Control": "no-cache"})
        version = response.json().get("version") if response.ok else None
    except (requests.RequestException, ValueError, AttributeError):
        return None
    return version if isinstance(version, str) else None


def website_state():
    """"live": the website shows everything saved here; "building": published, on its way; "waiting":
    saved but not published; "unknown": the website could not be asked."""
    saved, online = content_payload()["version"], online_version()
    if online == saved:
        return "live"
    last = Publish.objects.first()
    if last and last.ok and last.version == saved and last.created_at > timezone.now() - BUILD_TIME:
        return "building"
    if online is None:
        return "unknown"
    return "waiting"
