"""Bookings as JSON, in the website's SavedBooking / SavedEnquiry shapes (src/lib/store.ts)."""


def booking_json(b):
    return {
        "reference": b.reference, "createdAt": b.created_at.isoformat(), "status": b.status,
        "statusLabel": b.get_status_display(), "name": b.name, "phone": b.phone, "email": b.email,
        "date": b.date.isoformat(), "time": b.time.strftime("%H:%M"), "guests": b.guests, "notes": b.notes,
    }


def enquiry_json(e):
    return {
        "reference": e.reference, "createdAt": e.created_at.isoformat(), "status": e.status,
        "statusLabel": e.get_status_display(), "kind": e.kind, "summary": e.summary, "people": e.people,
        "date": e.date.isoformat(), "time": e.time.strftime("%H:%M"), "phone": e.phone, "email": e.email,
        "notes": e.notes, "details": e.details,
    }
