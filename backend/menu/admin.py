from django import forms
from django.contrib import admin, messages
from django.db import transaction
from django.urls import reverse
from django.utils.html import format_html

from content import publishing
from content.models import SitePhoto
from content.photos import FOCUS, focus_value, prepare, save_photo
from content.schema import DISH

from .models import MenuItem, MenuSection


class MenuItemForm(forms.ModelForm):
    """The dish, and its photo on the website's menu (content.SitePhoto, "dish--<website id>")."""

    photo = forms.FileField(
        label="New photo", required=False, widget=forms.FileInput(attrs={"accept": "image/jpeg,image/png,image/webp"}),
        help_text="JPG, PNG or WebP, at least 600 pixels each way. The menu shows a small square of it, and the whole photo when the dish is opened.",
    )
    photo_focus = forms.ChoiceField(label="Keep in view", choices=FOCUS, required=False, help_text="The part of the photo that stays when it is cropped.")
    photo_remove = forms.BooleanField(label="Remove this photo", required=False, help_text="The menu goes back to the original picture, or to no picture.")

    class Meta:
        model = MenuItem
        fields = "__all__"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.site_photo = SitePhoto.objects.filter(slot=DISH + self.instance.item_id).defer("data").first() if self.instance.item_id else None
        self.initial["photo_focus"] = focus_value(self.site_photo)

    def clean_photo(self):
        upload = self.cleaned_data.get("photo")
        return prepare(upload) if upload else None


class MenuItemInline(admin.TabularInline):
    model = MenuItem
    fields = ("name", "price", "is_available", "order")
    extra = 0
    show_change_link = True


@admin.register(MenuSection)
class MenuSectionAdmin(admin.ModelAdmin):
    list_display = ("name", "item_count", "sold_out", "order")
    list_editable = ("order",)
    prepopulated_fields = {"slug": ("name",)}
    inlines = [MenuItemInline]

    @admin.display(description="Items")
    def item_count(self, obj):
        return obj.items.count()

    @admin.display(description="Sold out")
    def sold_out(self, obj):
        n = obj.items.filter(is_available=False).count()
        return format_html('<span class="hv-chip hv-chip-{}">{}</span>', "warn" if n else "quiet", n)


@admin.register(MenuItem)
class MenuItemAdmin(admin.ModelAdmin):
    class Media:
        css = {"all": ("content/website-content.css",)}

    form = MenuItemForm
    list_display = ("name", "section", "price", "is_available", "updated_at")
    list_editable = ("price", "is_available")
    list_filter = ("section", "is_available")
    search_fields = ("name", "description", "item_id")
    list_select_related = ("section",)
    list_per_page = 100
    readonly_fields = ("item_id", "updated_at", "current_photo")
    fieldsets = (
        ("Today", {"fields": ("price", "is_available"), "description": "Changes show on the website the next time a page is opened. Untick Available to show it as sold out today."}),
        ("On the menu", {"fields": ("name", "section", "description", "current_photo", "photo", "photo_focus", "photo_remove"), "description": "The name, the description and the photo reach the website when you press Publish on the Website content page."}),
        ("Details", {"fields": ("item_id", "order", "updated_at"), "classes": ("collapse",)}),
    )

    @admin.display(description="Photo now")
    def current_photo(self, obj):
        photo = SitePhoto.objects.filter(slot=DISH + obj.item_id).defer("data").first() if obj and obj.item_id else None
        if photo is None:
            return "The website's original picture"
        return format_html('<img class="wc-dish" src="{}" alt="" style="object-position:{}% {}%">', reverse("content-photo", args=[photo.digest]), photo.focus_x, photo.focus_y)

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        data = form.cleaned_data
        photo_changed = "photo" in data and obj.item_id and save_photo(DISH + obj.item_id, data.get("photo"), data.get("photo_focus"), remove=data.get("photo_remove", False))
        if publishing.has_local_website():
            # the website reads the dish through the API, so only once it is really saved
            transaction.on_commit(lambda: publishing.refresh_after_save(request))
        elif photo_changed or {"name", "description"} & set(form.changed_data):
            messages.info(request, format_html('Publish on <a href="{}">Website content</a> to put the new text or photo on the website.', reverse("admin:content_contenttext_changelist")))
