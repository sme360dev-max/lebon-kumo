from django.db import transaction
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from accounts.auth import account_from_request
from config.api import bad_request, error, new_reference, payload
from config.email import notify_booking, notify_enquiry

from .models import Enquiry, TableBooking
from .serializers import booking_json, enquiry_json
from .validation import validate_enquiry, validate_table


@csrf_exempt
@require_POST
def booking_create(request):
    data = payload(request)
    if data is None:
        return bad_request()
    clean, errors = validate_table(data)
    if errors:
        return error("Please check the highlighted details.", errors=errors)
    booking = TableBooking.objects.create(
        reference=new_reference("LB", TableBooking), account=account_from_request(request), **clean
    )
    transaction.on_commit(lambda: notify_booking(booking))
    return JsonResponse({"booking": booking_json(booking)}, status=201)


@csrf_exempt
@require_POST
def enquiry_create(request):
    data = payload(request)
    if data is None:
        return bad_request()
    clean, errors = validate_enquiry(data)
    if errors:
        return error("Please check the highlighted details.", errors=errors)
    enquiry = Enquiry.objects.create(
        reference=new_reference("LQ", Enquiry), account=account_from_request(request), **clean
    )
    transaction.on_commit(lambda: notify_enquiry(enquiry))
    return JsonResponse({"enquiry": enquiry_json(enquiry)}, status=201)
