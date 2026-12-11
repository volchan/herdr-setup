import EventKit
import Foundation

let store = EKEventStore()
let sem = DispatchSemaphore(value: 0)
var granted = false
if #available(macOS 14.0, *) {
    store.requestFullAccessToEvents { ok, _ in granted = ok; sem.signal() }
} else {
    store.requestAccess(to: .event) { ok, _ in granted = ok; sem.signal() }
}
sem.wait()
guard granted else {
    print("{\"error\":\"denied\"}")
    exit(2)
}

let cal = Calendar.current
let start = cal.startOfDay(for: Date())
let end = cal.date(byAdding: .day, value: 1, to: start)!
let events = store.events(matching: store.predicateForEvents(withStart: start, end: end, calendars: nil))
    .sorted { $0.startDate < $1.startDate }
let iso = ISO8601DateFormatter()
let list: [[String: Any]] = events.map { e in
    [
        "title": e.title ?? "",
        "start": iso.string(from: e.startDate),
        "end": iso.string(from: e.endDate),
        "allDay": e.isAllDay,
        "calendar": e.calendar.title,
        "location": e.location ?? "",
        "notes": e.notes ?? "",
        "url": e.url?.absoluteString ?? "",
        "organizer": e.organizer?.name ?? "",
        "attendees": (e.attendees ?? []).map { a in
            ["name": a.name ?? "", "status": a.participantStatus.rawValue, "me": a.isCurrentUser] as [String: Any]
        },
    ]
}
let calendars: [[String: String]] = store.calendars(for: .event).map { ["title": $0.title, "source": $0.source?.title ?? ""] }
let data = try JSONSerialization.data(withJSONObject: ["events": list, "calendars": calendars])
print(String(data: data, encoding: .utf8)!)
