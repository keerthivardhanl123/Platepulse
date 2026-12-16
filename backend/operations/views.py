from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    FoodConsumptionRecord,
    FoodProductionRecord,
    FoodWasteRecord,
    MealIntention,
    MealSession,
    MenuItem,
)
from .permissions import HasActiveCampus, IsCampusMealUser, IsKitchenOperator, IsStudent
from .serializers import (
    FoodConsumptionRecordSerializer,
    FoodProductionRecordSerializer,
    FoodWasteRecordSerializer,
    MealIntentionAggregateSerializer,
    MealIntentionSerializer,
    MealSessionSerializer,
    MenuItemSerializer,
)
from . import services


def _session_filter(queryset, request):
    session_id = request.query_params.get("meal_session")
    if session_id is None:
        return queryset
    try:
        parsed_id = int(session_id)
    except (TypeError, ValueError) as error:
        raise ValidationError({"meal_session": "Use a valid meal session ID."}) from error
    if parsed_id < 1:
        raise ValidationError({"meal_session": "Use a valid meal session ID."})
    session = get_object_or_404(
        MealSession.objects.filter(campus=request.user.campus),
        pk=parsed_id,
    )
    return queryset.filter(meal_session=session)


class MealSessionListCreateView(APIView):
    def get_permissions(self):
        permissions = [IsAuthenticated(), HasActiveCampus()]
        if self.request.method == "POST":
            permissions.append(IsKitchenOperator())
        else:
            permissions.append(IsCampusMealUser())
        return permissions

    def get(self, request):
        sessions = MealSession.objects.filter(campus=request.user.campus)
        sessions = _session_filter(sessions, request)
        return Response(MealSessionSerializer(sessions, many=True).data)

    def post(self, request):
        serializer = MealSessionSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        session = services.create_meal_session(
            campus=request.user.campus,
            actor=request.user,
            validated_data=serializer.validated_data,
        )
        return Response(MealSessionSerializer(session).data, status=status.HTTP_201_CREATED)


class MealIntentionListCreateView(APIView):
    def get_permissions(self):
        permissions = [IsAuthenticated(), HasActiveCampus()]
        if self.request.method == "POST":
            permissions.append(IsStudent())
        else:
            permissions.append(IsCampusMealUser())
        return permissions

    def get(self, request):
        if request.user.role == request.user.Role.STUDENT:
            intentions = MealIntention.objects.filter(
                campus=request.user.campus,
                student=request.user,
            ).select_related("meal_session")
            intentions = _session_filter(intentions, request)
            data = MealIntentionSerializer(intentions, many=True).data
        else:
            sessions = MealSession.objects.filter(campus=request.user.campus).annotate(
                yes_count=Count("intentions", filter=Q(intentions__intention=MealIntention.Choice.YES)),
                no_count=Count("intentions", filter=Q(intentions__intention=MealIntention.Choice.NO)),
                unsure_count=Count("intentions", filter=Q(intentions__intention=MealIntention.Choice.UNSURE)),
            )
            sessions = _session_filter(sessions, request)
            data = MealIntentionAggregateSerializer(sessions, many=True).data
        return Response(data)

    def post(self, request):
        serializer = MealIntentionSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        intention = services.create_meal_intention(
            student=request.user,
            session=serializer.validated_data["meal_session"],
            intention=serializer.validated_data["intention"],
        )
        return Response(
            MealIntentionSerializer(intention, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class MealIntentionDetailView(APIView):
    permission_classes = [IsAuthenticated, HasActiveCampus, IsStudent]

    def patch(self, request, pk: int):
        intention = get_object_or_404(
            MealIntention.objects.select_related("meal_session").filter(
                campus=request.user.campus,
                student=request.user,
            ),
            pk=pk,
        )
        serializer = MealIntentionSerializer(
            intention,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        updated = services.update_meal_intention(
            student=request.user,
            intention_record=intention,
            intention=serializer.validated_data["intention"],
        )
        return Response(MealIntentionSerializer(updated, context={"request": request}).data)


class MenuItemListCreateView(APIView):
    permission_classes = [IsAuthenticated, HasActiveCampus, IsKitchenOperator]

    def get(self, request):
        menu_items = MenuItem.objects.filter(campus=request.user.campus)
        return Response(MenuItemSerializer(menu_items, many=True).data)

    def post(self, request):
        serializer = MenuItemSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        item = services.create_menu_item(
            campus=request.user.campus,
            actor=request.user,
            validated_data=serializer.validated_data,
        )
        return Response(MenuItemSerializer(item).data, status=status.HTTP_201_CREATED)


class MenuItemDetailView(APIView):
    permission_classes = [IsAuthenticated, HasActiveCampus, IsKitchenOperator]

    def patch(self, request, pk: int):
        item = get_object_or_404(MenuItem.objects.filter(campus=request.user.campus), pk=pk)
        serializer = MenuItemSerializer(item, data=request.data, partial=True, context={"request": request})
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                for field, value in serializer.validated_data.items():
                    setattr(item, field, value)
                item.full_clean(validate_unique=False)
                item.save(update_fields=list(serializer.validated_data.keys()))
        except DjangoValidationError as error:
            raise ValidationError(error.message_dict if hasattr(error, "message_dict") else error.messages)
        return Response(MenuItemSerializer(item).data)


class KitchenRecordListCreateView(APIView):
    permission_classes = [IsAuthenticated, HasActiveCampus, IsKitchenOperator]
    model = None
    serializer_class = None
    create_service = None

    def get(self, request):
        records = self.model.objects.filter(campus=request.user.campus).select_related(
            "meal_session",
            "menu_item",
        )
        records = _session_filter(records, request)
        return Response(self.serializer_class(records, many=True).data)

    def post(self, request):
        serializer = self.serializer_class(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        record = self.create_service(
            campus=request.user.campus,
            actor=request.user,
            validated_data=serializer.validated_data,
        )
        return Response(self.serializer_class(record).data, status=status.HTTP_201_CREATED)


class FoodProductionListCreateView(KitchenRecordListCreateView):
    model = FoodProductionRecord
    serializer_class = FoodProductionRecordSerializer
    create_service = staticmethod(services.create_production_record)


class FoodConsumptionListCreateView(KitchenRecordListCreateView):
    model = FoodConsumptionRecord
    serializer_class = FoodConsumptionRecordSerializer
    create_service = staticmethod(services.create_consumption_record)


class FoodWasteListCreateView(KitchenRecordListCreateView):
    model = FoodWasteRecord
    serializer_class = FoodWasteRecordSerializer
    create_service = staticmethod(services.create_waste_record)


class KitchenRecordDetailView(APIView):
    permission_classes = [IsAuthenticated, HasActiveCampus, IsKitchenOperator]
    model = None
    serializer_class = None

    def patch(self, request, pk: int):
        record = get_object_or_404(
            self.model.objects.filter(campus=request.user.campus),
            pk=pk,
        )
        serializer = self.serializer_class(
            record,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        updated = services.update_kitchen_record(
            record=record,
            actor=request.user,
            validated_data=serializer.validated_data,
        )
        return Response(self.serializer_class(updated).data)


class FoodProductionDetailView(KitchenRecordDetailView):
    model = FoodProductionRecord
    serializer_class = FoodProductionRecordSerializer


class FoodConsumptionDetailView(KitchenRecordDetailView):
    model = FoodConsumptionRecord
    serializer_class = FoodConsumptionRecordSerializer


class FoodWasteDetailView(KitchenRecordDetailView):
    model = FoodWasteRecord
    serializer_class = FoodWasteRecordSerializer
