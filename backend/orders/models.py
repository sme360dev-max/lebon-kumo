from django.db import models


class Order(models.Model):
    """A pickup order request. Nothing is charged online: the member pays at the counter."""

    class Status(models.TextChoices):
        RECEIVED = "received", "Received"
        PREPARING = "preparing", "Preparing"
        READY = "ready", "Ready for pickup"
        COMPLETED = "completed", "Picked up"
        CANCELLED = "cancelled", "Cancelled"

    reference = models.CharField(max_length=12, unique=True, editable=False)
    account = models.ForeignKey("accounts.Account", on_delete=models.PROTECT, related_name="orders")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.RECEIVED, db_index=True)
    lines = models.JSONField(help_text="[{id, name, qty, priceCents, subtotalCents}] at the time of ordering")
    total_cents = models.PositiveIntegerField()
    notes = models.TextField(blank=True)
    kitchen_printed_at = models.DateTimeField(
        "Kitchen ticket printed", null=True, blank=True,
        help_text="Set the first time the 80 mm kitchen ticket prints, so the kitchen screen prints each order once.",
    )
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("-created_at",)
        verbose_name = "Pickup order"
        verbose_name_plural = "Pickup orders"

    def __str__(self):
        return f"{self.reference} · {self.account.name} · {self.total_display}"

    @property
    def total_display(self):
        return f"${self.total_cents / 100:.2f}"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if self.status == self.Status.CANCELLED:
            # a cancelled order gives its stamp back, unless that card was already redeemed
            self.stamps.filter(redemption__isnull=True).delete()
