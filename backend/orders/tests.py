from django.contrib.auth.models import Permission, User
from django.test import TestCase
from django.urls import reverse

from accounts.models import Account

from .models import Order


class KitchenTests(TestCase):
    def setUp(self):
        self.boss = User.objects.create_superuser("boss", "boss@example.com", "pw-for-tests-only")
        self.client.force_login(self.boss)
        self.member = Account.objects.create(email="sam@example.com", password="!", name="Sam Guest", phone="0400 000 000")
        self.order = self._order("XX0001", notes="No onions")

    def _order(self, reference, **extra):
        lines = [
            {"id": "flat-white", "name": "Flat white", "qty": 2, "priceCents": 500, "subtotalCents": 1000},
            {"id": "banana-bread", "name": "Banana bread", "qty": 1, "priceCents": 250, "subtotalCents": 250},
        ]
        return Order.objects.create(reference=reference, account=self.member, lines=lines, total_cents=1250, **extra)

    def _print(self, order, **data):
        return self.client.post(reverse("admin:orders_order_kitchen_print", args=[order.pk]), data,
                                HTTP_ACCEPT="application/json")

    def test_screen_and_feed(self):
        self.assertContains(self.client.get(reverse("admin:orders_order_kitchen")), "Kitchen screen")
        data = self.client.get(reverse("admin:orders_order_kitchen_feed")).json()
        self.assertEqual([o["id"] for o in data["orders"]], [self.order.pk])
        first = data["orders"][0]
        self.assertEqual((first["number"], first["name"], first["pickupTime"]), ("XX0001", "Sam Guest", None))
        self.assertFalse(first["printed"])
        self.assertEqual(first["lines"][0], {"qty": 2, "name": "Flat white", "option": ""})
        self.assertEqual(first["next"], {"status": "preparing", "label": "Start preparing"})

    def test_feed_hides_closed_orders(self):
        self.order.status = Order.Status.COMPLETED
        self.order.save()
        self.assertEqual(self.client.get(reverse("admin:orders_order_kitchen_feed")).json()["orders"], [])

    def test_auto_print_happens_once_across_screens(self):
        self.assertEqual(self._print(self.order, auto="1").json(), {"print": True, "copy": False})
        self.assertEqual(self._print(self.order, auto="1").json(), {"print": False, "copy": False})
        self.order.refresh_from_db()
        self.assertIsNotNone(self.order.kitchen_printed_at)
        self.assertEqual(self._print(self.order).json(), {"print": True, "copy": True})

    def test_order_page_button_opens_the_ticket(self):
        self.assertContains(self.client.get(reverse("admin:orders_order_change", args=[self.order.pk])), "Print kitchen ticket")
        response = self.client.post(reverse("admin:orders_order_kitchen_print", args=[self.order.pk]))
        self.assertRedirects(response, reverse("admin:orders_order_kitchen_ticket", args=[self.order.pk]) + "?autoprint=1",
                             fetch_redirect_response=False)
        self.assertContains(self.client.get(reverse("admin:orders_order_change", args=[self.order.pk])), "Print kitchen ticket again")

    def test_ticket(self):
        response = self.client.get(reverse("admin:orders_order_kitchen_ticket", args=[self.order.pk]) + "?copy=1")
        self.assertEqual(response["X-Frame-Options"], "SAMEORIGIN")  # printed from the screen's hidden frame
        for text in ("XX0001", "ASAP", "Sam Guest", "Flat white", "Banana bread", "No onions", "COPY", "$12.50"):
            self.assertContains(response, text)
        self.assertNotContains(response, 'addEventListener("load"')
        autoprint = self.client.get(reverse("admin:orders_order_kitchen_ticket", args=[self.order.pk]) + "?autoprint=1")
        self.assertContains(autoprint, 'addEventListener("load"')

    def test_print_needs_post(self):
        self.assertEqual(self.client.get(reverse("admin:orders_order_kitchen_print", args=[self.order.pk])).status_code, 405)

    def test_next_step(self):
        url = reverse("admin:orders_order_kitchen_status", args=[self.order.pk])
        self.assertTrue(self.client.post(url, {"status": "preparing"}).json()["ok"])
        self.assertEqual(self.client.post(url, {"status": "preparing"}).status_code, 409)  # another screen got there first
        self.order.refresh_from_db()
        self.assertEqual(self.order.status, Order.Status.PREPARING)

    def test_view_only_staff_can_watch_and_print_but_not_move_orders(self):
        viewer = User.objects.create_user("viewer", password="pw-for-tests-only", is_staff=True)
        viewer.user_permissions.add(Permission.objects.get(codename="view_order"))
        self.client.force_login(viewer)
        self.assertIsNone(self.client.get(reverse("admin:orders_order_kitchen_feed")).json()["orders"][0]["next"])
        self.assertTrue(self._print(self.order, auto="1").json()["print"])
        url = reverse("admin:orders_order_kitchen_status", args=[self.order.pk])
        self.assertEqual(self.client.post(url, {"status": "preparing"}).status_code, 403)

    def test_staff_without_order_access_and_guests_are_kept_out(self):
        self.client.force_login(User.objects.create_user("cook", password="pw-for-tests-only", is_staff=True))
        self.assertEqual(self.client.get(reverse("admin:orders_order_kitchen_feed")).status_code, 403)
        self.client.logout()
        self.assertEqual(self.client.get(reverse("admin:orders_order_kitchen_feed")).status_code, 302)
