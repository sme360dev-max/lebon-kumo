"""Uploaded photos: checked, turned upright, stripped of their metadata (a phone's photo carries its
GPS position) and brought down to a size the website's build can crop from."""

import hashlib
from io import BytesIO

from django.core.exceptions import ValidationError
from PIL import Image, ImageOps, UnidentifiedImageError

from .models import SitePhoto

MAX_BYTES = 15 * 1024 * 1024
MAX_PIXELS = 60_000_000
# a PNG or WebP is decoded whole, and the server has 512 MB for everything
MAX_PIXELS_WHOLE = 12_500_000
MAX_SIDE = 2400
MIN_PHOTO_SIDE = 600
MIN_CUTOUT_SIDE = 400
FOCUS = (
    ("50,50", "Centre"),
    ("50,0", "Top"),
    ("50,100", "Bottom"),
    ("0,50", "Left"),
    ("100,50", "Right"),
)


def prepare(upload, cutout=False):
    """The uploaded file as (bytes, content type, width, height), or a ValidationError that says what to do."""
    if upload.size > MAX_BYTES:
        raise ValidationError("This photo is over 15 MB. Save a smaller copy and upload that.")
    try:
        image = Image.open(upload, formats=("JPEG", "PNG", "WEBP"))
    except UnidentifiedImageError:
        raise ValidationError("Upload a JPG, PNG or WebP. An iPhone HEIC photo has to be saved as JPG first.") from None
    except (Image.DecompressionBombError, OSError, ValueError):
        raise ValidationError("This photo could not be read. Save it again as JPG and upload that.") from None
    if image.width * image.height > (MAX_PIXELS if image.format == "JPEG" else MAX_PIXELS_WHOLE):
        raise ValidationError("This photo has too many pixels. Save a copy about 2400 pixels wide and upload that.")
    if not cutout and min(image.size) < MIN_PHOTO_SIDE:
        raise ValidationError(f"This photo is too small ({image.width} × {image.height}). Both sides need at least {MIN_PHOTO_SIDE} pixels.")
    if cutout and max(image.size) < MIN_CUTOUT_SIDE:
        raise ValidationError(f"This picture is too small ({image.width} × {image.height}). The long side needs at least {MIN_CUTOUT_SIDE} pixels.")
    try:
        if image.format == "JPEG":
            image.draft("RGB", (MAX_SIDE, MAX_SIDE))  # decode a huge photo at a fraction of its size
        # smaller before anything else: every step below makes a copy
        image.thumbnail((MAX_SIDE, MAX_SIDE), Image.Resampling.LANCZOS)
        image = ImageOps.exif_transpose(image)
        image = image.convert("RGBA" if image.has_transparency_data else "RGB")
    except (OSError, ValueError, SyntaxError):
        raise ValidationError("This photo could not be read. Save it again as JPG and upload that.") from None
    if cutout and (image.mode != "RGBA" or image.getchannel("A").getextrema()[0] > 10):
        raise ValidationError("This place needs a cut-out: a PNG or WebP with a transparent background.")
    out = BytesIO()
    if cutout:
        image.save(out, "WEBP", quality=92, method=4)
        kind = "image/webp"
    else:
        if image.mode == "RGBA":
            paper = Image.new("RGB", image.size, "#f4f8fb")
            paper.paste(image, mask=image.getchannel("A"))
            image = paper
        image.save(out, "JPEG", quality=90)
        kind = "image/jpeg"
    return out.getvalue(), kind, image.width, image.height


def save_photo(slot, prepared=None, focus="50,50", alt="", remove=False):
    """Store, change or remove the photo in one place of the website. Returns True when something changed."""
    photo = SitePhoto.objects.filter(slot=slot).defer("data").first()
    if prepared is None:
        if photo is None:
            return False
        if remove:
            photo.delete()
            return True
    x, y = (int(part) for part in (focus or "50,50").split(","))
    if prepared is None:
        if (photo.focus_x, photo.focus_y, photo.alt) == (x, y, alt):
            return False
        photo.focus_x, photo.focus_y, photo.alt = x, y, alt
        photo.save(update_fields=("focus_x", "focus_y", "alt", "updated_at"))
        return True
    data, kind, width, height = prepared
    SitePhoto.objects.update_or_create(slot=slot, defaults={
        "data": data, "content_type": kind, "digest": hashlib.sha256(data).hexdigest(),
        "width": width, "height": height, "focus_x": x, "focus_y": y, "alt": alt,
    })
    return True


def focus_value(photo):
    return f"{photo.focus_x},{photo.focus_y}" if photo else "50,50"
