"""API tests: python manage.py test"""

import json
from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import patch

from django.test import TestCase, override_settings
from django.utils import timezone

from accounts.models import Account
from bookings.models import Enquiry, TableBooking
from menu.models import MenuItem
from orders.models import Order
from passport.models import Stamp


class Api(TestCase):
    def call(self, method, url, body=None, token=None, **headers):
        if token:
            headers["HTTP_AUTHORIZATION"] = f"Bearer {token}"
        if method == "get":
            return self.client.get(url, **headers)
        return getattr(self.client, method)(url, data=json.dumps(body or {}), content_type="application/json", **headers)

    def signup(self, email="rima@example.com", name="Rima Haddad"):
        res = self.call("post", "/api/account/register/", {"name": name, "email": email, "password": "longenough"})
        self.assertEqual(res.status_code, 201, res.content)
        return res.json()["token"]

    @staticmethod
    def tomorrow():
        return (timezone.localdate() + timedelta(days=1)).isoformat()


class HealthAndMenu(Api):
    def test_health(self):
        self.assertEqual(self.client.get("/health/").json()["status"], "ok")

    def test_menu_is_seeded_with_website_ids(self):
        res = self.client.get("/api/menu/").json()
        ids = {item["id"] for item in res["items"]}
        self.assertIn("all-day-breakfast--chilli-eggs", ids)
        self.assertEqual(len(ids), MenuItem.objects.count())

    @override_settings(CORS_ALLOWED_ORIGINS=["http://localhost:3210"])
    def test_cors_preflight(self):
        res = self.client.options("/api/orders/", HTTP_ORIGIN="http://localhost:3210")
        self.assertEqual(res.status_code, 204)
        self.assertEqual(res["Access-Control-Allow-Origin"], "http://localhost:3210")
        self.assertNotIn("Access-Control-Allow-Origin", self.client.get("/api/menu/", HTTP_ORIGIN="https://evil.test"))


class Bootstrap(TestCase):
    def test_staff_role_and_no_users_from_the_environment(self):
        import os

        from django.contrib.auth.models import Group, User
        from django.core.management import call_command

        env = {"DJANGO_SUPERUSER_USERNAME": "owner", "DJANGO_SUPERUSER_PASSWORD": "first-password"}
        with patch.dict(os.environ, env):
            call_command("bootstrap", stdout=open(os.devnull, "w"))
            call_command("bootstrap", stdout=open(os.devnull, "w"))  # a redeploy
        self.assertEqual(User.objects.count(), 0)  # admins are made by hand only
        self.assertEqual(Group.objects.filter(name="Café staff").count(), 1)

        staff = Group.objects.get(name="Café staff")
        codenames = set(staff.permissions.values_list("codename", flat=True))
        self.assertTrue({"change_order", "change_tablebooking", "add_stamp", "change_menuitem"} <= codenames)
        self.assertFalse({"change_user", "delete_order", "change_account"} & codenames)


class ErrorPages(Api):
    def test_api_errors_are_json(self):
        res = self.client.get("/api/nothing-here/")
        self.assertEqual(res.status_code, 404)
        self.assertEqual(res.json()["error"], "Not found.")
        res = self.client.get("/api/orders/")  # POST only
        self.assertEqual(res.status_code, 405)
        self.assertIn("error", res.json())

    def test_pages_have_the_admin_look(self):
        res = self.client.get("/nothing-here/")
        self.assertEqual(res.status_code, 404)
        self.assertContains(res, "Page not found", status_code=404)
        self.assertContains(res, "admin_ui/css/lebon.css", status_code=404)

    def test_server_error(self):
        from django.test import Client

        client = Client(raise_request_exception=False)
        with patch("menu.views.MenuItem.objects.select_related", side_effect=RuntimeError("boom")):
            res = client.get("/api/menu/")
        self.assertEqual(res.status_code, 500)
        self.assertIn("Something went wrong", res.json()["error"])
        from config.errors import server_error

        page = server_error(self.client.get("/").wsgi_request)
        self.assertEqual(page.status_code, 500)
        self.assertIn(b"Something broke on our side", page.content)


class Accounts(Api):
    def test_register_login_me_logout(self):
        res = self.call("post", "/api/account/register/", {"name": "Rima Haddad", "email": "Rima@Example.com", "password": "longenough", "birthday": "1990-05-01"})
        self.assertEqual(res.status_code, 201)
        body = res.json()
        self.assertEqual(body["account"]["email"], "rima@example.com")
        self.assertEqual(body["account"]["birthday"], "1990-05-01")
        self.assertEqual(body["passport"]["stamps"], 1)  # the welcome stamp
        self.assertEqual(body["passport"]["log"][0]["item"], "Welcome")

        self.assertEqual(self.call("post", "/api/account/register/", {"name": "Again", "email": "rima@example.com", "password": "longenough"}).status_code, 409)
        self.assertEqual(self.call("post", "/api/account/login/", {"email": "rima@example.com", "password": "wrong-one"}).status_code, 401)
        token = self.call("post", "/api/account/login/", {"email": "rima@example.com", "password": "longenough"}).json()["token"]

        res = self.call("patch", "/api/account/me/", {"phone": "0412 345 678", "birthday": ""}, token=token)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["account"]["phone"], "0412 345 678")
        self.assertNotIn("birthday", res.json()["account"])

        self.assertEqual(self.call("post", "/api/account/logout/", token=token).status_code, 200)
        self.assertEqual(self.call("get", "/api/account/me/", token=token).status_code, 401)

    def test_register_validation(self):
        res = self.call("post", "/api/account/register/", {"name": "R", "email": "nope", "password": "short"})
        self.assertEqual(res.status_code, 400)
        self.assertEqual(set(res.json()["errors"]), {"name", "email", "password"})


class Bookings(Api):
    def table(self, **overrides):
        return {"name": "Rima", "phone": "0412 345 678", "email": "", "date": self.tomorrow(), "time": "10:30", "guests": 4, "notes": "", **overrides}

    def test_table_booking_for_a_guest_and_for_a_member(self):
        res = self.call("post", "/api/bookings/", self.table())
        self.assertEqual(res.status_code, 201)
        booking = res.json()["booking"]
        self.assertTrue(booking["reference"].startswith("LB-"))
        self.assertEqual(booking["phone"], "0412345678")
        self.assertIsNone(TableBooking.objects.get().account)

        token = self.signup()
        self.call("post", "/api/bookings/", self.table(guests=2), token=token)
        dashboard = self.call("get", "/api/account/dashboard/", token=token).json()
        self.assertEqual([b["guests"] for b in dashboard["bookings"]], [2])

    def test_table_rules(self):
        res = self.call("post", "/api/bookings/", self.table(guests=9, time="16:00", phone="123", date="2000-01-01"))
        self.assertEqual(res.status_code, 400)
        self.assertEqual(set(res.json()["errors"]), {"guests", "time", "phone", "date"})

    def test_enquiry(self):
        body = {"kind": "function", "summary": "Birthday for 20 guests", "people": 20, "date": self.tomorrow(), "time": "11:00",
                "phone": "0412345678", "email": "rima@example.com", "notes": "", "details": {"occasion": "birthday", "package": "Brunch Table"}}
        res = self.call("post", "/api/enquiries/", body)
        self.assertEqual(res.status_code, 201, res.content)
        self.assertTrue(res.json()["enquiry"]["reference"].startswith("LQ-"))
        self.assertEqual(Enquiry.objects.get().details["package"], "Brunch Table")
        self.assertEqual(self.call("post", "/api/enquiries/", {**body, "people": 5}).status_code, 400)


class Notifications(Api):
    @override_settings(NOTIFICATION_EMAILS=["cafe@example.com"], EMAIL_BACKEND="django.core.mail.backends.locmem.EmailBackend")
    def test_new_booking_emails_the_cafe(self):
        from django.core import mail

        from config import email

        with patch.object(email.threading, "Thread", side_effect=lambda target, args, daemon: SimpleNamespace(start=lambda: target(*args))):
            with self.captureOnCommitCallbacks(execute=True):
                res = self.call("post", "/api/bookings/", {"name": "Rima", "phone": "0412 345 678", "date": self.tomorrow(), "time": "10:30", "guests": 4})
        self.assertEqual(res.status_code, 201)
        self.assertEqual(len(mail.outbox), 1)
        message = mail.outbox[0]
        self.assertEqual(message.to, ["cafe@example.com"])
        self.assertIn("Rima", message.subject)
        self.assertIn(res.json()["booking"]["reference"], message.body)
        self.assertIn("/admin/bookings/tablebooking/", message.body)
        html = message.alternatives[0][0]
        self.assertIn("#14273a", html)  # Le Bon navy header
        self.assertIn("Confirm in the admin", html)

    @override_settings(NOTIFICATION_EMAILS=["cafe@example.com"])
    def test_every_alert_renders(self):
        from config import email

        token = self.signup()
        with patch.object(email, "notify") as notify:
            with self.captureOnCommitCallbacks(execute=True):
                self.call("post", "/api/orders/", {"lines": [{"id": "coffee--flat-white", "qty": 2}]}, token=token)
                self.call("post", "/api/enquiries/", {"kind": "catering", "summary": "Catering for 30", "people": 30, "date": self.tomorrow(), "time": "11:00", "phone": "0412345678", "details": {"method": "pick-up", "Mixed platter": 3}})
        self.assertEqual([c.args[1] for c in notify.call_args_list], ["order", "enquiry"])
        from django.template.loader import render_to_string

        for call in notify.call_args_list:
            for ext in ("html", "txt"):
                self.assertTrue(render_to_string(f"emails/{call.args[1]}.{ext}", call.args[2]).strip())


class OrdersAndPassport(Api):
    def order(self, token, lines=None):
        return self.call("post", "/api/orders/", {"lines": lines or [{"id": "coffee--flat-white", "qty": 2}]}, token=token)

    def test_order_needs_sign_in_and_is_priced_by_the_server(self):
        self.assertEqual(self.order(None).status_code, 401)
        token = self.signup()
        item = MenuItem.objects.get(item_id="coffee--flat-white")
        item.price = "5.50"
        item.save()
        res = self.order(token)
        self.assertEqual(res.status_code, 201, res.content)
        body = res.json()
        self.assertEqual(body["order"]["totalCents"], 1100)
        self.assertTrue(body["stamped"])
        self.assertEqual(body["passport"]["stamps"], 2)  # welcome + this order

    def test_unknown_and_sold_out_items(self):
        token = self.signup()
        self.assertEqual(self.order(token, [{"id": "nope--nothing", "qty": 1}]).status_code, 400)
        MenuItem.objects.filter(item_id="coffee--flat-white").update(is_available=False)
        self.assertEqual(self.order(token).status_code, 409)

    def test_card_fills_redeems_and_cancel_returns_a_stamp(self):
        token = self.signup()
        for _ in range(7):
            self.order(token)
        res = self.order(token).json()  # a full card stays full
        self.assertFalse(res["stamped"])
        self.assertEqual(res["passport"]["stamps"], 8)

        res = self.call("post", "/api/passport/redeem/", token=token)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json()["passport"]["stamps"], 0)
        self.assertEqual(res.json()["passport"]["redeemed"], 1)
        self.assertEqual(self.call("post", "/api/passport/redeem/", token=token).status_code, 409)

        self.order(token)
        order = Order.objects.latest("created_at")
        self.assertEqual(Stamp.objects.filter(order=order).count(), 1)
        order.status = Order.Status.CANCELLED
        order.save()
        self.assertEqual(self.call("get", "/api/passport/", token=token).json()["passport"]["stamps"], 0)

    def test_dashboard_lists_orders(self):
        token = self.signup()
        self.order(token)
        dashboard = self.call("get", "/api/account/dashboard/", token=token).json()
        self.assertEqual(dashboard["orders"][0]["lines"][0]["name"], "Flat White")
        self.assertEqual(Account.objects.count(), 1)
