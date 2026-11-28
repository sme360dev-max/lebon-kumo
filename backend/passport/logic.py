"""Le Bon Passport rules, the same as the website's src/lib/passport.ts:
one purchase = one stamp; a full card stays full (no spill-over) until redeemed; redeeming starts a new card.
"""

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from .models import Redemption, Stamp


def target():
    return settings.PASSPORT_STAMPS_FOR_REWARD


def current_stamps(account):
    return Stamp.objects.filter(account=account, redemption__isnull=True)


def add_stamp(account, item, order=None):
    """Adds one stamp unless the card is full. Returns True when a stamp was added."""
    if current_stamps(account).count() >= target():
        return False
    Stamp.objects.create(account=account, item=(item or "Coffee")[:80], order=order)
    return True


@transaction.atomic
def redeem(account):
    """Turns a full card into a free coffee. Returns True when it was redeemed."""
    stamps = list(current_stamps(account).select_for_update())
    if len(stamps) < target():
        return False
    redemption = Redemption.objects.create(account=account)
    Stamp.objects.filter(pk__in=[s.pk for s in stamps]).update(redemption=redemption)
    return True


def passport_json(account):
    stamps = list(current_stamps(account))
    return {
        "stamps": len(stamps),
        "redeemed": Redemption.objects.filter(account=account).count(),
        "target": target(),
        "log": [{"item": s.item, "date": timezone.localtime(s.created_at).date().isoformat()} for s in stamps],
    }
