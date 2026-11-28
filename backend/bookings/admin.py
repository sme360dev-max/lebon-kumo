from django.contrib import admin
from django.utils.formats import date_format, time_format
from django.utils.html import format_html, format_html_join

from config.admin_helpers import chip, ref, status_action, two_lines

from .models import Enquiry, Status, TableBooking

STATUS_ACTIONS = (
    status_action(Status.CONTACTED, "contacted"),
    status_action(Status.CONFIRMED, "confirmed"),
    status_action(Status.CANCELLED, "cancelled"),
)


@admin.register(TableBooking)
class TableBookingAdmin(admin.ModelAdmin):
    list_display = ("guest", "visit", "party", "status_chip", "reference_code", "created_at")
    list_display_links = ("guest",)
    list_filter = ("status", "date")
    search_fields = ("reference", "name", "phone", "email")
    date_hierarchy = "date"
    ordering = ("-created_at",)
    list_per_page = 30
    actions = STATUS_ACTIONS
    readonly_fields = ("reference", "account", "created_at")
    fieldsets = (
        ("Guest", {"fields": ("name", "phone", "email", "account")}),
        ("Table", {"fields": (("date", "time"), "guests", "notes")}),
        ("Status", {"fields": ("status", "reference", "created_at"), "description": "Call the guest, then set Confirmed (or Cancelled). The member sees this status on their account."}),
    )

    def save_model(self, request, obj, form, change):
        if not obj.reference:  # a phone booking added here
            from config.api import new_reference

            obj.reference = new_reference("LB", TableBooking)
        super().save_model(request, obj, form, change)

    @admin.display(description="Guest", ordering="name")
    def guest(self, obj):
        return two_lines(obj.name, obj.phone + (f" · {obj.email}" if obj.email else ""))

    @admin.display(description="When", ordering="date")
    def visit(self, obj):
        return two_lines(date_format(obj.date, "l j F"), time_format(obj.time, "g:i A"))

    @admin.display(description="Party", ordering="guests")
    def party(self, obj):
        return format_html('<span class="hv-party-size">{} <span>{}</span></span>', obj.guests, "guest" if obj.guests == 1 else "guests")

    @admin.display(description="Status", ordering="status")
    def status_chip(self, obj):
        return chip(obj)

    @admin.display(description="Reference", ordering="reference")
    def reference_code(self, obj):
        return ref(obj.reference)


@admin.register(Enquiry)
class EnquiryAdmin(admin.ModelAdmin):
    list_display = ("request", "visit", "people", "contact", "status_chip", "reference_code")
    list_display_links = ("request",)
    list_filter = ("kind", "status", "date")
    search_fields = ("reference", "summary", "phone", "email")
    date_hierarchy = "date"
    ordering = ("-created_at",)
    actions = STATUS_ACTIONS
    readonly_fields = ("reference", "account", "created_at", "chosen")
    exclude = ("details",)
    fieldsets = (
        ("Request", {"fields": ("kind", "summary", "people", ("date", "time"), "chosen", "notes")}),
        ("Contact", {"fields": ("phone", "email", "account")}),
        ("Status", {"fields": ("status", "reference", "created_at"), "description": "Call back with a quote, then set Contacted, Confirmed or Cancelled."}),
    )

    def save_model(self, request, obj, form, change):
        if not obj.reference:  # a request taken by phone, added here
            from config.api import new_reference

            obj.reference = new_reference("LQ", Enquiry)
        super().save_model(request, obj, form, change)

    @admin.display(description="Request", ordering="summary")
    def request(self, obj):
        return two_lines(obj.summary, obj.get_kind_display())

    @admin.display(description="When", ordering="date")
    def visit(self, obj):
        return two_lines(date_format(obj.date, "l j F"), time_format(obj.time, "g:i A"))

    @admin.display(description="Contact")
    def contact(self, obj):
        return two_lines(obj.phone, obj.email)

    @admin.display(description="Status", ordering="status")
    def status_chip(self, obj):
        return chip(obj)

    @admin.display(description="Reference", ordering="reference")
    def reference_code(self, obj):
        return ref(obj.reference)

    @admin.display(description="Chosen")
    def chosen(self, obj):
        if not obj.details:
            return "-"
        rows = format_html_join("", "<li><span>{}</span><b>{}</b></li>", ((str(k).capitalize(), v) for k, v in obj.details.items()))
        return format_html('<ul class="hv-order-lines">{}</ul>', rows)
