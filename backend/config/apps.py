from django.apps import AppConfig
from django.conf import settings
from django.db.backends.signals import connection_created


def use_schema(sender, connection, **kwargs):
    """Keep Le Bon's tables in their own Postgres schema (DB_SCHEMA), so the Supabase database can be
    shared with another project whose Django apps have the same names."""
    schema = settings.DB_SCHEMA
    if schema and connection.vendor == "postgresql":
        with connection.cursor() as cursor:
            cursor.execute(f'CREATE SCHEMA IF NOT EXISTS "{schema}"')
            cursor.execute(f'SET search_path TO "{schema}"')


class CoreConfig(AppConfig):
    name = "config"
    verbose_name = "Le Bon"

    def ready(self):
        connection_created.connect(use_schema, dispatch_uid="lebon-db-schema")
