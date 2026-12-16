from decimal import Decimal

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import F, Q
from django.db.models.functions import Lower
from django.utils import timezone

from accounts.models import Campus


class MealSession(models.Model):
    class MealType(models.TextChoices):
        BREAKFAST = "breakfast", "Breakfast"
        LUNCH = "lunch", "Lunch"
        DINNER = "dinner", "Dinner"
        SNACKS = "snacks", "Snacks"

    campus = models.ForeignKey(Campus, on_delete=models.PROTECT, related_name="meal_sessions")
    meal_type = models.CharField(max_length=10, choices=MealType.choices)
    meal_date = models.DateField()
    check_in_cutoff = models.DateTimeField()
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="created_meal_sessions",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-meal_date", "meal_type"]
        constraints = [
            models.UniqueConstraint(
                fields=["campus", "meal_date", "meal_type"],
                name="uniq_meal_campus_date_type",
            ),
            models.CheckConstraint(
                condition=Q(meal_type__in=["breakfast", "lunch", "dinner", "snacks"]),
                name="meal_type_valid",
            ),
        ]
        indexes = [
            models.Index(fields=["campus", "meal_date"], name="meal_campus_date_idx"),
        ]

    def clean(self) -> None:
        if self.check_in_cutoff and self.meal_date:
            local_cutoff_date = timezone.localtime(self.check_in_cutoff).date()
            if local_cutoff_date > self.meal_date:
                raise ValidationError({"check_in_cutoff": "The check-in cutoff cannot be after the meal date."})
        if self.created_by_id:
            errors = {}
            if self.created_by.campus_id != self.campus_id:
                errors["created_by"] = "The meal session creator must belong to this campus."
            if self.created_by.role not in (self.created_by.Role.KITCHEN_STAFF, self.created_by.Role.CAMPUS_ADMIN):
                errors["created_by"] = "Only kitchen staff or campus admins can create meal sessions."
            if errors:
                raise ValidationError(errors)

    def __str__(self) -> str:
        return f"{self.get_meal_type_display()} — {self.meal_date} ({self.campus.code})"


class MealIntention(models.Model):
    class Choice(models.TextChoices):
        YES = "yes", "Yes"
        NO = "no", "No"
        UNSURE = "unsure", "Unsure"

    campus = models.ForeignKey(Campus, on_delete=models.PROTECT, related_name="meal_intentions")
    meal_session = models.ForeignKey(MealSession, on_delete=models.PROTECT, related_name="intentions")
    student = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="meal_intentions",
    )
    intention = models.CharField(max_length=10, choices=Choice.choices)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["meal_session_id", "student_id"]
        constraints = [
            models.UniqueConstraint(
                fields=["meal_session", "student"],
                name="uniq_intention_student_session",
            ),
            models.CheckConstraint(
                condition=Q(intention__in=["yes", "no", "unsure"]),
                name="intention_choice_valid",
            ),
        ]
        indexes = [
            models.Index(fields=["campus", "meal_session"], name="intention_campus_session_idx"),
        ]

    def clean(self) -> None:
        errors: dict[str, str] = {}
        if self.campus_id and self.meal_session_id and self.campus_id != self.meal_session.campus_id:
            errors["campus"] = "The campus must match the meal session."
        if self.student_id:
            if self.student.role != self.student.Role.STUDENT:
                errors["student"] = "Only student accounts can submit meal intentions."
            if self.campus_id and self.student.campus_id != self.campus_id:
                errors["student"] = "The student must belong to the same campus."
        if errors:
            raise ValidationError(errors)

    def __str__(self) -> str:
        return f"{self.student_id}: {self.intention} for meal session {self.meal_session_id}"


class MenuItem(models.Model):
    campus = models.ForeignKey(Campus, on_delete=models.PROTECT, related_name="menu_items")
    name = models.CharField(max_length=160)
    description = models.TextField(blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="created_menu_items",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]
        constraints = [
            models.UniqueConstraint(
                Lower("name"),
                F("campus"),
                name="uniq_menuitem_campus_name_ci",
            ),
        ]

    def clean(self) -> None:
        self.name = self.name.strip()
        if not self.name:
            raise ValidationError({"name": "A dish name is required."})
        if self.created_by_id and self.created_by.campus_id != self.campus_id:
            raise ValidationError({"created_by": "The menu item creator must belong to this campus."})
        if self.created_by_id and self.created_by.role not in (
            self.created_by.Role.KITCHEN_STAFF,
            self.created_by.Role.CAMPUS_ADMIN,
        ):
            raise ValidationError({"created_by": "Only kitchen staff or campus admins can create menu items."})

    def __str__(self) -> str:
        return f"{self.name} ({self.campus.code})"


class KitchenRecord(models.Model):
    campus = models.ForeignKey(Campus, on_delete=models.PROTECT)
    meal_session = models.ForeignKey(MealSession, on_delete=models.PROTECT)
    menu_item = models.ForeignKey(MenuItem, on_delete=models.PROTECT)
    measured_at = models.DateTimeField(default=timezone.now)
    recorded_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="%(class)s_records",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True
        indexes = [
            models.Index(fields=["campus", "measured_at"]),
        ]

    def clean(self) -> None:
        errors: dict[str, str] = {}
        if self.meal_session_id and self.campus_id and self.meal_session.campus_id != self.campus_id:
            errors["meal_session"] = "The meal session must belong to this campus."
        if self.menu_item_id and self.campus_id and self.menu_item.campus_id != self.campus_id:
            errors["menu_item"] = "The dish must belong to this campus."
        if self.recorded_by_id:
            if self.recorded_by.campus_id != self.campus_id:
                errors["recorded_by"] = "The recorder must belong to this campus."
            if self.recorded_by.role not in (
                self.recorded_by.Role.KITCHEN_STAFF,
                self.recorded_by.Role.CAMPUS_ADMIN,
            ):
                errors["recorded_by"] = "Only kitchen staff or campus admins can record kitchen operations."
        if self.measured_at and timezone.is_aware(self.measured_at) and self.measured_at > timezone.now():
            errors["measured_at"] = "A measurement timestamp cannot be in the future."
        if errors:
            raise ValidationError(errors)


class FoodProductionRecord(KitchenRecord):
    food_prepared_kg = models.DecimalField(max_digits=12, decimal_places=3)

    class Meta:
        ordering = ["-measured_at", "menu_item_id"]
        constraints = [
            models.UniqueConstraint(
                fields=["meal_session", "menu_item"],
                name="uniq_production_session_dish",
            ),
            models.CheckConstraint(
                condition=Q(food_prepared_kg__gte=Decimal("0")),
                name="production_quantity_nonnegative",
            ),
        ]
        indexes = [
            models.Index(fields=["campus", "measured_at"], name="production_campus_time_idx"),
        ]

    def clean(self) -> None:
        super().clean()
        errors: dict[str, str] = {}
        if self.pk and self.meal_session_id and self.menu_item_id:
            consumption = FoodConsumptionRecord.objects.filter(
                meal_session_id=self.meal_session_id,
                menu_item_id=self.menu_item_id,
            ).first()
            waste = FoodWasteRecord.objects.filter(
                meal_session_id=self.meal_session_id,
                menu_item_id=self.menu_item_id,
            ).first()
            if consumption and self.food_prepared_kg < consumption.food_served_kg:
                errors["food_prepared_kg"] = "Prepared quantity cannot be less than the quantity already served."
            if consumption and waste:
                expected_surplus = self.food_prepared_kg - consumption.food_served_kg
                if waste.unserved_surplus_kg != expected_surplus:
                    errors["food_prepared_kg"] = "Prepared quantity must remain consistent with the recorded surplus."
        if errors:
            raise ValidationError(errors)

    def __str__(self) -> str:
        return f"{self.menu_item} prepared: {self.food_prepared_kg} kg"


class FoodConsumptionRecord(KitchenRecord):
    food_served_kg = models.DecimalField(max_digits=12, decimal_places=3)

    class Meta:
        ordering = ["-measured_at", "menu_item_id"]
        constraints = [
            models.UniqueConstraint(
                fields=["meal_session", "menu_item"],
                name="uniq_consumption_session_dish",
            ),
            models.CheckConstraint(
                condition=Q(food_served_kg__gte=Decimal("0")),
                name="consumption_quantity_nonnegative",
            ),
        ]
        indexes = [
            models.Index(fields=["campus", "measured_at"], name="consumption_campus_time_idx"),
        ]

    def clean(self) -> None:
        super().clean()
        if not self.meal_session_id or not self.menu_item_id:
            return
        production = FoodProductionRecord.objects.filter(
            meal_session_id=self.meal_session_id,
            menu_item_id=self.menu_item_id,
        ).first()
        if production is None:
            raise ValidationError({"food_served_kg": "Record food production before recording consumption."})
        if self.food_served_kg > production.food_prepared_kg:
            raise ValidationError({"food_served_kg": "Food served cannot exceed food prepared."})
        waste = FoodWasteRecord.objects.filter(
            meal_session_id=self.meal_session_id,
            menu_item_id=self.menu_item_id,
        ).first()
        if waste and waste.unserved_surplus_kg != production.food_prepared_kg - self.food_served_kg:
            raise ValidationError({"food_served_kg": "Served quantity must remain consistent with the recorded surplus."})

    def __str__(self) -> str:
        return f"{self.menu_item} served: {self.food_served_kg} kg"


class FoodWasteRecord(KitchenRecord):
    unserved_surplus_kg = models.DecimalField(max_digits=12, decimal_places=3)
    plate_waste_kg = models.DecimalField(max_digits=12, decimal_places=3)

    class Meta:
        ordering = ["-measured_at", "menu_item_id"]
        constraints = [
            models.UniqueConstraint(
                fields=["meal_session", "menu_item"],
                name="uniq_waste_session_dish",
            ),
            models.CheckConstraint(
                condition=Q(unserved_surplus_kg__gte=Decimal("0")),
                name="waste_surplus_nonnegative",
            ),
            models.CheckConstraint(
                condition=Q(plate_waste_kg__gte=Decimal("0")),
                name="waste_plate_nonnegative",
            ),
        ]
        indexes = [
            models.Index(fields=["campus", "measured_at"], name="waste_campus_time_idx"),
        ]

    def clean(self) -> None:
        super().clean()
        if not self.meal_session_id or not self.menu_item_id:
            return
        production = FoodProductionRecord.objects.filter(
            meal_session_id=self.meal_session_id,
            menu_item_id=self.menu_item_id,
        ).first()
        consumption = FoodConsumptionRecord.objects.filter(
            meal_session_id=self.meal_session_id,
            menu_item_id=self.menu_item_id,
        ).first()
        if production is None or consumption is None:
            raise ValidationError({"unserved_surplus_kg": "Record production and consumption before recording waste."})
        if self.unserved_surplus_kg != production.food_prepared_kg - consumption.food_served_kg:
            raise ValidationError({"unserved_surplus_kg": "Unserved surplus must equal food prepared minus food served."})
        if self.plate_waste_kg > consumption.food_served_kg:
            raise ValidationError({"plate_waste_kg": "Plate waste cannot exceed food served."})

    def __str__(self) -> str:
        return f"{self.menu_item} surplus: {self.unserved_surplus_kg} kg, plate waste: {self.plate_waste_kg} kg"
