from django.db import connection
from django.test import TestCase


class UnmanagedTestCase(TestCase):
    tables = ()

    # These tables are unmanaged, so Django doesn't migrate them into test databases.
    @classmethod
    def setUpClass(cls):
        existing = connection.introspection.table_names()
        cls.created_tables = [m for m in cls.tables if m._meta.db_table not in existing]
        with connection.schema_editor() as editor:
            for model in cls.created_tables:
                editor.create_model(model)
        super().setUpClass()

    @classmethod
    def tearDownClass(cls):
        super().tearDownClass()
        with connection.schema_editor() as editor:
            for model in reversed(cls.created_tables):
                editor.delete_model(model)
