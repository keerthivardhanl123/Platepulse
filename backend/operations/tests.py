from datetime import timedelta
from decimal import Decimal

from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from accounts.models import Campus, User

from .models import (
    FoodProductionRecord,
    MealIntention,
    MealSession,
    MenuItem,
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
