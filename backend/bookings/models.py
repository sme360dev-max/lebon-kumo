from django.db import models


class Status(models.TextChoices):
    NEW = "new", "New"
    CONTACTED = "contacted", "Contacted"
    CONFIRMED = "confirmed", "Confirmed"
    CANCELLED = "cancelled", "Cancelled"


class TableBooking(models.Model):
    """A table request (1-8 guests) from /book. The café calls to confirm."""

    reference = models.CharField(max_length=12, unique=True, editable=False)
    account = models.ForeignKey(
        "accounts.Account", null=True, blank=True, on_delete=models.SET_NULL, related_name="bookings"
    )
    name = models.CharField(max_length=60)
    phone = models.CharField(max_length=20)
    email = models.EmailField(blank=True)
    date = models.DateField()
    time = models.TimeField()
    guests = models.PositiveSmallIntegerField()
    notes = models.TextField(blank=True)
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.NEW, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ("-created_at",)
        verbose_name = "Table booking"
        verbose_name_plural = "Table bookings"

    def __str__(self):
        return f"{self.reference} · {self.name} · {self.date:%d/%m} {self.time:%H:%M} · {self.guests}"


class Enquiry(models.Model):
    """A function (9-40 guests) or catering (10-200 people) quote request."""

    class Kind(models.TextChoices):
        FUNCTION = "function", "Function"
        CATERING = "catering", "Catering"

    reference = models.CharField(max_length=12, unique=True, editable=False)
    account = models.ForeignKey(
        "accounts.Account", null=True, blank=True, on_delete=models.SET_NULL, related_name="enquiries"
    )
    kind = models.CharField(max_length=10, choices=Kind.choices)
    summary = models.CharField(max_length=200)
    people = models.PositiveSmallIntegerField()
    date = models.DateField()
    time = models.TimeField()
    phone = models.CharField(max_length=20)
    email = models.EmailField(blank=True)
    notes = models.TextField(blank=True)
    details = models.JSONField(default=dict, blank=True, help_text="Package or platters chosen.")
    status = models.CharField(max_length=12, choices=Status.choices, default=Status.NEW, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ("-created_at",)
        verbose_name = "Function / catering enquiry"
        verbose_name_plural = "Function / catering enquiries"

    def __str__(self):
        return f"{self.reference} · {self.get_kind_display()} · {self.summary}"
