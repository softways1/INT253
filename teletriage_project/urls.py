from django.contrib import admin
from django.urls import path, include

urlpatterns = [
    path('admin/', admin.site.urls),
    path('', include('accounts.urls')),
    path('', include('triage.urls')),
]

handler404 = 'triage.views.custom_404_view'
handler500 = 'triage.views.custom_500_view'
