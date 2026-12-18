from django.urls import path

from . import views


urlpatterns = [
    path("csrf/", views.csrf_token, name="auth-csrf"),
    path("register/", views.register, name="auth-register"),
    path("ngo/register/", views.ngo_register, name="auth-ngo-register"),
    path("login/", views.login_view, name="auth-login"),
    path("logout/", views.logout_view, name="auth-logout"),
    path("me/", views.current_user, name="auth-me"),
    path("password-change/", views.password_change, name="auth-password-change"),
    path("password-reset/", views.password_reset_request, name="auth-password-reset"),
    path("password-reset/confirm/", views.password_reset_confirm, name="auth-password-reset-confirm"),
]
