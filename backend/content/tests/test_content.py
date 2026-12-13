import json
import tempfile
from io import BytesIO, StringIO
from pathlib import Path
from unittest.mock import Mock, patch

import requests
from django.contrib.admin.models import LogEntry
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.files.uploadedfile import SimpleUploadedFile
from django.core.management import call_command
from django.test import TestCase, override_settings
from django.urls import reverse
from PIL import Image

from content.forms import DAYS, ContentForm
from content.models import ContentText, Publish, SitePhoto
from content.payload import content_payload
from content.publishing import has_local_website, refresh_local
from content.schema import page, pages
from menu.models import MenuItem

HOOK = "https://hooks.example.test/secret-hook"


def picture(size=(900, 700), mode="RGB", kind="JPEG", colour=(120, 40, 40), name="photo.jpg", **options):
    out = BytesIO()
    Image.new(mode, size, colour).save(out, kind, **options)
    return SimpleUploadedFile(name, out.getvalue())


def posted(page_id, **changes):
    """Every field of the page as the browser sends it back, with some changed."""
    form = ContentForm(page(page_id))
    data = {}
    for name in form.fields:
        value = form[name].value()
        if name == "business.opening_hours":
            for n, row in enumerate(form.fields[name].prepare_value(value)):
                data.update({f"{name}-{n}-{part}": row[part] for part in row if row[part]})
        elif value not in (None, False):
            data[name] = value
    return {**data, **changes}


class ContentCase(TestCase):
    @classmethod
    def setUpTestData(cls):
        call_command("sync_menu", stdout=StringIO())
        cls.owner = get_user_model().objects.create_superuser("owner", "owner@example.test", "x")

    def setUp(self):
        self.client.force_login(self.owner)

    def save(self, page_id, files=None, **changes):
        return self.client.post(reverse("admin:content_page", args=[page_id]), {**posted(page_id, **changes), **(files or {})})


class TextTests(ContentCase):
    def test_nothing_changed_means_an_empty_payload(self):
        self.assertEqual(content_payload(), {"version": "", "text": {}, "menu": {}, "images": {}})

    def test_every_page_opens_and_saving_it_untouched_stores_nothing(self):
        for p in pages():
            with self.subTest(p["id"]):
                self.assertEqual(self.client.get(reverse("admin:content_page", args=[p["id"]])).status_code, 200)
                self.assertRedirects(self.save(p["id"]), reverse("admin:content_page", args=[p["id"]]))
        self.assertFalse(ContentText.objects.exists())

    def test_a_changed_line_reaches_the_api_and_an_empty_one_goes_back(self):
        self.save("menu", **{"copy.menu.title": "Our  menu"})
        data = self.client.get("/api/content/").json()
        self.assertEqual(data["text"], {"copy.menu.title": "Our menu"})
        self.assertTrue(data["version"])
        self.assertIn("Menu", LogEntry.objects.get().object_repr)
        self.save("menu", **{"copy.menu.title": ""})
        self.assertEqual(self.client.get("/api/content/").json()["version"], "")

    def test_a_line_too_long_for_its_place_is_refused_and_kept_on_screen(self):
        response = self.save("home", **{"site.heroTitle": "A title much too long for the glass"})
        self.assertContains(response, "at most 28 characters")
        self.assertContains(response, "A title much too long for the glass")
        self.assertFalse(ContentText.objects.exists())

    def test_contact_details_are_checked(self):
        for key, bad in (("business.phone", "call us"), ("business.order_online_url", "not a link"), ("business.instagram_url", "our page")):
            with self.subTest(key):
                self.assertEqual(self.save("venue", **{key: bad}).status_code, 200)
        self.assertFalse(ContentText.objects.exists())

    def test_the_instagram_switch_is_a_real_boolean(self):
        self.save("venue", **{"business.instagram_active": "on"})
        self.assertIs(content_payload()["text"]["business.instagram_active"], True)
        data = posted("venue")
        del data["business.instagram_active"]
        self.client.post(reverse("admin:content_page", args=["venue"]), data)
        self.assertEqual(content_payload()["text"], {})

    def test_a_key_the_website_dropped_is_left_out(self):
        ContentText.objects.create(key="copy.gone", value="x")
        self.assertEqual(content_payload()["text"], {})


class HoursTests(ContentCase):
    key = "business.opening_hours"

    def hours(self, **days):
        """The days given as "07:30-16:00"; the others closed."""
        data = {k: v for k, v in posted("venue").items() if not k.startswith(self.key)}
        for n, day in enumerate(DAYS):
            opens, _, closes = days.get(day[:3], "-").partition("-")
            data.update({f"{self.key}-{n}-open": opens, f"{self.key}-{n}-close": closes})
            if day[:3] not in days:
                data[f"{self.key}-{n}-closed"] = "on"
        return self.client.post(reverse("admin:content_page", args=["venue"]), data)

    def test_days_with_the_same_hours_share_a_row_the_way_the_website_writes_them(self):
        self.assertEqual(self.hours(**dict.fromkeys(("Tue", "Wed", "Thu", "Fri"), "06:30-17:00"), Sat="08:00-12:15").status_code, 302)
        self.assertEqual(content_payload()["text"][self.key], [
            {"days": "Tuesday – Friday", "open": "6:30am", "close": "5:00pm"},
            {"days": "Saturday", "open": "8:00am", "close": "12:15pm"},
        ])
        self.assertEqual(posted("venue")[f"{self.key}-0-closed"], True)

    def test_wrong_hours_are_refused(self):
        for days, problem in (({"Mon": "17:00-07:00"}, "after opening time"), ({"Mon": "07:00-"}, "fill in both times"), ({}, "At least one day")):
            with self.subTest(problem):
                self.assertContains(self.hours(**days), problem)
        self.assertFalse(ContentText.objects.exists())

    def test_the_originals_come_back(self):
        self.hours(Mon="07:00-12:00")
        self.assertEqual(self.hours(**{day[:3]: "07:30-16:00" for day in DAYS}).status_code, 302)
        self.assertFalse(ContentText.objects.exists())


class PhotoTests(ContentCase):
    def test_a_photo_is_cleaned_and_served(self):
        exif = Image.Exif()
        exif[0x0112] = 6  # lying on its side
        exif[0x010F] = "PhoneMaker"
        upload = picture((3000, 2000), exif=exif)
        response = self.save("visit", files={"photo:photo-storefront": upload}, **{"alt:photo-storefront": "The counter", "focus:photo-storefront": "50,0"})
        self.assertEqual(response.status_code, 302)
        entry = content_payload()["images"]["photo-storefront"]
        self.assertEqual((entry["alt"], entry["focus"]), ("The counter", [0.5, 0.0]))
        self.client.logout()
        served = self.client.get(entry["url"])
        self.assertEqual(served["Content-Type"], "image/jpeg")
        self.assertIn("immutable", served["Cache-Control"])
        image = Image.open(BytesIO(served.content))
        self.assertEqual(image.size, (1600, 2400))
        self.assertFalse(image.getexif())

    def test_a_photo_needs_a_description(self):
        self.assertContains(self.save("visit", files={"photo:photo-storefront": picture()}), "Say in a few words")
        self.assertFalse(SitePhoto.objects.exists())

    def test_bad_files_are_refused(self):
        for upload in (picture((300, 300)), SimpleUploadedFile("x.jpg", b"not a picture"), SimpleUploadedFile("x.svg", b"<svg xmlns='http://www.w3.org/2000/svg'/>")):
            with self.subTest(upload.name):
                self.assertEqual(self.save("visit", files={"photo:photo-storefront": upload}, **{"alt:photo-storefront": "x"}).status_code, 200)
        self.assertFalse(SitePhoto.objects.exists())

    def test_a_cutout_needs_a_transparent_background(self):
        solid = self.save("home", files={"photo:trail-chilli-eggs": picture(kind="PNG", name="a.png")})
        self.assertContains(solid, "transparent background")
        clear = self.save("home", files={"photo:trail-chilli-eggs": picture(mode="RGBA", colour=(0, 0, 0, 0), kind="PNG", name="a.png")})
        self.assertEqual(clear.status_code, 302)
        self.assertEqual(SitePhoto.objects.get().content_type, "image/webp")

    def test_focus_changes_the_version_and_remove_goes_back(self):
        self.save("visit", files={"photo:photo-storefront": picture()}, **{"alt:photo-storefront": "x"})
        before = content_payload()["version"]
        self.save("visit", **{"focus:photo-storefront": "0,50"})
        self.assertNotEqual(content_payload()["version"], before)
        self.save("visit", **{"remove:photo-storefront": "on"})
        self.assertFalse(SitePhoto.objects.exists())


class DishTests(ContentCase):
    def post(self, item, **changes):
        data = {"price": item.price, "is_available": "on", "name": item.name, "section": item.section_id, "description": item.description, "order": item.order, "photo_focus": "50,50", **changes}
        return self.client.post(reverse("admin:menu_menuitem_change", args=[item.pk]), data)

    def test_text_and_photo_of_a_dish(self):
        item = MenuItem.objects.first()
        self.assertEqual(self.client.get(reverse("admin:menu_menuitem_change", args=[item.pk])).status_code, 200)
        self.assertEqual(self.post(item, name="New name", description="New line", photo=picture()).status_code, 302)
        data = content_payload()
        self.assertEqual(data["menu"], {item.item_id: {"name": "New name", "description": "New line"}})
        self.assertEqual(data["images"][f"dish--{item.item_id}"]["alt"], "New name")
        item.refresh_from_db()
        self.post(item, photo_remove="on")
        self.assertEqual(content_payload()["images"], {})

    def test_sync_menu_can_keep_the_admins_text(self):
        item = MenuItem.objects.first()
        MenuItem.objects.filter(pk=item.pk).update(name="New name")
        call_command("sync_menu", "--keep-text", stdout=StringIO())
        item.refresh_from_db()
        self.assertEqual(item.name, "New name")


class AccessTests(ContentCase):
    def test_staff_who_may_only_look_at_the_menu_can_open_a_dish(self):
        staff = get_user_model().objects.create_user("viewer", "viewer@example.test", "x", is_staff=True)
        staff.user_permissions.add(Permission.objects.get(codename="view_menuitem"))
        self.client.force_login(staff)
        self.assertEqual(self.client.get(reverse("admin:menu_menuitem_change", args=[MenuItem.objects.first().pk])).status_code, 200)

    def test_staff_need_the_permission(self):
        staff = get_user_model().objects.create_user("barista", "barista@example.test", "x", is_staff=True)
        self.client.force_login(staff)
        for url in (reverse("admin:content_page", args=["home"]), reverse("admin:content_state"), reverse("admin:content_contenttext_changelist")):
            self.assertEqual(self.client.get(url).status_code, 403)
        self.assertEqual(self.client.post(reverse("admin:content_publish")).status_code, 403)
        staff.user_permissions.add(Permission.objects.get(codename="change_contenttext"))
        self.assertEqual(self.client.get(reverse("admin:content_page", args=["home"])).status_code, 200)

    def test_visitors_are_sent_to_sign_in(self):
        self.client.logout()
        self.assertEqual(self.client.get(reverse("admin:content_page", args=["home"])).status_code, 302)
        self.assertEqual(self.client.post("/api/content/").status_code, 405)


@override_settings(WEBSITE_DEPLOY_HOOK_URL=HOOK, WEBSITE_URL="https://site.example.test")
class PublishTests(ContentCase):
    def state(self, online):
        answer = Mock(ok=online is not None, json=lambda: {"version": online})
        with patch("content.publishing.requests.get", return_value=answer):
            return self.client.get(reverse("admin:content_state")).json()["state"]

    def test_publish_calls_the_hook_and_the_state_follows(self):
        self.assertEqual(self.state(""), "live")
        self.save("home", **{"copy.home.kicker": "Coffee in Dernancourt"})
        self.assertEqual(self.state(""), "waiting")
        with patch("content.publishing.requests.post", return_value=Mock(ok=True)) as post:
            self.client.post(reverse("admin:content_publish"), {"page": "home"})
        self.assertEqual(post.call_args.args, (HOOK,))
        self.assertEqual(self.state(""), "building")
        self.assertEqual(self.state(content_payload()["version"]), "live")

    def test_a_failed_publish_says_so_and_keeps_the_hook_secret(self):
        with patch("content.publishing.requests.post", side_effect=requests.ConnectionError(HOOK)), self.assertLogs("content.publishing", "ERROR") as logs:
            response = self.client.post(reverse("admin:content_publish"), {"page": "home"}, follow=True)
        self.assertContains(response, "did not answer")
        self.assertNotContains(response, "secret-hook")
        self.assertNotIn("secret-hook", "".join(logs.output))
        self.assertFalse(Publish.objects.get().ok)

    @override_settings(WEBSITE_DEPLOY_HOOK_URL="")
    def test_without_a_hook_nothing_is_called(self):
        with patch("content.publishing.requests.post") as post:
            self.client.post(reverse("admin:content_publish"), {"page": "home"})
        post.assert_not_called()


@override_settings(DEBUG=True, WEBSITE_DEPLOY_HOOK_URL="")
class LocalWebsiteTests(ContentCase):
    """On a developer's computer, saving runs website/scripts/pull-content.mjs."""

    def setUp(self):
        super().setUp()
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.website = Path(folder.name)
        (self.website / "node_modules").mkdir()
        (self.website / "public").mkdir()
        for name, value in (("WEBSITE_DIR", self.website), ("shutil.which", lambda _: "node")):
            swap = patch(f"content.publishing.{name}", value)
            swap.start()
            self.addCleanup(swap.stop)

    def pull(self, *args, **kwargs):
        (self.website / "public/content-version.json").write_text(json.dumps({"version": content_payload()["version"]}))

    def save_home(self):
        return self.client.post(reverse("admin:content_page", args=["home"]), posted("home", **{"copy.home.kicker": "Coffee in Dernancourt"}), follow=True)

    def test_saving_updates_the_website_beside_it(self):
        with patch("content.publishing.subprocess.run", side_effect=self.pull) as run:
            response = self.save_home()
        self.assertEqual(run.call_args.kwargs["cwd"], self.website)
        self.assertContains(response, "Saved.")
        self.assertNotContains(response, "was not updated")

    def test_a_pull_that_kept_the_old_copy_is_reported(self):
        self.pull()
        with patch("content.publishing.subprocess.run"):
            response = self.save_home()
        self.assertContains(response, "Saved.")
        self.assertContains(response, "was not updated")

    def test_a_failing_script_does_not_break_saving(self):
        with patch("content.publishing.subprocess.run", side_effect=OSError("no")), self.assertLogs("content.publishing", "ERROR"):
            self.assertFalse(refresh_local())

    def test_a_dish_is_pulled_only_once_it_is_saved(self):
        dish = MenuItem.objects.first()
        data = {"name": "Renamed dish", "section": dish.section_id, "description": dish.description, "price": "9.50", "is_available": "on", "order": dish.order, "photo_focus": "50,50"}
        with patch("content.publishing.subprocess.run", side_effect=self.pull) as run:
            with self.captureOnCommitCallbacks() as waiting:
                response = self.client.post(reverse("admin:menu_menuitem_change", args=[dish.pk]), data)
            self.assertEqual(response.status_code, 302)
            run.assert_not_called()
            for callback in waiting:
                callback()
        run.assert_called_once()

    def test_only_in_development_and_without_publish(self):
        self.assertTrue(has_local_website())
        with override_settings(DEBUG=False):
            self.assertFalse(has_local_website())
        with override_settings(WEBSITE_DEPLOY_HOOK_URL=HOOK):
            self.assertFalse(has_local_website())


class BundleTests(TestCase):
    def test_the_menu_bundle_matches_the_website(self):
        root = Path(__file__).resolve().parents[3]
        website = root / "website" / "src" / "data" / "menu.json"
        if not website.exists():
            self.skipTest("the website is not beside the backend here")
        self.assertEqual(json.loads(website.read_text(encoding="utf-8")), json.loads((root / "backend" / "menu" / "data" / "menu.json").read_text(encoding="utf-8")))
