from django.urls import path

from . import views


urlpatterns = [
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
