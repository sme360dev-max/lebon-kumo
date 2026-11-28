"""Run on every deploy (render.yaml buildCommand), safe to repeat: keeps the "Café staff" role up to date
(what a staff member needs day to day, nothing more).

Admin users are made by hand, never from environment variables:
    python manage.py createsuperuser                 (local)
    make superuser env=prod                          (the production database, from your machine)
"""

from django.apps import apps
from django.contrib.auth.management import create_permissions
from django.contrib.auth.models import Group, Permission
from django.core.management.base import BaseCommand

STAFF_ROLE = "Café staff"
STAFF_PERMISSIONS = {
    "bookings": {"tablebooking": ("view", "add", "change"), "enquiry": ("view", "add", "change")},
    "orders": {"order": ("view", "change")},
    "menu": {"menuitem": ("view", "change"), "menusection": ("view",)},
    "accounts": {"account": ("view",)},
    "passport": {"stamp": ("view", "add"), "redemption": ("view",)},
}


class Command(BaseCommand):
    help = "Create or update the Café staff role."

    def handle(self, *args, **options):
        for config in apps.get_app_configs():  # make sure every model's permissions exist first
            create_permissions(config, verbosity=0)
        wanted = [
            f"{action}_{model}"
            for app_models in STAFF_PERMISSIONS.values()
            for model, actions in app_models.items()
            for action in actions
        ]
        perms = Permission.objects.filter(content_type__app_label__in=STAFF_PERMISSIONS, codename__in=wanted)
        group, created = Group.objects.get_or_create(name=STAFF_ROLE)
        group.permissions.set(perms)
        self.stdout.write(f"bootstrap: role '{STAFF_ROLE}' {'created' if created else 'up to date'} ({perms.count()} permissions).")
