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
    SurplusFoodClaim,
    SurplusFoodOffer,
    SurplusFoodStatusHistory,
    FoodSafetyReview,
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


ALLOWED_OFFER_TRANSITIONS = {
    SurplusFoodOffer.Status.DRAFT: {
        SurplusFoodOffer.Status.PENDING_APPROVAL,
        SurplusFoodOffer.Status.CANCELLED,
    },
    SurplusFoodOffer.Status.PENDING_APPROVAL: {
        SurplusFoodOffer.Status.AVAILABLE,
        SurplusFoodOffer.Status.REJECTED,
        SurplusFoodOffer.Status.CANCELLED,
    },
    SurplusFoodOffer.Status.AVAILABLE: {
        SurplusFoodOffer.Status.CLAIMED,
        SurplusFoodOffer.Status.EXPIRED,
        SurplusFoodOffer.Status.CANCELLED,
    },
    SurplusFoodOffer.Status.CLAIMED: {
        SurplusFoodOffer.Status.AVAILABLE,
        SurplusFoodOffer.Status.COLLECTION_SCHEDULED,
        SurplusFoodOffer.Status.EXPIRED,
        SurplusFoodOffer.Status.CANCELLED,
    },
    SurplusFoodOffer.Status.COLLECTION_SCHEDULED: {
        SurplusFoodOffer.Status.COLLECTED,
        SurplusFoodOffer.Status.EXPIRED,
        SurplusFoodOffer.Status.CANCELLED,
    },
    SurplusFoodOffer.Status.COLLECTED: {
        SurplusFoodOffer.Status.HANDED_OVER,
        SurplusFoodOffer.Status.CANCELLED,
    },
    SurplusFoodOffer.Status.HANDED_OVER: set(),
    SurplusFoodOffer.Status.REJECTED: set(),
    SurplusFoodOffer.Status.EXPIRED: set(),
    SurplusFoodOffer.Status.CANCELLED: set(),
}


def _transition_offer(*, offer: SurplusFoodOffer, actor: User, new_status: str, note: str = ""):
    locked = SurplusFoodOffer.objects.select_for_update().get(pk=offer.pk)
    if new_status not in ALLOWED_OFFER_TRANSITIONS.get(locked.status, set()):
        raise ValidationError(
            {"status": f"{locked.status} cannot transition to {new_status}."}
        )
    previous_status = locked.status
    locked.status = new_status
    locked.save(update_fields=["status", "updated_at"])
    SurplusFoodStatusHistory.objects.create(
        offer=locked,
        previous_status=previous_status,
        new_status=new_status,
        actor=actor,
        note=note,
    )
    return locked


def create_surplus_offer(*, campus, actor: User, validated_data: dict):
    return _create(
        SurplusFoodOffer(
            campus=campus,
            created_by=actor,
            status=SurplusFoodOffer.Status.DRAFT,
            **validated_data,
        )
    )


def submit_surplus_offer(*, offer: SurplusFoodOffer, actor: User):
    if offer.campus_id != actor.campus_id:
        raise ValidationError({"campus": "The offer is not available on this campus."})
    with transaction.atomic():
        locked = SurplusFoodOffer.objects.select_for_update().get(pk=offer.pk)
        if locked.status != SurplusFoodOffer.Status.DRAFT:
            raise ValidationError({"status": "Only draft offers can be submitted."})
        if timezone.now() >= locked.collection_deadline:
            raise ValidationError({"collection_deadline": "The collection deadline has passed."})
        return _transition_offer(
            offer=locked,
            actor=actor,
            new_status=SurplusFoodOffer.Status.PENDING_APPROVAL,
            note="Submitted for human food-safety review.",
        )


def review_surplus_offer(*, offer: SurplusFoodOffer, actor: User, review_data: dict):
    if offer.campus_id != actor.campus_id:
        raise ValidationError({"campus": "The offer is not available on this campus."})
    if actor.role not in (User.Role.KITCHEN_STAFF, User.Role.CAMPUS_ADMIN):
        raise ValidationError({"reviewed_by": "Only authorized kitchen or campus staff can review offers."})
    with transaction.atomic():
        locked = SurplusFoodOffer.objects.select_for_update().get(pk=offer.pk)
        if locked.status != SurplusFoodOffer.Status.PENDING_APPROVAL:
            raise ValidationError({"status": "Only pending offers can be reviewed."})
        if hasattr(locked, "safety_review"):
            raise ValidationError({"offer": "This offer already has a food-safety review."})
        review = FoodSafetyReview(
            offer=locked,
            reviewed_by=actor,
            reviewed_at=timezone.now(),
            **review_data,
        )
        _validate_instance(review)
        review.save(force_insert=True)
        decision = review.decision
        if decision == FoodSafetyReview.Decision.APPROVED:
            if timezone.now() >= locked.collection_deadline:
                raise ValidationError({"collection_deadline": "The collection deadline has passed."})
            return _transition_offer(
                offer=locked,
                actor=actor,
                new_status=SurplusFoodOffer.Status.AVAILABLE,
                note="Human food-safety review approved the offer.",
            )
        return _transition_offer(
            offer=locked,
            actor=actor,
            new_status=SurplusFoodOffer.Status.REJECTED,
            note="Human food-safety review rejected or flagged the offer.",
        )


def claim_surplus_offer(*, offer: SurplusFoodOffer, actor: User):
    profile = getattr(actor, "ngo_profile", None)
    if not profile or profile.verification_status != profile.VerificationStatus.VERIFIED:
        raise ValidationError({"ngo": "A verified NGO partner account is required."})
    with transaction.atomic():
        locked = SurplusFoodOffer.objects.select_for_update().select_related("campus").get(pk=offer.pk)
        if locked.status != SurplusFoodOffer.Status.AVAILABLE:
            raise ValidationError({"status": "Only available offers can be claimed."})
        if timezone.now() >= locked.collection_deadline:
            _transition_offer(
                offer=locked,
                actor=actor,
                new_status=SurplusFoodOffer.Status.EXPIRED,
                note="Offer expired before claim.",
            )
            raise ValidationError({"collection_deadline": "The collection deadline has passed."})
        if not profile.campuses.filter(pk=locked.campus_id).exists():
            raise ValidationError({"campus": "The NGO is not assigned to this campus."})
        if hasattr(locked, "claim"):
            raise ValidationError({"offer": "This offer has already been claimed."})
        claim = SurplusFoodClaim(
            offer=locked,
            ngo_profile=profile,
            claimed_by=actor,
        )
        claim.save(force_insert=True)
        return _transition_offer(
            offer=locked,
            actor=actor,
            new_status=SurplusFoodOffer.Status.CLAIMED,
            note="NGO partner claimed the offer.",
        )


def decline_surplus_offer(*, offer: SurplusFoodOffer, actor: User, note: str = ""):
    profile = getattr(actor, "ngo_profile", None)
    with transaction.atomic():
        locked = SurplusFoodOffer.objects.select_for_update().get(pk=offer.pk)
        claim = getattr(locked, "claim", None)
        if not claim or claim.claimed_by_id != actor.pk:
            raise ValidationError({"offer": "Only the claiming NGO can decline this offer."})
        if locked.status != SurplusFoodOffer.Status.CLAIMED:
            raise ValidationError({"status": "Only claimed offers can be declined."})
        claim.delete()
        return _transition_offer(
            offer=locked,
            actor=actor,
            new_status=SurplusFoodOffer.Status.AVAILABLE,
            note=note or "Claim declined by the NGO partner.",
        )


def schedule_surplus_collection(*, offer: SurplusFoodOffer, actor: User, scheduled_at, contact_name: str, contact_phone: str):
    with transaction.atomic():
        locked = SurplusFoodOffer.objects.select_for_update().get(pk=offer.pk)
        try:
            claim = SurplusFoodClaim.objects.select_for_update().get(offer_id=locked.pk)
        except SurplusFoodClaim.DoesNotExist:
            raise ValidationError({"offer": "Only the claiming NGO can schedule collection."})
        if claim.claimed_by_id != actor.pk:
            raise ValidationError({"offer": "Only the claiming NGO can schedule collection."})
        if locked.status != SurplusFoodOffer.Status.CLAIMED:
            raise ValidationError({"status": "Only claimed offers can be scheduled."})
        if timezone.is_naive(scheduled_at):
            raise ValidationError({"collection_scheduled_at": "Include a timezone offset."})
        if scheduled_at < timezone.now() or scheduled_at > locked.collection_deadline:
            raise ValidationError(
                {"collection_scheduled_at": "The schedule must be in the future and before the collection deadline."}
            )
        claim.collection_scheduled_at = scheduled_at
        claim.collection_contact_name = contact_name
        claim.collection_contact_phone = contact_phone
        claim.save(update_fields=[
            "collection_scheduled_at",
            "collection_contact_name",
            "collection_contact_phone",
        ])
        return _transition_offer(
            offer=locked,
            actor=actor,
            new_status=SurplusFoodOffer.Status.COLLECTION_SCHEDULED,
            note="Collection schedule recorded.",
        )


def confirm_surplus_collection(*, offer: SurplusFoodOffer, actor: User):
    with transaction.atomic():
        locked = SurplusFoodOffer.objects.select_for_update().get(pk=offer.pk)
        try:
            claim = SurplusFoodClaim.objects.select_for_update().get(offer_id=locked.pk)
        except SurplusFoodClaim.DoesNotExist:
            raise ValidationError({"offer": "Only the claiming NGO can confirm collection."})
        if claim.claimed_by_id != actor.pk:
            raise ValidationError({"offer": "Only the claiming NGO can confirm collection."})
        if locked.status != SurplusFoodOffer.Status.COLLECTION_SCHEDULED:
            raise ValidationError({"status": "Collection is not scheduled."})
        claim.collection_confirmed_at = timezone.now()
        claim.collection_confirmed_by = actor
        claim.save(update_fields=["collection_confirmed_at", "collection_confirmed_by"])
        return _transition_offer(
            offer=locked,
            actor=actor,
            new_status=SurplusFoodOffer.Status.COLLECTED,
            note="NGO confirmed collection.",
        )


def handover_surplus_offer(*, offer: SurplusFoodOffer, actor: User):
    if offer.campus_id != actor.campus_id:
        raise ValidationError({"campus": "The offer is not available on this campus."})
    if actor.role not in (User.Role.KITCHEN_STAFF, User.Role.CAMPUS_ADMIN):
        raise ValidationError({"actor": "Only authorized kitchen or campus staff can hand over food."})
    with transaction.atomic():
        locked = SurplusFoodOffer.objects.select_for_update().get(pk=offer.pk)
        try:
            claim = SurplusFoodClaim.objects.select_for_update().get(offer_id=locked.pk)
        except SurplusFoodClaim.DoesNotExist:
            raise ValidationError({"claim": "Collection must be confirmed before handover."})
        if claim.collection_confirmed_at is None:
            raise ValidationError({"claim": "Collection must be confirmed before handover."})
        if locked.status != SurplusFoodOffer.Status.COLLECTED:
            raise ValidationError({"status": "The offer must be collected before handover."})
        claim.handover_confirmed_at = timezone.now()
        claim.handover_confirmed_by = actor
        claim.save(update_fields=["handover_confirmed_at", "handover_confirmed_by"])
        return _transition_offer(
            offer=locked,
            actor=actor,
            new_status=SurplusFoodOffer.Status.HANDED_OVER,
            note="Kitchen staff recorded handover.",
        )


def cancel_surplus_offer(*, offer: SurplusFoodOffer, actor: User, note: str = ""):
    if offer.campus_id != actor.campus_id:
        raise ValidationError({"campus": "The offer is not available on this campus."})
    if actor.role not in (User.Role.KITCHEN_STAFF, User.Role.CAMPUS_ADMIN):
        raise ValidationError({"actor": "Only authorized campus or kitchen staff can cancel offers."})
    with transaction.atomic():
        locked = SurplusFoodOffer.objects.select_for_update().get(pk=offer.pk)
        return _transition_offer(
            offer=locked,
            actor=actor,
            new_status=SurplusFoodOffer.Status.CANCELLED,
            note=note or "Offer cancelled by campus staff.",
        )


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
