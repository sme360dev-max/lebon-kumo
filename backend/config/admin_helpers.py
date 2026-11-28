"""Small pieces the admin pages share: status chips, two-line cells, status actions."""

from django.contrib import admin, messages
from django.utils.html import format_html

from admin_ui.templatetags.admin_ui import status_tone


def chip(obj, field="status"):
    value = getattr(obj, field)
    label = getattr(obj, f"get_{field}_display")()
    return format_html('<span class="hv-chip hv-chip-{}">{}</span>', status_tone(value), label)


def two_lines(primary, secondary=""):
    if not secondary:
        return format_html("<strong>{}</strong>", primary)
    return format_html('<strong>{}</strong><span class="hv-cell-sub">{}</span>', primary, secondary)


def ref(value):
    return format_html('<span class="hv-ref">{}</span>', value)


def status_action(value, label):
    """A bulk action that sets the status of every selected row (saving each, so model rules run)."""

    @admin.action(description=f"Mark selected as {label}")
    def action(modeladmin, request, queryset):
        changed = 0
        for obj in queryset:
            if obj.status != value:
                obj.status = value
                obj.save()
                changed += 1
        modeladmin.message_user(request, f"{changed} marked as {label}.", messages.SUCCESS)

    action.__name__ = f"mark_{value}"
    return action
