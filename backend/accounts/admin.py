from django.conf import settings
from django.contrib import admin
from django.db.models import Count, Q
from django.utils.html import format_html

from config.admin_helpers import two_lines

from .models import Account


@admin.register(Account)
class AccountAdmin(admin.ModelAdmin):
    list_display = ("member", "phone", "passport", "orders_count", "active_chip", "created_at")
    list_display_links = ("member",)
    list_filter = ("is_active", "created_at")
    search_fields = ("name", "email", "phone")
    readonly_fields = ("id", "created_at", "updated_at")
    exclude = ("password",)
    fieldsets = (
        ("Member", {"fields": ("name", "email", "phone", "birthday")}),
        ("Website account", {"fields": ("is_active",), "description": "Untick to stop this member signing in. Their bookings and orders stay."}),
        ("Activity", {"fields": ("id", "created_at", "updated_at"), "classes": ("collapse",)}),
    )

    def has_add_permission(self, request):
        return False  # members sign up on the website

    def get_queryset(self, request):
        return super().get_queryset(request).annotate(
            on_card=Count("stamps", filter=Q(stamps__redemption__isnull=True), distinct=True),
            order_total=Count("orders", distinct=True),
        )

    @admin.display(description="Member", ordering="name")
    def member(self, obj):
        return two_lines(obj.name, obj.email)

    @admin.display(description="Passport", ordering="on_card")
    def passport(self, obj):
        target = settings.PASSPORT_STAMPS_FOR_REWARD
        dots = format_html("".join('<i class="is-on"></i>' if i < obj.on_card else "<i></i>" for i in range(target)))
        return format_html('<span class="hv-passport-dots" title="{} of {}">{}</span>', obj.on_card, target, dots)

    @admin.display(description="Orders", ordering="order_total")
    def orders_count(self, obj):
        return obj.order_total

    @admin.display(description="Account", ordering="is_active")
    def active_chip(self, obj):
        label, tone = ("Active", "good") if obj.is_active else ("Inactive", "quiet")
        return format_html('<span class="hv-chip hv-chip-{}">{}</span>', tone, label)
