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
    SurplusFoodOffer,
)
from .permissions import (
    HasActiveCampus,
    IsCampusMealUser,
    IsCampusAdmin,
    IsKitchenOperator,
    IsNgoPartner,
    IsStudent,
)
from .serializers import (
    FoodConsumptionRecordSerializer,
    FoodProductionRecordSerializer,
    FoodWasteRecordSerializer,
    MealIntentionAggregateSerializer,
    MealIntentionSerializer,
    MealSessionSerializer,
    MenuItemSerializer,
    SurplusFoodOfferSerializer,
    FoodSafetyReviewSerializer,
    CollectionScheduleSerializer,
    SurplusFoodClaimSerializer,
    SurplusFoodStatusHistorySerializer,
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


class SurplusOfferListCreateView(APIView):
    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAuthenticated(), HasActiveCampus(), IsKitchenOperator()]
        return [IsAuthenticated()]

    def get(self, request):
        if request.user.role == request.user.Role.NGO_PARTNER:
            profile = getattr(request.user, "ngo_profile", None)
            if not profile or profile.verification_status != profile.VerificationStatus.VERIFIED:
                return Response([], status=status.HTTP_200_OK)
            campus_ids = profile.campuses.filter(is_active=True).values_list("pk", flat=True)
            offers = SurplusFoodOffer.objects.filter(
                campus_id__in=campus_ids,
                status__in=[
                    SurplusFoodOffer.Status.AVAILABLE,
                    SurplusFoodOffer.Status.CLAIMED,
                    SurplusFoodOffer.Status.COLLECTION_SCHEDULED,
                    SurplusFoodOffer.Status.COLLECTED,
                    SurplusFoodOffer.Status.HANDED_OVER,
                ],
            ).select_related("campus", "claim", "claim__ngo_profile")
            if request.query_params.get("mine") == "true":
                offers = offers.filter(claim__claimed_by=request.user)
            else:
                offers = offers.filter(
                    Q(status=SurplusFoodOffer.Status.AVAILABLE) |
                    Q(claim__claimed_by=request.user)
                )
            return Response(SurplusFoodOfferSerializer(offers, many=True, context={"request": request}).data)
        if not request.user.campus_id:
            return Response([], status=status.HTTP_200_OK)
        offers = SurplusFoodOffer.objects.filter(campus=request.user.campus).select_related(
            "campus",
            "claim",
        )
        return Response(SurplusFoodOfferSerializer(offers, many=True, context={"request": request}).data)

    def post(self, request):
        serializer = SurplusFoodOfferSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        offer = services.create_surplus_offer(
            campus=request.user.campus,
            actor=request.user,
            validated_data=serializer.validated_data,
        )
        return Response(SurplusFoodOfferSerializer(offer, context={"request": request}).data, status=201)


class SurplusOfferDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get_offer(self, request, pk):
        if request.user.role == request.user.Role.NGO_PARTNER:
            profile = getattr(request.user, "ngo_profile", None)
            if not profile or profile.verification_status != profile.VerificationStatus.VERIFIED:
                return get_object_or_404(SurplusFoodOffer.objects.none(), pk=pk)
            campus_ids = profile.campuses.values_list("pk", flat=True)
            return get_object_or_404(
                SurplusFoodOffer.objects.filter(
                    campus_id__in=campus_ids,
                ).filter(
                    Q(status=SurplusFoodOffer.Status.AVAILABLE) |
                    Q(claim__claimed_by=request.user)
                ),
                pk=pk,
            )
        if not request.user.campus_id:
            return get_object_or_404(SurplusFoodOffer.objects.none(), pk=pk)
        return get_object_or_404(
            SurplusFoodOffer.objects.filter(campus=request.user.campus),
            pk=pk,
        )

    def get(self, request, pk):
        offer = self.get_offer(request, pk)
        data = SurplusFoodOfferSerializer(offer, context={"request": request}).data
        claim = getattr(offer, "claim", None)
        data["claim"] = SurplusFoodClaimSerializer(claim).data if claim else None
        data["safetyReview"] = (
            FoodSafetyReviewSerializer(offer.safety_review).data
            if hasattr(offer, "safety_review")
            else None
        )
        if request.user.role in (
            request.user.Role.KITCHEN_STAFF,
            request.user.Role.CAMPUS_ADMIN,
        ):
            data["statusHistory"] = SurplusFoodStatusHistorySerializer(
                offer.status_history.select_related("actor").all(),
                many=True,
            ).data
        return Response(data)

    def patch(self, request, pk):
        if request.user.role not in (request.user.Role.KITCHEN_STAFF, request.user.Role.CAMPUS_ADMIN):
            return Response({"error": "Only campus or kitchen staff can update offers."}, status=403)
        offer = get_object_or_404(
            SurplusFoodOffer.objects.filter(campus=request.user.campus),
            pk=pk,
        )
        if offer.status != SurplusFoodOffer.Status.DRAFT:
            return Response({"error": "Only draft offers can be updated."}, status=409)
        serializer = SurplusFoodOfferSerializer(
            offer,
            data=request.data,
            partial=True,
            context={"request": request},
        )
        serializer.is_valid(raise_exception=True)
        with transaction.atomic():
            for field, value in serializer.validated_data.items():
                setattr(offer, field, value)
            try:
                offer.full_clean(validate_unique=False)
            except DjangoValidationError as error:
                raise ValidationError(error.message_dict if hasattr(error, "message_dict") else error.messages)
            offer.save(update_fields=list(serializer.validated_data.keys()) + ["updated_at"])
        return Response(SurplusFoodOfferSerializer(offer, context={"request": request}).data)


class SurplusOfferSubmitView(APIView):
    permission_classes = [IsAuthenticated, HasActiveCampus, IsKitchenOperator]

    def post(self, request, pk):
        offer = get_object_or_404(
            SurplusFoodOffer.objects.filter(campus=request.user.campus),
            pk=pk,
        )
        try:
            updated = services.submit_surplus_offer(offer=offer, actor=request.user)
        except ValidationError as error:
            return Response(error.detail, status=400)
        return Response(SurplusFoodOfferSerializer(updated, context={"request": request}).data)


class SurplusOfferReviewView(APIView):
    permission_classes = [IsAuthenticated, HasActiveCampus, IsKitchenOperator]

    def post(self, request, pk):
        offer = get_object_or_404(
            SurplusFoodOffer.objects.filter(campus=request.user.campus),
            pk=pk,
        )
        serializer = FoodSafetyReviewSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            updated = services.review_surplus_offer(
                offer=offer,
                actor=request.user,
                review_data=serializer.validated_data,
            )
        except ValidationError as error:
            return Response(error.detail, status=400)
        return Response(SurplusFoodOfferSerializer(updated, context={"request": request}).data)


class SurplusOfferClaimView(APIView):
    permission_classes = [IsAuthenticated, IsNgoPartner]

    def post(self, request, pk):
        profile = request.user.ngo_profile
        offer = get_object_or_404(
            SurplusFoodOffer.objects.filter(
                campus_id__in=profile.campuses.values_list("pk", flat=True),
            ),
            pk=pk,
        )
        try:
            updated = services.claim_surplus_offer(offer=offer, actor=request.user)
        except ValidationError as error:
            return Response(error.detail, status=409)
        return Response(SurplusFoodOfferSerializer(updated, context={"request": request}).data)


class SurplusOfferDeclineView(APIView):
    permission_classes = [IsAuthenticated, IsNgoPartner]

    def post(self, request, pk):
        offer = get_object_or_404(
            SurplusFoodOffer.objects.filter(claim__claimed_by=request.user),
            pk=pk,
        )
        try:
            updated = services.decline_surplus_offer(
                offer=offer,
                actor=request.user,
                note=str((request.data or {}).get("note", "")).strip(),
            )
        except ValidationError as error:
            return Response(error.detail, status=409)
        return Response(SurplusFoodOfferSerializer(updated, context={"request": request}).data)


class SurplusOfferScheduleView(APIView):
    permission_classes = [IsAuthenticated, IsNgoPartner]

    def post(self, request, pk):
        offer = get_object_or_404(
            SurplusFoodOffer.objects.filter(claim__claimed_by=request.user),
            pk=pk,
        )
        serializer = CollectionScheduleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            updated = services.schedule_surplus_collection(
                offer=offer,
                actor=request.user,
                scheduled_at=serializer.validated_data["collection_scheduled_at"],
                contact_name=serializer.validated_data["collection_contact_name"],
                contact_phone=serializer.validated_data["collection_contact_phone"],
            )
        except ValidationError as error:
            return Response(error.detail, status=400)
        return Response(SurplusFoodOfferSerializer(updated, context={"request": request}).data)


class SurplusOfferCollectView(APIView):
    permission_classes = [IsAuthenticated, IsNgoPartner]

    def post(self, request, pk):
        offer = get_object_or_404(
            SurplusFoodOffer.objects.filter(claim__claimed_by=request.user),
            pk=pk,
        )
        try:
            updated = services.confirm_surplus_collection(offer=offer, actor=request.user)
        except ValidationError as error:
            return Response(error.detail, status=409)
        return Response(SurplusFoodOfferSerializer(updated, context={"request": request}).data)


class SurplusOfferHandoverView(APIView):
    permission_classes = [IsAuthenticated, HasActiveCampus, IsKitchenOperator]

    def post(self, request, pk):
        offer = get_object_or_404(
            SurplusFoodOffer.objects.filter(campus=request.user.campus),
            pk=pk,
        )
        try:
            updated = services.handover_surplus_offer(offer=offer, actor=request.user)
        except ValidationError as error:
            return Response(error.detail, status=409)
        return Response(SurplusFoodOfferSerializer(updated, context={"request": request}).data)


class SurplusOfferCancelView(APIView):
    permission_classes = [IsAuthenticated, HasActiveCampus, IsKitchenOperator]

    def post(self, request, pk):
        offer = get_object_or_404(
            SurplusFoodOffer.objects.filter(campus=request.user.campus),
            pk=pk,
        )
        try:
            updated = services.cancel_surplus_offer(
                offer=offer,
                actor=request.user,
                note=str((request.data or {}).get("note", "")).strip(),
            )
        except ValidationError as error:
            return Response(error.detail, status=409)
        return Response(SurplusFoodOfferSerializer(updated, context={"request": request}).data)
