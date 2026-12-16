from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from django.utils import timezone
from rest_framework.exceptions import APIException, ValidationError

from accounts.models import User

from .models import (
    FoodConsumptionRecord,
    FoodProductionRecord,
    FoodWasteRecord,
    MealIntention,
    MealSession,
    MenuItem,
)


class RecordConflict(APIException):
    status_code = 409
    default_detail = "A record for this meal and dish already exists."
    default_code = "record_conflict"


def _validate_instance(instance) -> None:
    try:
        instance.full_clean(validate_unique=False, validate_constraints=False)
    except DjangoValidationError as error:
        if hasattr(error, "message_dict"):
            raise ValidationError(error.message_dict) from error
        raise ValidationError(error.messages) from error


def _create(instance):
    try:
        with transaction.atomic():
            _validate_instance(instance)
            instance.save(force_insert=True)
    except IntegrityError as error:
        raise RecordConflict() from error
    return instance


def create_meal_session(*, campus, actor: User, validated_data: dict):
    return _create(MealSession(campus=campus, created_by=actor, **validated_data))


def _check_cutoff(session: MealSession) -> None:
    if timezone.now() >= session.check_in_cutoff:
        raise ValidationError({"meal_session": "The check-in cutoff has passed."})


def create_meal_intention(*, student: User, session: MealSession, intention: str):
    try:
        with transaction.atomic():
            locked_session = MealSession.objects.select_for_update().get(
                pk=session.pk,
                campus_id=student.campus_id,
            )
            _check_cutoff(locked_session)
            return _create(
                MealIntention(
                    campus_id=student.campus_id,
                    meal_session=locked_session,
                    student=student,
                    intention=intention,
                )
            )
    except MealSession.DoesNotExist as error:
        raise ValidationError({"meal_session": "The meal session is not available on your campus."}) from error


def update_meal_intention(*, student: User, intention_record: MealIntention, intention: str):
    try:
        with transaction.atomic():
            session = MealSession.objects.select_for_update().get(
                pk=intention_record.meal_session_id,
                campus_id=student.campus_id,
            )
            record = MealIntention.objects.select_for_update().get(
                pk=intention_record.pk,
                student=student,
                campus_id=student.campus_id,
            )
            _check_cutoff(session)
            record.intention = intention
            _validate_instance(record)
            record.save(update_fields=["intention", "updated_at"])
            return record
    except (MealSession.DoesNotExist, MealIntention.DoesNotExist) as error:
        raise ValidationError({"meal_session": "The meal intention is not available."}) from error


def create_menu_item(*, campus, actor: User, validated_data: dict):
    return _create(MenuItem(campus=campus, created_by=actor, **validated_data))


def create_kitchen_record(*, model, campus, actor: User, validated_data: dict):
    return _create(model(campus=campus, recorded_by=actor, **validated_data))


def create_production_record(*, campus, actor: User, validated_data: dict):
    return create_kitchen_record(
        model=FoodProductionRecord,
        campus=campus,
        actor=actor,
        validated_data=validated_data,
    )


def create_consumption_record(*, campus, actor: User, validated_data: dict):
    return create_kitchen_record(
        model=FoodConsumptionRecord,
        campus=campus,
        actor=actor,
        validated_data=validated_data,
    )


def create_waste_record(*, campus, actor: User, validated_data: dict):
    return create_kitchen_record(
        model=FoodWasteRecord,
        campus=campus,
        actor=actor,
        validated_data=validated_data,
    )


def update_kitchen_record(*, record, actor: User, validated_data: dict):
    try:
        with transaction.atomic():
            locked = record.__class__.objects.select_for_update().select_related(
                "meal_session",
                "menu_item",
                "campus",
            ).get(pk=record.pk, campus_id=actor.campus_id)
            for field, value in validated_data.items():
                setattr(locked, field, value)
            _validate_instance(locked)
            locked.save()
            return locked
    except record.__class__.DoesNotExist as error:
        raise ValidationError({"id": "The operational record is not available."}) from error
