# Announcements

An organizer's one-way text to everyone in their event, or one person ([decision 0026](../decisions/0026-proactive-topics-and-contact-rules.md)).

- **Sending.** The event page shows an Announcement card once the event is active. `POST /api/events/:eventId/announcements` takes `{ body, participantId }` (null for everyone); organizers reach only their own events, as with the rest of setup. `queueAnnouncement` refuses before Start (Santa hasn't introduced itself yet) and after archiving, trims the body and caps it at 600 characters, and accepts only a participant of that event.
- **Delivery.** One `announcement` topic per person, due at once, with the body in its payload and a dedupe key `announcement:<uuid>:participant:<id>`. The scheduler texts it on its next tick as `From your organizer: <body>`, word for word, and logs it in their thread as Santa's text. Quiet hours hold it like any topic; the call gap and call caps don't apply. A failed send retries every 30 minutes, with the error shown on the dashboard, like other texts.
- **Replies** reach the SMS agent, whose prompt says it can't pass anything back to the organizer and to suggest contacting them directly.
- **After editing details.** Saving changes on an active event pre-fills the Announcement card with what changed (`announcementDraft` in `apps/admin/src/announcement-draft.ts`): name, date, gift deadline, location, budget and theme, never the notes for Santa. Nothing is sent until the organizer presses Send.
