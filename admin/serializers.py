from collections.abc import Mapping

from rest_framework import serializers

from .models import Feedback


class StrictSerializer(serializers.Serializer):
    def to_internal_value(self, data):
        if isinstance(data, Mapping):
            unknown = set(data) - self.fields.keys()
            if unknown:
                raise serializers.ValidationError({k: "Unknown field" for k in unknown})
            if hasattr(data, "getlist") and any(len(data.getlist(k)) > 1 for k in data):
                raise serializers.ValidationError({"detail": "Provide each field only once"})
        return super().to_internal_value(data)


class TextField(serializers.CharField):
    def to_internal_value(self, data):
        if not isinstance(data, str):
            self.fail("invalid")
        return super().to_internal_value(data)


class Submission(StrictSerializer):
    type = serializers.ChoiceField(choices=Feedback.Type.choices)
    title = TextField(max_length=150)
    message = TextField(max_length=5000)
    page = TextField(max_length=200, required=False, allow_blank=True)


class InboxFilters(StrictSerializer):
    type = serializers.ChoiceField(choices=Feedback.Type.choices, required=False)
    reporter_role = serializers.ChoiceField(choices=["student", "TPO", "HOD", "Admin"], required=False)
    search = TextField(required=False, max_length=150)
    from_date = serializers.DateField(required=False)
    to_date = serializers.DateField(required=False)
    limit = serializers.IntegerField(min_value=1, max_value=100, default=25)
    offset = serializers.IntegerField(min_value=0, max_value=2147483647, default=0)

    def validate(self, attrs):
        if "from_date" in attrs and "to_date" in attrs and attrs["from_date"] > attrs["to_date"]:
            raise serializers.ValidationError({"to_date": "Cannot precede from_date"})
        return attrs
