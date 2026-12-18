from collections.abc import Mapping
from datetime import datetime
from decimal import Decimal

from django.utils import timezone
from django.utils.dateparse import parse_datetime
from rest_framework import serializers

from .models import (
    FoodConsumptionRecord,
    FoodProductionRecord,
    FoodWasteRecord,
    MealIntention,
    MealSession,
    MenuItem,
    SurplusFoodClaim,
    SurplusFoodOffer,
    SurplusFoodStatusHistory,
    FoodSafetyReview,
)


class StrictSerializerMixin:
    def to_internal_value(self, data):
        if isinstance(data, Mapping):
            unknown_fields = set(data) - set(self.fields)
            read_only_fields = {name for name, field in self.fields.items() if field.read_only}
            supplied_read_only_fields = set(data) & read_only_fields
            errors = {}
            if unknown_fields:
                errors.update({name: ["Unknown field."] for name in sorted(unknown_fields)})
            if supplied_read_only_fields:
                errors.update({name: ["This field is read-only."] for name in sorted(supplied_read_only_fields)})
            if errors:
                raise serializers.ValidationError(errors)
        return super().to_internal_value(data)


class AwareDateTimeField(serializers.DateTimeField):
    def to_internal_value(self, value):
        parsed_value = parse_datetime(value) if isinstance(value, str) else value
        if isinstance(parsed_value, datetime) and timezone.is_naive(parsed_value):
            raise serializers.ValidationError("Include a timezone offset in the timestamp.")
        return super().to_internal_value(value)


class MealSessionSerializer(StrictSerializerMixin, serializers.ModelSerializer):
    campus_id = serializers.IntegerField(read_only=True)
    check_in_cutoff = AwareDateTimeField()

    class Meta:
        model = MealSession
        fields = ["id", "campus_id", "meal_type", "meal_date", "check_in_cutoff", "created_at"]
        read_only_fields = ["id", "campus_id", "created_at"]

    def validate(self, attrs):
        meal_date = attrs.get("meal_date", getattr(self.instance, "meal_date", None))
        cutoff = attrs.get("check_in_cutoff", getattr(self.instance, "check_in_cutoff", None))
        if meal_date and cutoff and timezone.localtime(cutoff).date() > meal_date:
            raise serializers.ValidationError(
                {"check_in_cutoff": "The check-in cutoff cannot be after the meal date."}
            )
        return attrs


class MealIntentionSerializer(StrictSerializerMixin, serializers.ModelSerializer):
    campus_id = serializers.IntegerField(read_only=True)
    meal_session = serializers.PrimaryKeyRelatedField(queryset=MealSession.objects.none())
    meal_date = serializers.DateField(source="meal_session.meal_date", read_only=True)
    meal_type = serializers.CharField(source="meal_session.meal_type", read_only=True)

    class Meta:
        model = MealIntention
        fields = [
            "id",
            "campus_id",
            "meal_session",
            "meal_date",
            "meal_type",
            "intention",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["id", "campus_id", "meal_date", "meal_type", "created_at", "updated_at"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request:
            self.fields["meal_session"].queryset = MealSession.objects.filter(campus_id=request.user.campus_id)

    def validate(self, attrs):
        user = self.context["request"].user
        if user.role != user.Role.STUDENT:
            raise serializers.ValidationError("Only students can submit meal intentions.")
        session = attrs.get("meal_session", self.instance.meal_session if self.instance else None)
        if self.instance and session and session.pk != self.instance.meal_session_id:
            raise serializers.ValidationError({"meal_session": "An intention cannot be moved to another meal session."})
        if session and timezone.now() >= session.check_in_cutoff:
            raise serializers.ValidationError({"meal_session": "The check-in cutoff has passed."})
        return attrs


class MealIntentionAggregateSerializer(serializers.ModelSerializer):
    yes_count = serializers.IntegerField(read_only=True)
    no_count = serializers.IntegerField(read_only=True)
    unsure_count = serializers.IntegerField(read_only=True)
    total_count = serializers.SerializerMethodField()

    class Meta:
        model = MealSession
        fields = ["id", "meal_date", "meal_type", "yes_count", "no_count", "unsure_count", "total_count"]

    def get_total_count(self, session: MealSession) -> int:
        return session.yes_count + session.no_count + session.unsure_count


class MenuItemSerializer(StrictSerializerMixin, serializers.ModelSerializer):
    campus_id = serializers.IntegerField(read_only=True)

    class Meta:
        model = MenuItem
        fields = ["id", "campus_id", "name", "description", "created_at"]
        read_only_fields = ["id", "campus_id", "created_at"]

    def validate_name(self, value: str) -> str:
        value = value.strip()
        campus_id = self.context["request"].user.campus_id
        duplicate = MenuItem.objects.filter(campus_id=campus_id, name__iexact=value)
        if self.instance:
            duplicate = duplicate.exclude(pk=self.instance.pk)
        if duplicate.exists():
            raise serializers.ValidationError("A dish with this name already exists on this campus.")
        return value


class SurplusFoodOfferSerializer(StrictSerializerMixin, serializers.ModelSerializer):
    campus_id = serializers.IntegerField(read_only=True)
    quantity_kg = serializers.DecimalField(max_digits=12, decimal_places=3, min_value=Decimal("0.001"))
    prepared_at = AwareDateTimeField()
    available_at = AwareDateTimeField()
    collection_deadline = AwareDateTimeField()

    class Meta:
        model = SurplusFoodOffer
        fields = [
            "id",
            "campus_id",
            "meal_session",
            "menu_item",
            "food_item",
            "quantity_kg",
            "prepared_at",
            "available_at",
            "collection_deadline",
            "packaging_details",
            "holding_information",
            "status",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "campus_id",
            "status",
            "created_at",
            "updated_at",
        ]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request:
            campus_id = request.user.campus_id
            self.fields["meal_session"].queryset = MealSession.objects.filter(campus_id=campus_id)
            self.fields["menu_item"].queryset = MenuItem.objects.filter(campus_id=campus_id)

    def validate(self, attrs):
        prepared_at = attrs.get("prepared_at", getattr(self.instance, "prepared_at", None))
        available_at = attrs.get("available_at", getattr(self.instance, "available_at", None))
        deadline = attrs.get("collection_deadline", getattr(self.instance, "collection_deadline", None))
        if prepared_at and available_at and prepared_at > available_at:
            raise serializers.ValidationError({"prepared_at": "Preparation time cannot be after availability."})
        if available_at and deadline and deadline < available_at:
            raise serializers.ValidationError({"collection_deadline": "Deadline cannot be before availability."})
        if deadline and deadline <= timezone.now():
            raise serializers.ValidationError({"collection_deadline": "Deadline must be in the future."})
        return attrs


class FoodSafetyReviewSerializer(StrictSerializerMixin, serializers.ModelSerializer):
    reviewed_at = serializers.DateTimeField(read_only=True)

    class Meta:
        model = FoodSafetyReview
        fields = [
            "id",
            "food_identified",
            "allergen_information_available",
            "package_integrity_checked",
            "contamination_risk_reviewed",
            "human_reviewer_notes",
            "preparation_information",
            "holding_information",
            "decision",
            "reviewed_at",
        ]
        read_only_fields = ["id", "reviewed_at"]

    def validate(self, attrs):
        decision = attrs.get("decision", getattr(self.instance, "decision", None))
        if decision == FoodSafetyReview.Decision.APPROVED:
            required = [
                "food_identified",
                "allergen_information_available",
                "package_integrity_checked",
                "contamination_risk_reviewed",
            ]
            for field in required:
                if not attrs.get(field, getattr(self.instance, field, False)):
                    raise serializers.ValidationError(
                        {field: "This check must be confirmed before human approval."}
                    )
        return attrs


class CollectionScheduleSerializer(StrictSerializerMixin, serializers.Serializer):
    collection_scheduled_at = AwareDateTimeField()
    collection_contact_name = serializers.CharField(max_length=150)
    collection_contact_phone = serializers.CharField(max_length=40)


class SurplusFoodClaimSerializer(serializers.ModelSerializer):
    ngoOrganizationName = serializers.CharField(source="ngo_profile.organization_name", read_only=True)
    claimedAt = serializers.DateTimeField(source="claimed_at", read_only=True)
    collectionScheduledAt = serializers.DateTimeField(source="collection_scheduled_at", read_only=True)
    collectionContactName = serializers.CharField(source="collection_contact_name", read_only=True)
    collectionContactPhone = serializers.CharField(source="collection_contact_phone", read_only=True)
    collectionConfirmedAt = serializers.DateTimeField(source="collection_confirmed_at", read_only=True)
    handoverConfirmedAt = serializers.DateTimeField(source="handover_confirmed_at", read_only=True)

    class Meta:
        model = SurplusFoodClaim
        fields = [
            "id",
            "ngoOrganizationName",
            "claimedAt",
            "collectionScheduledAt",
            "collectionContactName",
            "collectionContactPhone",
            "collectionConfirmedAt",
            "handoverConfirmedAt",
        ]


class SurplusFoodStatusHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = SurplusFoodStatusHistory
        fields = [
            "id",
            "previous_status",
            "new_status",
            "actor",
            "note",
            "created_at",
        ]


class KitchenRecordSerializer(StrictSerializerMixin, serializers.ModelSerializer):
    campus_id = serializers.IntegerField(read_only=True)
    meal_session = serializers.PrimaryKeyRelatedField(queryset=MealSession.objects.none())
    menu_item = serializers.PrimaryKeyRelatedField(queryset=MenuItem.objects.none())
    measured_at = AwareDateTimeField(default=timezone.now)

    class Meta:
        fields = [
            "id",
            "campus_id",
            "meal_session",
            "menu_item",
            "measured_at",
            "created_at",
        ]
        read_only_fields = ["id", "campus_id", "created_at"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        request = self.context.get("request")
        if request:
            campus_id = request.user.campus_id
            self.fields["meal_session"].queryset = MealSession.objects.filter(campus_id=campus_id)
            self.fields["menu_item"].queryset = MenuItem.objects.filter(campus_id=campus_id)

    def validate_measured_at(self, value):
        if value > timezone.now():
            raise serializers.ValidationError("A measurement timestamp cannot be in the future.")
        return value


class FoodProductionRecordSerializer(KitchenRecordSerializer):
    food_prepared_kg = serializers.DecimalField(max_digits=12, decimal_places=3, min_value=Decimal("0"))

    class Meta(KitchenRecordSerializer.Meta):
        model = FoodProductionRecord
        fields = KitchenRecordSerializer.Meta.fields + ["food_prepared_kg"]


class FoodConsumptionRecordSerializer(KitchenRecordSerializer):
    food_served_kg = serializers.DecimalField(max_digits=12, decimal_places=3, min_value=Decimal("0"))

    class Meta(KitchenRecordSerializer.Meta):
        model = FoodConsumptionRecord
        fields = KitchenRecordSerializer.Meta.fields + ["food_served_kg"]


class FoodWasteRecordSerializer(KitchenRecordSerializer):
    unserved_surplus_kg = serializers.DecimalField(max_digits=12, decimal_places=3, min_value=Decimal("0"))
    plate_waste_kg = serializers.DecimalField(max_digits=12, decimal_places=3, min_value=Decimal("0"))

    class Meta(KitchenRecordSerializer.Meta):
        model = FoodWasteRecord
        fields = KitchenRecordSerializer.Meta.fields + ["unserved_surplus_kg", "plate_waste_kg"]
