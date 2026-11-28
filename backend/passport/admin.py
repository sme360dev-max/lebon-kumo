from django import forms
from django.contrib import admin
from django.utils.html import format_html

from config.admin_helpers import ref, two_lines

from .logic import current_stamps, target
from .models import Redemption, Stamp


class StampForm(forms.ModelForm):
    class Meta:
        model = Stamp
        fields = ("account", "item")

    def clean(self):
        cleaned = super().clean()
        account = cleaned.get("account")
        if account and not self.instance.pk and current_stamps(account).count() >= target():
            raise forms.ValidationError(f"{account.name}'s card is already full: redeem the free coffee first.")
        return cleaned


@admin.register(Stamp)
class StampAdmin(admin.ModelAdmin):
    form = StampForm
    list_display = ("member", "item", "order_ref", "card", "created_at")
    list_display_links = ("member",)
    list_filter = ("created_at",)
    search_fields = ("account__name", "account__email", "item")
    list_select_related = ("account", "order")
    autocomplete_fields = ("account",)
    date_hierarchy = "created_at"

    def get_fields(self, request, obj=None):
        return ("account", "item") if obj is None else ("account", "item", "order", "redemption", "created_at")

    def get_readonly_fields(self, request, obj=None):
        return () if obj is None else ("account", "order", "redemption", "created_at")

    @admin.display(description="Member", ordering="account__name")
    def member(self, obj):
        return two_lines(obj.account.name, obj.account.email)

    @admin.display(description="Order", ordering="order__reference")
    def order_ref(self, obj):
        return ref(obj.order.reference) if obj.order else format_html('<span class="hv-muted">{}</span>', "At the counter")

    @admin.display(description="Card")
    def card(self, obj):
        label, tone = ("Current card", "info") if obj.redemption_id is None else ("Redeemed", "quiet")
        return format_html('<span class="hv-chip hv-chip-{}">{}</span>', tone, label)


@admin.register(Redemption)
class RedemptionAdmin(admin.ModelAdmin):
    list_display = ("member", "created_at")
    search_fields = ("account__name", "account__email")
    readonly_fields = ("account", "created_at")
    date_hierarchy = "created_at"

    def has_add_permission(self, request):
        return False  # members redeem on the website

    @admin.display(description="Member", ordering="account__name")
    def member(self, obj):
        return two_lines(obj.account.name, obj.account.email)
