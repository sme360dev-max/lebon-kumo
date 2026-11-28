from django.contrib import admin
from django.utils.html import format_html

from .models import MenuItem, MenuSection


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
    list_display = ("name", "section", "price", "is_available", "updated_at")
    list_editable = ("price", "is_available")
    list_filter = ("section", "is_available")
    search_fields = ("name", "description", "item_id")
    list_select_related = ("section",)
    list_per_page = 100
    readonly_fields = ("item_id", "updated_at")
    fieldsets = (
        (None, {"fields": ("name", "section", "description")}),
        ("On the website", {"fields": ("price", "is_available"), "description": "Changes show on the website the next time a page is opened. Untick Available to show it as sold out today."}),
        ("Details", {"fields": ("item_id", "order", "updated_at"), "classes": ("collapse",)}),
    )
