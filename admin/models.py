from django.db import models
from django.utils import timezone


class Feedback(models.Model):
    class Type(models.TextChoices):
        FEEDBACK = "FEEDBACK"
        ISSUE = "ISSUE"

    feedback_id = models.BigAutoField(primary_key=True)
    type = models.CharField(max_length=8, choices=Type.choices)
    title = models.CharField(max_length=150)
    message = models.TextField()
    page = models.CharField(max_length=200, blank=True, default="")
    reporter_role = models.CharField(max_length=10)
    reporter_id = models.CharField(max_length=10)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        managed = False
        db_table = "admin_feedback"
        ordering = ["-created_at", "-feedback_id"]
