from datetime import timedelta
from decimal import Decimal
import threading

from django.db import close_old_connections, connections, IntegrityError, transaction
from django.test import TestCase, TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework.exceptions import ValidationError

from . import services

from accounts.models import Campus, NGOProfile, User

from .models import (
    FoodProductionRecord,
    MealIntention,
    MealSession,
    MenuItem,
    SurplusFoodOffer,
    FoodSafetyReview,
)


class OperationsApiTests(TestCase):
    def setUp(self) -> None:
        self.campus = Campus.objects.create(name="North Campus", code="north")
        self.other_campus = Campus.objects.create(name="South Campus", code="south")
        self.student = self.create_user("student@example.com", self.campus, User.Role.STUDENT)
        self.other_student = self.create_user("other.student@example.com", self.campus, User.Role.STUDENT)
        self.kitchen_staff = self.create_user("kitchen@example.com", self.campus, User.Role.KITCHEN_STAFF)
        self.campus_admin = self.create_user("admin@example.com", self.campus, User.Role.CAMPUS_ADMIN)
        self.other_staff = self.create_user("other.kitchen@example.com", self.other_campus, User.Role.KITCHEN_STAFF)
        self.session = self.create_session(self.campus, self.kitchen_staff)
        self.other_session = self.create_session(self.other_campus, self.other_staff)
        self.menu_item = MenuItem.objects.create(
            campus=self.campus,
            name="Vegetable curry",
            created_by=self.kitchen_staff,
        )
        self.client = APIClient(enforce_csrf_checks=True)
        csrf = self.client.get("/api/auth/csrf/")
        self.client.credentials(HTTP_X_CSRFTOKEN=csrf.json()["csrfToken"])

    @staticmethod
    def create_user(email: str, campus: Campus, role: str) -> User:
        return User.objects.create_user(
            email=email,
            password="A-valid-demo-passphrase-42",
            campus=campus,
            role=role,
        )

    @staticmethod
    def create_session(campus: Campus, creator: User, *, cutoff=None, meal_date=None) -> MealSession:
        return MealSession.objects.create(
            campus=campus,
            meal_type=MealSession.MealType.LUNCH,
            meal_date=meal_date or timezone.localdate() + timedelta(days=2),
            check_in_cutoff=cutoff or timezone.now() + timedelta(days=1),
            created_by=creator,
        )

    def authenticate(self, user: User, *, csrf: bool = True) -> None:
        self.client.credentials()
        self.client.force_login(user)
        if csrf:
            response = self.client.get("/api/auth/csrf/")
            self.client.credentials(HTTP_X_CSRFTOKEN=response.json()["csrfToken"])

    def test_api_requires_authentication_and_session_csrf(self) -> None:
        response = self.client.get("/api/v1/meals/")
        self.assertEqual(response.status_code, 403)

        self.authenticate(self.student, csrf=False)
        response = self.client.post(
            "/api/v1/meal-intentions/",
            {"meal_session": self.session.pk, "intention": "yes"},
            format="json",
        )
        self.assertEqual(response.status_code, 403)
        self.assertFalse(MealIntention.objects.exists())

    def test_meal_sessions_are_campus_scoped_and_staff_only_to_create(self) -> None:
        self.authenticate(self.student)
        response = self.client.get("/api/v1/meals/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([row["id"] for row in response.json()], [self.session.pk])
        self.assertEqual(
            self.client.post(
                "/api/v1/meals/",
                {
                    "meal_type": "dinner",
                    "meal_date": (timezone.localdate() + timedelta(days=3)).isoformat(),
                    "check_in_cutoff": (timezone.now() + timedelta(days=2)).isoformat(),
                },
                format="json",
            ).status_code,
            403,
        )

        self.authenticate(self.kitchen_staff)
        response = self.client.post(
            "/api/v1/meals/",
            {
                "meal_type": "dinner",
                "meal_date": (timezone.localdate() + timedelta(days=3)).isoformat(),
                "check_in_cutoff": (timezone.now() + timedelta(days=2)).isoformat(),
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        created = MealSession.objects.get(pk=response.json()["id"])
        self.assertEqual(created.campus_id, self.campus.pk)
        self.assertEqual(created.created_by_id, self.kitchen_staff.pk)

        duplicate = self.client.post(
            "/api/v1/meals/",
            {
                "meal_type": "lunch",
                "meal_date": self.session.meal_date.isoformat(),
                "check_in_cutoff": self.session.check_in_cutoff.isoformat(),
            },
            format="json",
        )
        self.assertEqual(duplicate.status_code, 409)

    def test_meal_session_rejects_cutoff_after_meal_date(self) -> None:
        self.authenticate(self.kitchen_staff)
        meal_date = timezone.localdate() + timedelta(days=2)
        response = self.client.post(
            "/api/v1/meals/",
            {
                "meal_type": "breakfast",
                "meal_date": meal_date.isoformat(),
                "check_in_cutoff": timezone.make_aware(
                    timezone.datetime.combine(meal_date + timedelta(days=1), timezone.datetime.min.time())
                ).isoformat(),
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("check_in_cutoff", response.json())

    def test_student_can_create_update_and_only_read_their_intentions(self) -> None:
        self.authenticate(self.student)
        created = self.client.post(
            "/api/v1/meal-intentions/",
            {"meal_session": self.session.pk, "intention": "yes"},
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.json()["intention"], "yes")

        updated = self.client.patch(
            f"/api/v1/meal-intentions/{created.json()['id']}/",
            {"intention": "unsure"},
            format="json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["intention"], "unsure")

        duplicate = self.client.post(
            "/api/v1/meal-intentions/",
            {"meal_session": self.session.pk, "intention": "no"},
            format="json",
        )
        self.assertEqual(duplicate.status_code, 409)

        self.authenticate(self.other_student)
        self.assertEqual(self.client.get("/api/v1/meal-intentions/").json(), [])
        self.assertEqual(
            self.client.patch(
                f"/api/v1/meal-intentions/{created.json()['id']}/",
                {"intention": "no"},
                format="json",
            ).status_code,
            404,
        )

    def test_meal_intentions_reject_cutoff_and_privileged_fields(self) -> None:
        past_session = self.create_session(
            self.campus,
            self.kitchen_staff,
            cutoff=timezone.now() - timedelta(minutes=1),
            meal_date=timezone.localdate() - timedelta(days=1),
        )
        self.authenticate(self.student)

        cutoff_response = self.client.post(
            "/api/v1/meal-intentions/",
            {"meal_session": past_session.pk, "intention": "yes"},
            format="json",
        )
        self.assertEqual(cutoff_response.status_code, 400)

        forged_response = self.client.post(
            "/api/v1/meal-intentions/",
            {
                "meal_session": self.session.pk,
                "intention": "yes",
                "student": self.other_student.pk,
                "campus": self.other_campus.pk,
            },
            format="json",
        )
        self.assertEqual(forged_response.status_code, 400)
        self.assertFalse(MealIntention.objects.exists())

    def test_kitchen_sees_aggregates_not_individual_student_information(self) -> None:
        for student, intention in (
            (self.student, "yes"),
            (self.other_student, "no"),
        ):
            self.authenticate(student)
            response = self.client.post(
                "/api/v1/meal-intentions/",
                {"meal_session": self.session.pk, "intention": intention},
                format="json",
            )
            self.assertEqual(response.status_code, 201)

        self.authenticate(self.kitchen_staff)
        response = self.client.get("/api/v1/meal-intentions/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(
            response.json(),
            [
                {
                    "id": self.session.pk,
                    "meal_date": self.session.meal_date.isoformat(),
                    "meal_type": "lunch",
                    "yes_count": 1,
                    "no_count": 1,
                    "unsure_count": 0,
                    "total_count": 2,
                }
            ],
        )
        self.assertNotIn("student@example.com", response.content.decode())
        self.assertNotIn("other.student@example.com", response.content.decode())
        self.assertNotIn("student", response.json()[0])

        forbidden_detail = self.client.patch(
            f"/api/v1/meal-intentions/{MealIntention.objects.first().pk}/",
            {"intention": "unsure"},
            format="json",
        )
        self.assertEqual(forbidden_detail.status_code, 403)

    def test_campus_isolation_applies_to_sessions_and_kitchen_filters(self) -> None:
        self.authenticate(self.kitchen_staff)
        sessions = self.client.get("/api/v1/meals/").json()
        self.assertEqual([row["id"] for row in sessions], [self.session.pk])
        self.assertEqual(
            self.client.get(f"/api/v1/kitchen/production/?meal_session={self.other_session.pk}").status_code,
            404,
        )
        self.assertEqual(
            self.client.get(f"/api/v1/meals/?meal_session={self.other_session.pk}").status_code,
            404,
        )

        response = self.client.post(
            "/api/v1/kitchen/production/",
            {
                "meal_session": self.other_session.pk,
                "menu_item": self.menu_item.pk,
                "food_prepared_kg": "1.000",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertFalse(FoodProductionRecord.objects.exists())

    def test_kitchen_records_enforce_units_quantities_and_workflow(self) -> None:
        self.authenticate(self.student)
        self.assertEqual(self.client.get("/api/v1/kitchen/production/").status_code, 403)

        self.authenticate(self.kitchen_staff)
        menu_response = self.client.post(
            "/api/v1/kitchen/menu-items/",
            {"name": "  Rice  ", "description": "Steamed rice"},
            format="json",
        )
        self.assertEqual(menu_response.status_code, 201)
        rice = MenuItem.objects.get(pk=menu_response.json()["id"])
        self.assertEqual(rice.name, "Rice")
        duplicate_menu = self.client.post(
            "/api/v1/kitchen/menu-items/",
            {"name": "rice"},
            format="json",
        )
        self.assertEqual(duplicate_menu.status_code, 400)

        production_path = "/api/v1/kitchen/production/"
        base_payload = {"meal_session": self.session.pk, "menu_item": rice.pk}
        negative = self.client.post(
            production_path,
            {**base_payload, "food_prepared_kg": "-0.001"},
            format="json",
        )
        self.assertEqual(negative.status_code, 400)

        naive_timestamp = self.client.post(
            production_path,
            {
                **base_payload,
                "food_prepared_kg": "2.000",
                "measured_at": "2026-12-15T10:00:00",
            },
            format="json",
        )
        self.assertEqual(naive_timestamp.status_code, 400)

        future_timestamp = self.client.post(
            production_path,
            {
                **base_payload,
                "food_prepared_kg": "2.000",
                "measured_at": (timezone.now() + timedelta(days=1)).isoformat(),
            },
            format="json",
        )
        self.assertEqual(future_timestamp.status_code, 400)

        production = self.client.post(
            production_path,
            {**base_payload, "food_prepared_kg": "2.000"},
            format="json",
        )
        self.assertEqual(production.status_code, 201)
        production_record = FoodProductionRecord.objects.get(pk=production.json()["id"])
        self.assertEqual(production_record.campus_id, self.campus.pk)
        self.assertEqual(production_record.recorded_by_id, self.kitchen_staff.pk)

        consumption_path = "/api/v1/kitchen/consumption/"
        served_too_much = self.client.post(
            consumption_path,
            {**base_payload, "food_served_kg": "2.001"},
            format="json",
        )
        self.assertEqual(served_too_much.status_code, 400)

        consumption = self.client.post(
            consumption_path,
            {**base_payload, "food_served_kg": "1.500"},
            format="json",
        )
        self.assertEqual(consumption.status_code, 201)

        waste_path = "/api/v1/kitchen/waste/"
        inconsistent_surplus = self.client.post(
            waste_path,
            {
                **base_payload,
                "unserved_surplus_kg": "0.499",
                "plate_waste_kg": "0.100",
            },
            format="json",
        )
        self.assertEqual(inconsistent_surplus.status_code, 400)
        excessive_plate_waste = self.client.post(
            waste_path,
            {
                **base_payload,
                "unserved_surplus_kg": "0.500",
                "plate_waste_kg": "1.501",
            },
            format="json",
        )
        self.assertEqual(excessive_plate_waste.status_code, 400)

        waste = self.client.post(
            waste_path,
            {
                **base_payload,
                "unserved_surplus_kg": "0.500",
                "plate_waste_kg": "0.250",
            },
            format="json",
        )
        self.assertEqual(waste.status_code, 201)
        self.assertEqual(waste.json()["campus_id"], self.campus.pk)

        duplicate_production = self.client.post(
            production_path,
            {**base_payload, "food_prepared_kg": "2.000"},
            format="json",
        )
        self.assertEqual(duplicate_production.status_code, 400)
        self.assertEqual(
            self.client.get(f"{production_path}?meal_session={self.session.pk}").json()[0]["food_prepared_kg"],
            "2.000",
        )

    def test_database_constraints_reject_duplicate_intentions_and_negative_quantities(self) -> None:
        intention = MealIntention.objects.create(
            campus=self.campus,
            meal_session=self.session,
            student=self.student,
            intention=MealIntention.Choice.YES,
        )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                MealIntention.objects.create(
                    campus=self.campus,
                    meal_session=self.session,
                    student=self.student,
                    intention=MealIntention.Choice.NO,
                )

        self.authenticate(self.kitchen_staff)
        response = self.client.post(
            "/api/v1/kitchen/production/",
            {
                "meal_session": self.session.pk,
                "menu_item": self.menu_item.pk,
                "food_prepared_kg": "1.000",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                FoodProductionRecord.objects.filter(pk=response.json()["id"]).update(
                    food_prepared_kg=Decimal("-0.001")
                )
        production = FoodProductionRecord.objects.get(pk=response.json()["id"])
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                FoodProductionRecord.objects.create(
                    campus=self.campus,
                    meal_session=self.session,
                    menu_item=self.menu_item,
                    measured_at=production.measured_at,
                    recorded_by=self.kitchen_staff,
                    food_prepared_kg=Decimal("1.000"),
                )
        self.assertEqual(MealIntention.objects.get(pk=intention.pk).intention, MealIntention.Choice.YES)

    def test_kitchen_staff_can_update_only_their_campus_operational_record(self) -> None:
        self.authenticate(self.kitchen_staff)
        production = self.client.post(
            "/api/v1/kitchen/production/",
            {
                "meal_session": self.session.pk,
                "menu_item": self.menu_item.pk,
                "food_prepared_kg": "2.000",
            },
            format="json",
        )
        self.assertEqual(production.status_code, 201)

        updated = self.client.patch(
            f"/api/v1/kitchen/production/{production.json()['id']}/",
            {"food_prepared_kg": "2.500"},
            format="json",
        )
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["food_prepared_kg"], "2.500")

        self.authenticate(self.other_staff)
        isolated = self.client.patch(
            f"/api/v1/kitchen/production/{production.json()['id']}/",
            {"food_prepared_kg": "9.000"},
            format="json",
        )
        self.assertEqual(isolated.status_code, 404)


class NGORecoveryApiTests(TestCase):
    def setUp(self) -> None:
        self.campus = Campus.objects.create(name="Recovery Campus", code="recovery")
        self.other_campus = Campus.objects.create(name="Other Recovery Campus", code="recovery-other")
        self.kitchen = User.objects.create_user(
            email="recovery.kitchen@example.com",
            password="A-valid-demo-passphrase-42",
            campus=self.campus,
            role=User.Role.KITCHEN_STAFF,
        )
        self.admin = User.objects.create_user(
            email="recovery.admin@example.com",
            password="A-valid-demo-passphrase-42",
            campus=self.campus,
            role=User.Role.CAMPUS_ADMIN,
        )
        self.ngo_user = User.objects.create_user(
            email="ngo@example.com",
            password="A-valid-demo-passphrase-42",
            role=User.Role.NGO_PARTNER,
            is_active=True,
        )
        self.ngo_profile = NGOProfile.objects.create(
            user=self.ngo_user,
            organization_name="Community Recovery NGO",
            contact_name="Ngo Contact",
            contact_email="ngo@example.com",
            contact_phone="+91 9000000000",
            service_cities="Test City",
            service_locations="Central collection area",
            verification_status=NGOProfile.VerificationStatus.VERIFIED,
        )
        self.ngo_profile.campuses.add(self.campus)
        self.other_ngo_user = User.objects.create_user(
            email="other.ngo@example.com",
            password="A-valid-demo-passphrase-42",
            role=User.Role.NGO_PARTNER,
            is_active=True,
        )
        self.other_ngo_profile = NGOProfile.objects.create(
            user=self.other_ngo_user,
            organization_name="Second Recovery NGO",
            contact_name="Second Contact",
            contact_email="other.ngo@example.com",
            contact_phone="+91 9000000001",
            service_cities="Test City",
            service_locations="North collection area",
            verification_status=NGOProfile.VerificationStatus.VERIFIED,
        )
        self.other_ngo_profile.campuses.add(self.campus)
        self.client = APIClient(enforce_csrf_checks=True)
        csrf = self.client.get("/api/auth/csrf/")
        self.csrf_token = csrf.json()["csrfToken"]
        self.client.credentials(HTTP_X_CSRFTOKEN=self.csrf_token)

    def authenticate(self, user: User) -> None:
        self.client.credentials()
        self.client.force_login(user)
        csrf = self.client.get("/api/auth/csrf/")
        self.client.credentials(HTTP_X_CSRFTOKEN=csrf.json()["csrfToken"])

    def create_offer(self) -> SurplusFoodOffer:
        now = timezone.now()
        return SurplusFoodOffer.objects.create(
            campus=self.campus,
            food_item="Cooked rice",
            quantity_kg=Decimal("12.500"),
            prepared_at=now - timedelta(hours=1),
            available_at=now,
            collection_deadline=now + timedelta(hours=3),
            packaging_details="Covered insulated containers",
            holding_information="Human operator recorded current holding status",
            status=SurplusFoodOffer.Status.DRAFT,
            created_by=self.kitchen,
        )

    def test_ngo_registration_is_inactive_until_admin_approval(self) -> None:
        response = self.client.post(
            "/api/auth/ngo/register/",
            {
                "name": "Pending Partner",
                "email": "pending.ngo@example.com",
                "password": "A-valid-demo-passphrase-42",
                "organizationName": "Pending Recovery Foundation",
                "registrationNumber": "REG-100",
                "contactName": "Partner Contact",
                "contactEmail": "partner@example.com",
                "contactPhone": "+91 9000000010",
                "serviceCities": "Test City",
                "serviceLocations": "South district",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 202)
        profile = NGOProfile.objects.get(contact_email="partner@example.com")
        self.assertFalse(profile.user.is_active)
        self.assertEqual(profile.verification_status, NGOProfile.VerificationStatus.PENDING)
        self.authenticate(self.admin)
        approved = self.client.post(
            f"/api/v1/ngos/{profile.pk}/approve/",
            {"campusIds": [self.campus.pk]},
            format="json",
        )
        self.assertEqual(approved.status_code, 200)
        profile.refresh_from_db()
        profile.user.refresh_from_db()
        self.assertTrue(profile.user.is_active)
        self.assertEqual(profile.verification_status, NGOProfile.VerificationStatus.VERIFIED)
        self.assertIn(self.campus, profile.campuses.all())

    def test_student_cannot_create_or_review_surplus_offers(self) -> None:
        student = User.objects.create_user(
            email="recovery.student@example.com",
            password="A-valid-demo-passphrase-42",
            campus=self.campus,
            role=User.Role.STUDENT,
        )
        self.authenticate(student)
        created = self.client.post(
            "/api/v1/surplus-offers/",
            {},
            format="json",
        )
        self.assertEqual(created.status_code, 403)

    def test_full_human_safety_claim_schedule_collection_handover_workflow(self) -> None:
        offer = self.create_offer()
        self.authenticate(self.kitchen)
        submitted = self.client.post(
            f"/api/v1/surplus-offers/{offer.pk}/submit/",
            {},
            format="json",
        )
        self.assertEqual(submitted.status_code, 200)
        self.assertEqual(submitted.json()["status"], "PENDING_APPROVAL")

        approved = self.client.post(
            f"/api/v1/surplus-offers/{offer.pk}/review/",
            {
                "food_identified": True,
                "allergen_information_available": True,
                "package_integrity_checked": True,
                "contamination_risk_reviewed": True,
                "human_reviewer_notes": "Reviewed by authorized campus kitchen staff.",
                "preparation_information": "Prepared and labeled in the campus kitchen.",
                "holding_information": "Reviewed through responsible human operator records.",
                "decision": "APPROVED",
            },
            format="json",
        )
        self.assertEqual(approved.status_code, 200)
        self.assertEqual(approved.json()["status"], "AVAILABLE")
        offer.refresh_from_db()
        self.assertEqual(offer.safety_review.decision, FoodSafetyReview.Decision.APPROVED)

        self.authenticate(self.ngo_user)
        claimed = self.client.post(
            f"/api/v1/surplus-offers/{offer.pk}/claim/",
            {},
            format="json",
        )
        self.assertEqual(claimed.status_code, 200)
        self.assertEqual(claimed.json()["status"], "CLAIMED")
        second_claim = self.client.post(
            f"/api/v1/surplus-offers/{offer.pk}/claim/",
            {},
            format="json",
        )
        self.assertEqual(second_claim.status_code, 409)

        scheduled_at = (timezone.now() + timedelta(hours=1)).isoformat()
        scheduled = self.client.post(
            f"/api/v1/surplus-offers/{offer.pk}/schedule/",
            {
                "collection_scheduled_at": scheduled_at,
                "collection_contact_name": "Ngo Collection Lead",
                "collection_contact_phone": "+91 9000000000",
            },
            format="json",
        )
        self.assertEqual(scheduled.status_code, 200)
        self.assertEqual(scheduled.json()["status"], "COLLECTION_SCHEDULED")
        collected = self.client.post(
            f"/api/v1/surplus-offers/{offer.pk}/collect/",
            {},
            format="json",
        )
        self.assertEqual(collected.status_code, 200)
        self.assertEqual(collected.json()["status"], "COLLECTED")

        self.authenticate(self.kitchen)
        handed = self.client.post(
            f"/api/v1/surplus-offers/{offer.pk}/handover/",
            {},
            format="json",
        )
        self.assertEqual(handed.status_code, 200)
        self.assertEqual(handed.json()["status"], "HANDED_OVER")
        offer.refresh_from_db()
        self.assertIsNotNone(offer.claim.collection_confirmed_at)
        self.assertIsNotNone(offer.claim.handover_confirmed_at)
        self.assertEqual(offer.status_history.count(), 6)

    def test_rejected_safety_review_rejects_offer_and_cannot_be_claimed(self) -> None:
        offer = self.create_offer()
        self.authenticate(self.kitchen)
        self.client.post(f"/api/v1/surplus-offers/{offer.pk}/submit/", {}, format="json")
        rejected = self.client.post(
            f"/api/v1/surplus-offers/{offer.pk}/review/",
            {
                "food_identified": True,
                "allergen_information_available": True,
                "package_integrity_checked": False,
                "contamination_risk_reviewed": True,
                "human_reviewer_notes": "Packaging integrity requires further review.",
                "preparation_information": "Operator provided preparation records.",
                "holding_information": "Operator provided holding records.",
                "decision": "REJECTED",
            },
            format="json",
        )
        self.assertEqual(rejected.status_code, 200)
        self.assertEqual(rejected.json()["status"], "REJECTED")
        self.authenticate(self.ngo_user)
        claimed = self.client.post(f"/api/v1/surplus-offers/{offer.pk}/claim/", {}, format="json")
        self.assertEqual(claimed.status_code, 409)

    def test_approval_requires_all_human_safety_checks_for_approved_decision(self) -> None:
        offer = self.create_offer()
        self.authenticate(self.kitchen)
        self.client.post(f"/api/v1/surplus-offers/{offer.pk}/submit/", {}, format="json")
        response = self.client.post(
            f"/api/v1/surplus-offers/{offer.pk}/review/",
            {
                "food_identified": True,
                "allergen_information_available": False,
                "package_integrity_checked": True,
                "contamination_risk_reviewed": True,
                "human_reviewer_notes": "Incomplete checklist.",
                "preparation_information": "Preparation details.",
                "holding_information": "Holding details.",
                "decision": "APPROVED",
            },
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        offer.refresh_from_db()
        self.assertEqual(offer.status, SurplusFoodOffer.Status.PENDING_APPROVAL)

    def test_ngos_cannot_claim_offers_from_unassigned_campus(self) -> None:
        offer = SurplusFoodOffer.objects.create(
            campus=self.other_campus,
            food_item="Other campus meal",
            quantity_kg=Decimal("5.000"),
            prepared_at=timezone.now() - timedelta(minutes=30),
            available_at=timezone.now(),
            collection_deadline=timezone.now() + timedelta(hours=2),
            status=SurplusFoodOffer.Status.AVAILABLE,
            created_by=self.admin,
        )
        self.authenticate(self.ngo_user)
        response = self.client.post(
            f"/api/v1/surplus-offers/{offer.pk}/claim/",
            {},
            format="json",
        )
        self.assertEqual(response.status_code, 404)

    def test_decline_returns_offer_to_available_and_removes_claim(self) -> None:
        offer = self.create_offer()
        offer.status = SurplusFoodOffer.Status.AVAILABLE
        offer.save(update_fields=["status"])
        self.authenticate(self.ngo_user)
        self.client.post(f"/api/v1/surplus-offers/{offer.pk}/claim/", {}, format="json")
        declined = self.client.post(
            f"/api/v1/surplus-offers/{offer.pk}/decline/",
            {"note": "Unable to arrange collection."},
            format="json",
        )
        self.assertEqual(declined.status_code, 200)
        offer.refresh_from_db()
        self.assertEqual(offer.status, SurplusFoodOffer.Status.AVAILABLE)
        self.assertFalse(hasattr(offer, "claim"))


class NGOConcurrentClaimTests(TransactionTestCase):
    reset_sequences = True

    def tearDown(self) -> None:
        close_old_connections()
        connections.close_all()
        super().tearDown()

    def setUp(self) -> None:
        self.campus = Campus.objects.create(name="Concurrent Campus", code="concurrent")
        self.kitchen = User.objects.create_user(
            email="concurrent.kitchen@example.com",
            password="A-valid-demo-passphrase-42",
            campus=self.campus,
            role=User.Role.KITCHEN_STAFF,
        )
        self.users = []
        for index in range(2):
            user = User.objects.create_user(
                email=f"concurrent.ngo{index}@example.com",
                password="A-valid-demo-passphrase-42",
                role=User.Role.NGO_PARTNER,
                is_active=True,
            )
            profile = NGOProfile.objects.create(
                user=user,
                organization_name=f"Concurrent NGO {index}",
                contact_name=f"Contact {index}",
                contact_email=user.email,
                contact_phone=f"+91 901000000{index}",
                service_cities="Test City",
                service_locations="Test area",
                verification_status=NGOProfile.VerificationStatus.VERIFIED,
            )
            profile.campuses.add(self.campus)
            self.users.append(user)
        now = timezone.now()
        self.offer = SurplusFoodOffer.objects.create(
            campus=self.campus,
            food_item="Concurrent meal",
            quantity_kg=Decimal("8.000"),
            prepared_at=now - timedelta(minutes=20),
            available_at=now,
            collection_deadline=now + timedelta(hours=2),
            status=SurplusFoodOffer.Status.AVAILABLE,
            created_by=self.kitchen,
        )

    def test_only_one_ngo_can_claim_the_same_offer_concurrently(self) -> None:
        barrier = threading.Barrier(2)
        results = []
        lock = threading.Lock()

        def claim(index: int) -> None:
            close_old_connections()
            try:
                barrier.wait(timeout=5)
                with transaction.atomic():
                    offer = SurplusFoodOffer.objects.select_for_update().get(pk=self.offer.pk)
                    actor = User.objects.select_related("ngo_profile").get(pk=self.users[index].pk)
                    try:
                        services.claim_surplus_offer(offer=offer, actor=actor)
                        result = "claimed"
                    except ValidationError:
                        result = "rejected"
            except Exception:
                result = "rejected"
            finally:
                close_old_connections()
                connections.close_all()
            with lock:
                results.append((index, result))

        threads = [threading.Thread(target=claim, args=(index,)) for index in range(2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=10)

        self.offer.refresh_from_db()
        result_values = [result for _, result in results]
        self.assertEqual(result_values.count("claimed"), 1)
        self.assertEqual(result_values.count("rejected"), 1)
        self.assertEqual(self.offer.status, SurplusFoodOffer.Status.CLAIMED)
        winner_index = next(index for index, result in results if result == "claimed")
        self.assertEqual(self.offer.claim.ngo_profile.user_id, self.users[winner_index].pk)
