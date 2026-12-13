"""What can be edited: data/schema.json, written by the website (npm run content:schema)."""

import json
from functools import lru_cache
from pathlib import Path

SCHEMA_FILE = Path(__file__).resolve().parent / "data" / "schema.json"
DISH = "dish--"


@lru_cache(maxsize=1)
def schema():
    return json.loads(SCHEMA_FILE.read_text(encoding="utf-8"))


def pages():
    return schema()["pages"]


def page(page_id):
    return next((p for p in pages() if p["id"] == page_id), None)


def page_fields(p):
    return [field for section in p["sections"] for field in section["fields"]]


@lru_cache(maxsize=1)
def fields():
    return {field["key"]: field for p in pages() for field in page_fields(p)}


def image_slots():
    return schema()["images"]


def decode(field, stored):
    """A ContentText value (always text in the database) as the website's JSON has it."""
    if field["kind"] == "hours":
        return json.loads(stored)
    if field["kind"] == "flag":
        return stored == "true"
    return stored


def encode(field, value):
    if field["kind"] == "hours":
        return json.dumps(value, ensure_ascii=False)
    if field["kind"] == "flag":
        return "true" if value else ""
    return value or ""
