from django.contrib import admin
from django.utils.html import format_html, format_html_join

from config.admin_helpers import chip, ref, status_action, two_lines

from . import kitchen
from .models import Order


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ("order_ref", "member", "items", "total", "status_chip", "created_at")
    list_display_links = ("order_ref",)
    list_filter = ("status", "created_at")
    search_fields = ("reference", "account__name", "account__email", "account__phone")
    list_select_related = ("account",)
    date_hierarchy = "created_at"
    list_per_page = 30
    actions = (
        status_action(Order.Status.PREPARING, "preparing"),
        status_action(Order.Status.READY, "ready for pickup"),
        status_action(Order.Status.COMPLETED, "picked up"),
        status_action(Order.Status.CANCELLED, "cancelled"),
    )
    readonly_fields = ("reference", "account", "order_lines", "notes", "created_at", "updated_at", "kitchen_printed_at")
    exclude = ("lines", "total_cents")
    fieldsets = (
        ("Order", {"fields": ("reference", "account", "order_lines", "notes")}),
        ("Status", {"fields": ("status", "created_at", "updated_at", "kitchen_printed_at"), "description": "Received → Preparing → Ready for pickup → Picked up. Cancelling gives the order's Passport stamp back."}),
    )

    change_form_template = "admin/orders/order/change_form.html"

    def has_add_permission(self, request):
        return False  # orders come from the website

    def get_urls(self):
        return kitchen.urls(self.admin_site) + super().get_urls()

    @admin.display(description="Order", ordering="reference")
    def order_ref(self, obj):
        return ref(obj.reference)

    @admin.display(description="Member", ordering="account__name")
    def member(self, obj):
        return two_lines(obj.account.name, obj.account.phone or obj.account.email)

    @admin.display(description="Items")
    def items(self, obj):
        return ", ".join(f"{line['qty']} × {line['name']}" for line in obj.lines)

    @admin.display(description="Total", ordering="total_cents")
    def total(self, obj):
        return format_html('<span class="hv-money">{}</span>', obj.total_display)

    @admin.display(description="Status", ordering="status")
    def status_chip(self, obj):
        return chip(obj)

    @admin.display(description="Items ordered")
    def order_lines(self, obj):
        rows = format_html_join(
            "", "<li><span>{} × {}</span><b>${}</b></li>",
            ((line["qty"], line["name"], f"{line['subtotalCents'] / 100:.2f}") for line in obj.lines),
        )
        return format_html('<ul class="hv-order-lines">{}<li class="is-total"><span>Due at pickup</span><b>{}</b></li></ul>', rows, obj.total_display)
