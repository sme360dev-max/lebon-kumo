from django.db import models


class Redemption(models.Model):
    """A full card turned into a free coffee. The stamps it used point to it."""

    account = models.ForeignKey("accounts.Account", on_delete=models.CASCADE, related_name="redemptions")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)
        verbose_name = "Free coffee redeemed"
        verbose_name_plural = "Free coffees redeemed"

    def __str__(self):
        return f"{self.account.name} · {self.created_at:%d/%m/%Y}"


class Stamp(models.Model):
    """One purchase = one stamp. Stamps with no redemption are on the current card."""

    account = models.ForeignKey("accounts.Account", on_delete=models.CASCADE, related_name="stamps")
    item = models.CharField("What it was for", max_length=80)
    order = models.ForeignKey("orders.Order", null=True, blank=True, on_delete=models.SET_NULL, related_name="stamps")
    redemption = models.ForeignKey(Redemption, null=True, blank=True, on_delete=models.SET_NULL, related_name="stamps")
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ("created_at", "id")

    def __str__(self):
        return f"{self.account.name} · {self.item}"
