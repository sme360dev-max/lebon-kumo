from decimal import Decimal

from django.core.validators import MinValueValidator
from django.db import models


class MenuSection(models.Model):
    """A menu section as on the website (All Day Breakfast, Coffee, Iced...)."""

    name = models.CharField(max_length=60, unique=True)
    slug = models.SlugField(max_length=60, unique=True)
    order = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ("order", "id")

    def __str__(self):
        return self.name


class MenuItem(models.Model):
    """One dish or drink. `item_id` is the website's id: "<section-slug>--<name-slug>"."""

    section = models.ForeignKey(MenuSection, on_delete=models.CASCADE, related_name="items")
    item_id = models.CharField("Website id", max_length=120, unique=True)
    name = models.CharField(max_length=80)
    description = models.TextField(blank=True)
    price = models.DecimalField(max_digits=7, decimal_places=2, validators=[MinValueValidator(Decimal("0.01"))])
    is_available = models.BooleanField("Available", default=True, help_text="Untick to show it as sold out on the website.")
    order = models.PositiveSmallIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ("section__order", "order", "id")

    def __str__(self):
        return f"{self.name} ({self.section.name})"

    @property
    def price_cents(self):
        return int(round(self.price * 100))
