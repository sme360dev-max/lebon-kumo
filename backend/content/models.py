from django.conf import settings
from django.db import models


class ContentText(models.Model):
    """One line of the website that the café changed. `key` is a field of data/schema.json.
    Lines that were never changed have no row: the website keeps its own copy of those."""

    key = models.CharField(max_length=120, unique=True)
    value = models.TextField()
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("key",)
        verbose_name = "website line"
        verbose_name_plural = "website content"

    def __str__(self):
        return self.key


class SitePhoto(models.Model):
    """A photo uploaded for the website, kept in the database: the disk on Render's free plan is wiped
    on every deploy. The website's build downloads it and prepares the sizes it shows, so visitors
    never load it from here. `slot` is an image of data/schema.json, or "dish--<menu item id>"."""

    slot = models.CharField(max_length=160, unique=True)
    data = models.BinaryField()
    content_type = models.CharField(max_length=20)
    digest = models.CharField(max_length=64, db_index=True)
    width = models.PositiveIntegerField()
    height = models.PositiveIntegerField()
    # which part stays in view when the photo is cropped to its place, in % from the left and the top
    focus_x = models.PositiveSmallIntegerField(default=50)
    focus_y = models.PositiveSmallIntegerField(default=50)
    alt = models.CharField("Description", max_length=160, blank=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("slot",)

    def __str__(self):
        return self.slot


class Publish(models.Model):
    """Each press of Publish: which version of the content, by whom, and whether the website's host took it."""

    created_at = models.DateTimeField(auto_now_add=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    version = models.CharField(max_length=16, blank=True)
    ok = models.BooleanField(default=False)

    class Meta:
        ordering = ("-created_at", "-id")
        verbose_name_plural = "publishes"
