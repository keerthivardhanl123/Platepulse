from rest_framework.permissions import BasePermission

from accounts.models import User


class HasActiveCampus(BasePermission):
    message = "This account must be assigned to an active campus."

    def has_permission(self, request, view) -> bool:
        user = request.user
        return bool(
            user.is_authenticated
            and user.campus_id
            and user.campus.is_active
        )


class IsCampusMealUser(BasePermission):
    message = "This account cannot access meal planning."

    def has_permission(self, request, view) -> bool:
        return request.user.role in (
            User.Role.STUDENT,
            User.Role.KITCHEN_STAFF,
            User.Role.CAMPUS_ADMIN,
        )


class IsKitchenOperator(BasePermission):
    message = "Kitchen staff or a campus admin account is required."

    def has_permission(self, request, view) -> bool:
        return request.user.role in (User.Role.KITCHEN_STAFF, User.Role.CAMPUS_ADMIN)


class IsStudent(BasePermission):
    message = "Only students can manage meal intentions."

    def has_permission(self, request, view) -> bool:
        return request.user.role == User.Role.STUDENT
