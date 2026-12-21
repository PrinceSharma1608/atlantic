from django.apps import AppConfig


class AdminConfig(AppConfig):
    name = 'admin'
    # django.contrib.admin already owns the "admin" application label.
    label = 'atlantix_admin'
    verbose_name = 'Atlantix administration'
