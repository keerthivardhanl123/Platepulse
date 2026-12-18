from django.urls import path
from accounts import views as account_views

from . import views


urlpatterns = [
    path("ngos/", account_views.ngo_profile_list, name="ngo-profiles"),
    path("ngos/<int:pk>/approve/", account_views.ngo_profile_approve, name="ngo-profile-approve"),
    path("ngos/<int:pk>/reject/", account_views.ngo_profile_reject, name="ngo-profile-reject"),
    path("surplus-offers/", views.SurplusOfferListCreateView.as_view(), name="surplus-offers"),
    path("surplus-offers/<int:pk>/", views.SurplusOfferDetailView.as_view(), name="surplus-offer-detail"),
    path("surplus-offers/<int:pk>/submit/", views.SurplusOfferSubmitView.as_view(), name="surplus-offer-submit"),
    path("surplus-offers/<int:pk>/review/", views.SurplusOfferReviewView.as_view(), name="surplus-offer-review"),
    path("surplus-offers/<int:pk>/claim/", views.SurplusOfferClaimView.as_view(), name="surplus-offer-claim"),
    path("surplus-offers/<int:pk>/decline/", views.SurplusOfferDeclineView.as_view(), name="surplus-offer-decline"),
    path("surplus-offers/<int:pk>/schedule/", views.SurplusOfferScheduleView.as_view(), name="surplus-offer-schedule"),
    path("surplus-offers/<int:pk>/collect/", views.SurplusOfferCollectView.as_view(), name="surplus-offer-collect"),
    path("surplus-offers/<int:pk>/handover/", views.SurplusOfferHandoverView.as_view(), name="surplus-offer-handover"),
    path("surplus-offers/<int:pk>/cancel/", views.SurplusOfferCancelView.as_view(), name="surplus-offer-cancel"),
    path("meals/", views.MealSessionListCreateView.as_view(), name="meal-sessions"),
    path("meal-intentions/", views.MealIntentionListCreateView.as_view(), name="meal-intentions"),
    path("meal-intentions/<int:pk>/", views.MealIntentionDetailView.as_view(), name="meal-intention-detail"),
    path("kitchen/menu-items/", views.MenuItemListCreateView.as_view(), name="menu-items"),
    path("kitchen/menu-items/<int:pk>/", views.MenuItemDetailView.as_view(), name="menu-item-detail"),
    path("kitchen/production/", views.FoodProductionListCreateView.as_view(), name="food-production"),
    path("kitchen/consumption/", views.FoodConsumptionListCreateView.as_view(), name="food-consumption"),
    path("kitchen/waste/", views.FoodWasteListCreateView.as_view(), name="food-waste"),
    path("kitchen/production/<int:pk>/", views.FoodProductionDetailView.as_view(), name="food-production-detail"),
    path("kitchen/consumption/<int:pk>/", views.FoodConsumptionDetailView.as_view(), name="food-consumption-detail"),
    path("kitchen/waste/<int:pk>/", views.FoodWasteDetailView.as_view(), name="food-waste-detail"),
]
