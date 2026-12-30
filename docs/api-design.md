# Make My Marriage — API Design (v1)

Oct 21, 2026 · @Leela Manikanta Cheekatla

## Overview and conventions

This document specifies every API endpoint in version 1 of Make My Marriage: what each one takes, what it returns, who can call it, and how it fails. It builds on the System Design and Database Design documents.

All endpoints are Next.js route handlers under `/api`. They take and return JSON unless stated otherwise.

### Access levels

| Level | Who | How it's checked |
| --- | --- | --- |
| **Public** | Anyone | Nothing |
| **User** | Logged in, with or without a wedding | Valid session cookie |
| **Member** | Admin or Manager with an active membership | Session cookie plus active membership |
| **Admin** | Admin with an active membership | Session cookie plus active membership with role `admin` |
| **Token** | A guest or uploader with a valid link | Invitation or QR token in the URL path |

For Member and Admin routes, the wedding always comes from the session, never from the URL or the body.

### Authentication

- Login sets a cookie named `mmm_session` holding the JWT, set as `httpOnly`, `secure`, `sameSite=lax`, `path=/`, and lasting 7 days.
- The browser sends it automatically. API calls from the app's own pages need no extra header.
- Every `POST`, `PATCH` and `DELETE` checks that the `Origin` header matches the app's own address. Requests from other sites get 403 `FORBIDDEN_ORIGIN`.

### Data formats

| Data | Format | Example |
| --- | --- | --- |
| IDs | 24-character hex string | `"6718f2a9c1e4b5a3d2f10a77"` |
| Money | Whole number of paise, in a field ending `Paise` | `"amountPaise": 8000000` is ₹80,000 |
| Calendar dates | `YYYY-MM-DD` string | `"2027-02-14"` |
| Times of day | `HH:mm`, 24-hour | `"18:30"` |
| Moments in time | ISO 8601 in UTC | `"2026-10-21T13:05:00.000Z"` |
| Empty optional field | Left out of the response, or sent as `null` to clear it in a `PATCH` | `"eventId": null` |

### Response shapes

- A single record is returned as an object: `{ "event": { … } }`.
- A list is returned as `{ "items": [ … ] }`.
- A paginated list adds a cursor: `{ "items": [ … ], "nextCursor": "…" }`. Pass it back as `?cursor=…` for the next page. `nextCursor` is missing on the last page.
- Paginated lists take `?limit=`, from 1 to 100, default 50. Guests, expenses, gifts, photos and shared vendors are paginated. Events, vendors, tasks, members and QR codes are small and return everything. Photos paginate with an opaque `cursor`.
- A successful `DELETE` returns `204` with no body.

### Status codes

| Code | Meaning |
| --- | --- |
| 200 | Success |
| 201 | Created. The body holds the new record |
| 204 | Deleted, no body |
| 400 | Bad input. `fields` says which fields and why |
| 401 | Not logged in, or the session has expired |
| 403 | Logged in but not allowed, such as a Manager calling an Admin route |
| 404 | Not found, or belongs to another wedding. The two look the same on purpose |
| 409 | Conflict, such as a duplicate email or slug |
| 413 | Too large, such as an upload over the size limit |
| 429 | Rate limit reached. The `Retry-After` header gives seconds to wait |
| 500 | Server error. The body never includes details of the failure |
| 503 | A service the request needs, such as email or file storage, is unavailable |

### Error shape

Every error uses one shape:

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "Some fields need fixing.",
    "fields": { "email": "Enter a valid email address." }
  }
}
```

- `code` is a fixed string the UI can act on. The full list is in Error codes, at the end.
- `message` is written for people and safe to show in the UI.
- `fields` appears only on 400 errors, keyed by field name.

### Validation

Each endpoint's body and query are checked with a Zod schema that matches the field rules in the Database Design. Unknown fields are dropped. Text is trimmed and emails are lowercased before saving.

### Notation in this document

Each endpoint is listed with its method, path and access level. Request and response examples show the main fields. Fields marked `?` are optional.

## Auth

| Method | Path | Access | Does |
| --- | --- | --- | --- |
| POST | `/api/auth/signup` | Public | Create an account and log in |
| POST | `/api/auth/login` | Public | Log in |
| POST | `/api/auth/logout` | User | Log out |
| GET | `/api/auth/me` | User | Current user, wedding and role |
| POST | `/api/auth/forgot-password` | Public | Email a reset link |
| POST | `/api/auth/reset-password` | Public | Set a new password with a reset token |
| POST | `/api/auth/change-password` | User | Change password while logged in |

### POST /api/auth/signup

```json
// Request
{ "name": "Leela", "email": "leela@example.com", "password": "at-least-8-chars" }

// 201 Response, and sets the mmm_session cookie
{ "user": { "id": "…", "name": "Leela", "email": "leela@example.com" }, "wedding": null }
```

- 409 `EMAIL_TAKEN` if the email already has an account.
- Rate limit: 5 signups per IP per hour.
- After signup, the app sends the user to create a workspace, `POST /api/weddings`.

### POST /api/auth/login

```json
// Request
{ "email": "leela@example.com", "password": "…" }

// 200 Response, and sets the mmm_session cookie
{
  "user": { "id": "…", "name": "Leela", "email": "leela@example.com" },
  "wedding": { "id": "…", "brideName": "Priya", "groomName": "Ravi", "role": "admin" }
}
```

- 401 `INVALID_CREDENTIALS` for a wrong email or a wrong password. The message is the same for both.
- `wedding` is `null` if the user has no active membership.
- Rate limit: 5 failed attempts per email, and per IP, in 15 minutes.

### POST /api/auth/logout

Clears the cookie. Returns `204`.

### GET /api/auth/me

Returns the same shape as login. Pages call it on load to know who is logged in and which wedding they belong to. 401 `NOT_AUTHENTICATED` without a valid session.

### POST /api/auth/forgot-password

```json
// Request
{ "email": "leela@example.com" }

// 200 Response, always the same
{ "ok": true }
```

If the account exists, a reset link valid for 1 hour is emailed. The response is identical either way, so it can't be used to find out who has an account. Rate limit: 3 requests per email per hour.

### POST /api/auth/reset-password

```json
// Request
{ "token": "…", "password": "new-password" }

// 200 Response, and sets the mmm_session cookie
{ "user": { … }, "wedding": { … } }
```

400 `TOKEN_INVALID` if the token is unknown, expired or already used. Every session issued before the reset stops working, and the response logs the caller in with a new one.

### POST /api/auth/change-password

```json
// Request
{ "currentPassword": "…", "newPassword": "…" }
```

Returns `204` and sets a new session cookie. Every other session stops working. 401 `INVALID_CREDENTIALS` if the current password is wrong; after 5 wrong tries in 15 minutes, 429 `RATE_LIMITED`.

## Wedding and members

| Method | Path | Access | Does |
| --- | --- | --- | --- |
| POST | `/api/weddings` | User, with no wedding | Create a workspace and become its first Admin |
| GET | `/api/wedding` | Member | Wedding details and website settings |
| PATCH | `/api/wedding` | Member | Update the wedding details (names, date, RSVP cut-off). Website settings have their own routes, see "Wedding website" |
| GET | `/api/wedding/slug-available?slug=` | Member | Check a website address before saving |
| DELETE | `/api/wedding` | Admin | Delete the workspace and all its data |
| GET | `/api/members` | Member | Members and pending invites |
| POST | `/api/members/invites` | Admin | Invite someone by email |
| POST | `/api/members/invites/:id/resend` | Admin | Resend an invite with a fresh link |
| DELETE | `/api/members/invites/:id` | Admin | Cancel a pending invite |
| GET | `/api/members/accept?token=` | Public | Check an invite link before accepting |
| POST | `/api/members/accept` | Public | Accept an invite |
| PATCH | `/api/members/:id` | Admin | Change a member's role |
| DELETE | `/api/members/:id` | Admin | Remove a member |
| POST | `/api/members/leave` | Member | Leave the workspace |

### POST /api/weddings

```json
// Request
{ "brideName": "Priya", "groomName": "Ravi", "weddingDate": "2027-02-14" }

// 201 Response
{ "wedding": { "id": "…", "brideName": "Priya", "groomName": "Ravi", "weddingDate": "2027-02-14",
  "slug": "priya-weds-ravi", "theme": "kalyanam", "websitePublished": false, "galleryEnabled": false } }
```

- The slug is made from the names. If taken, a number is added, such as `priya-weds-ravi-2`.
- Also creates the creator's Admin membership and the whole-wedding QR code.
- 409 `ALREADY_IN_WORKSPACE` if the user already has an active membership.

### PATCH /api/wedding

Any of these fields can be sent:

```json
{
  "brideName"?: "Priya", "groomName"?: "Ravi", "weddingDate"?: "2027-02-14",
  "rsvpCutoffDate"?: "2027-02-01"
}
```

- Returns `{ "wedding": { … } }`, with `coverFileId` (the cover photo's file id, or `null`) in place of a stored key.
- The address, theme, publishing, gallery toggle and cover photo are **not** changed here: they have their own routes under "Wedding website", so each can have its own role check. A body with only those fields is a 400 `VALIDATION_FAILED` ("Send at least one field to change").
- 400 `VALIDATION_FAILED` if `weddingDate` is more than 2 years back or 10 years ahead, if a name has control characters, or if `rsvpCutoffDate` is after `weddingDate` (checked against the saved value when only one is sent).

### GET /api/wedding/slug-available

Returns `{ "available": true }` or `{ "available": false, "suggestion": "priya-weds-ravi-2" }`. It only says whether an address is free: it never returns anything about the wedding that uses it. The caller's own address is free. 400 `SLUG_RESERVED` for reserved words. Rate limited: 60 checks per user per 10 minutes, then 429 `RATE_LIMITED`.

### DELETE /api/wedding

```json
// Request, to confirm
{ "confirmSlug": "priya-weds-ravi" }
```

The Admin must type the website address to confirm (400 `VALIDATION_FAILED` with `fields.confirmSlug` if it doesn't match; 403 for a Manager). Deletes everything, as set out in the Database Design under Data lifecycle. Returns `204`.

### GET /api/members

```json
{
  "items": [
    { "id": "…", "userId": "…", "name": "Leela", "email": "leela@example.com",
      "role": "admin", "isCreator": true, "joinedAt": "…" }
  ],
  "pendingInvites": [
    { "id": "…", "name": "Anil", "email": "anil@example.com", "role": "manager", "expiresAt": "…" }
  ]
}
```

`pendingInvites` is included for Admins only. Removed members aren't listed.

### POST /api/members/invites

```json
// Request
{ "name": "Anil", "email": "anil@example.com", "role": "manager" }

// 201 Response
{ "invite": { "id": "…", "name": "Anil", "email": "anil@example.com", "role": "manager", "expiresAt": "…" } }
```

- Emails an invite link valid for 7 days.
- 409 `ALREADY_MEMBER` if they're already in this wedding.
- 409 `IN_OTHER_WORKSPACE` if they have an active membership, or a pending invite, in another wedding.
- Counts toward the daily email cap. 429 `EMAIL_CAP_REACHED` when it's hit.
- If the email cannot be sent, nothing is saved: 400 `VALIDATION_FAILED` with `fields.email` when the provider refuses the address, or 503 `EMAIL_UNAVAILABLE` (with `Retry-After`) when it is not possible right now. The same two answers apply to every route that sends an email (resend, `POST /api/invitations/test`).

### GET /api/members/accept?token=…

```json
{ "weddingName": "Priya & Ravi", "weddingDate": "2027-02-14", "invitedBy": "Leela",
  "invitedName": "Anil", "email": "anil@example.com", "role": "manager", "hasAccount": false }
```

The accept page uses `hasAccount` to show either **Set up your account** or **Log in and join**, and the rest to describe the invitation. (The page itself, when rendered on the server, also describes an _expired_ link, so it can say whose wedding it was for. This endpoint still answers 400 for those.) 400 `TOKEN_INVALID` for an unknown, expired or used link.

### POST /api/members/accept

```json
// Request
{ "token": "…", "password": "…", "name"?: "Anil Kumar" }

// 200 Response, and sets the mmm_session cookie
{ "user": { … }, "wedding": { … } }
```

- New account: creates it with this password.
- Existing account: checks the password, which logs them in.
- 409 `IN_OTHER_WORKSPACE` if they joined another wedding since the invite was sent.

### PATCH /api/members/:id

```json
{ "role": "admin" }
```

Returns `{ "member": { … } }`. 409 `LAST_ADMIN` if this would leave the wedding with no Admin.

### DELETE /api/members/:id

Sets the membership to `removed`. Returns `204`.

- 409 `LAST_ADMIN` if they're the only Admin.
- 403 `CREATOR_PROTECTED` for the workspace creator.

### POST /api/members/leave

Returns `204` and clears the session's wedding. The account stays. 409 `LAST_ADMIN` if the caller is the only Admin.

## Events

All event endpoints need **Member** access.

| Method | Path | Does |
| --- | --- | --- |
| GET | `/api/events` | All events, sorted by date then time. Each has `guestCount` and an `rsvp` summary (`attending`, `declined`, `notReplied`, `headcount`) |
| POST | `/api/events` | Create an event |
| GET | `/api/events/:id` | One event, with its RSVP counts |
| PATCH | `/api/events/:id` | Update an event |
| GET | `/api/events/:id/delete-impact` | What deleting would touch, for the confirmation |
| DELETE | `/api/events/:id` | Delete an event and clean up related data |
| GET | `/api/events/types` | Default and custom event types for the dropdown |
| POST | `/api/events/types` | Add a custom event type |

### The event object

```json
{
  "id": "…",
  "name": "Sangeet Night",
  "type": "Sangeet",
  "date": "2027-02-12",
  "time": "18:30",
  "venueName": "Novotel Varun Beach",
  "address": "Beach Road, Visakhapatnam",
  "mapLink": "https://maps.google.com/…",
  "dressCode": "Indo-western",
  "notes": "Dinner served after 8 pm",
  "youtubeLink": "https://youtube.com/live/…",
  "guestCount": 180
}
```

`guestCount` is how many guests are invited, worked out on read. It isn't sent when creating or updating.

### POST /api/events

Takes the event object without `id` and `guestCount`. `name`, `type`, `date`, `time` and `venueName` are required. Returns `201` with `{ "event": { … } }`.

400 `UNKNOWN_EVENT_TYPE` if `type` isn't a default type or one of the wedding's custom types.

### GET /api/events/:id

Returns the event, plus its RSVP counts:

```json
{
  "event": { … },
  "rsvp": { "invited": 180, "attending": 120, "declined": 15, "notReplied": 45, "headcount": 310 }
}
```

### PATCH /api/events/:id

Takes any event fields. Send `null` to clear an optional field, such as `"youtubeLink": null`. `youtubeLink` follows the YouTube link rules under "Wedding website" and is stored in its normal form. Returns `{ "event": { … } }`.

### GET /api/events/:id/delete-impact

```json
{ "guests": 180, "rsvps": 135, "expenses": 4, "gifts": 2, "tasks": 3, "vendors": 2, "qrCodes": 1, "photos": 240 }
```

The UI shows these numbers in the confirmation before deleting. Deleting the event deletes its QR code and its photos (and their files).

### DELETE /api/events/:id

Deletes the event and makes the clean-up changes set out in the Database Design, in one transaction. Returns `204`.

### GET /api/events/types

```json
{
  "default": ["Engagement", "Haldi", "Mehendi", "Sangeet", "Pellikuthuru / Pellikoduku",
              "Wedding (Muhurtham)", "Reception", "Vratham / Pooja"],
  "custom": ["Nalugu"]
}
```

### POST /api/events/types

```json
// Request
{ "name": "Nalugu" }
```

Returns `201` with the updated `custom` list.

- 409 `TYPE_EXISTS` if it matches a default or custom type, ignoring case.
- 400 `TOO_MANY_TYPES` beyond 30 custom types.

## Guests

All guest endpoints need **Member** access.

| Method | Path | Does |
| --- | --- | --- |
| GET | `/api/guests` | Guest list, paginated, with search and filters |
| POST | `/api/guests` | Add a guest |
| GET | `/api/guests/:id` | One guest, with their RSVPs |
| PATCH | `/api/guests/:id` | Update a guest |
| DELETE | `/api/guests/:id` | Delete a guest and their RSVPs |
| POST | `/api/guests/bulk-events` | Add or remove events for many guests at once |
| POST | `/api/guests/bulk-delete` | Delete many guests at once |
| GET | `/api/guests/households` | The household names in use, for the filter dropdown |
| GET | `/api/guests/summary` | The four numbers above the Guests list |
| POST | `/api/guests/:id/regenerate-link` | Replace a guest's invitation link |
| GET | `/api/guests/:id/link` | The guest's current invitation link, to copy and share by hand |
| GET | `/api/guests/import/template` | Download the CSV or Excel template |
| POST | `/api/guests/import/preview` | Check an uploaded file and show row errors |
| POST | `/api/guests/import/commit` | Save the checked rows |

### The guest object

```json
{
  "id": "…",
  "name": "Lakshmi Rao",
  "email": "lakshmi@example.com",
  "phone": "+91 98480 12345",
  "relation": "Mother's cousin",
  "household": "Rao family, Vizag",
  "eventIds": ["…", "…"],
  "inviteStatus": "sent",
  "lastInviteSentAt": "…",
  "inviteOpenedAt": "…",
  "lastReminderSentAt": "…",
  "reminderCount": 1,
  "rsvp": { "replied": 2, "of": 2 },
  "answers": [ { "eventId": "…", "attending": true, "headcount": 3 } ]
}
```

- `inviteStatus` is worked out on read: `not_sent`, `sent` or `opened`.
- `rsvp` counts how many of the guest's events have an answer. `answers` lists those answers (an event with no answer is absent: not replied). `reminderCount` and `lastReminderSentAt` say how many reminders the guest has had and when the last one went out.
- `gifts` is the number of gifts recorded from this guest in Money, left out when there are none. The guest delete confirmation shows it.
- In `GET /api/guests` only, a row may also have `"duplicate": true`: another guest in this wedding has the same email or phone (the Guests page shows "Possible duplicate").
- The token itself is never in this object. It's only returned by `GET /api/guests/:id/link`.

### GET /api/guests

| Query | Meaning |
| --- | --- |
| `q` | Search name, email, phone or household. Case-insensitive; a phone search ignores spaces, so `98480` finds `+91 98480 12345` |
| `eventId` | Only guests invited to this event |
| `rsvpStatus` | `attending`, `declined` or `not_replied`. Needs `eventId` (400 otherwise). For that event: `attending` and `declined` are guests whose answer says so, `not_replied` is invited guests with no answer |
| `inviteStatus` | `not_sent`, `sent` or `opened`; or `emailed` (an invitation email was sent) or `not_emailed` (none was sent, even if a link shared by hand was opened). The Invitations page uses `emailed` and `not_emailed` |
| `replyStatus` | `replied` (answered at least one event) or `none` (answered nothing). Needs no event. Ignored when `rsvpStatus` is given |
| `household` | Exact household name |
| `sort` | `name` (default) or `-createdAt` |
| `limit`, `cursor` | Pagination. The cursor is opaque: it remembers the last guest of the page and the sort order, so guests added or deleted meanwhile cannot repeat or skip a row. A cursor is only valid with the `sort` it came from (else 400 on `cursor`) |

Returns `{ "items": [ … ], "nextCursor": "…", "total": 412 }`. `total` is the count matching the filters, for showing "412 guests".

### POST /api/guests

```json
{ "name": "Lakshmi Rao", "email"?: "…", "phone"?: "…", "relation"?: "…",
  "household"?: "…", "eventIds"?: ["…"] }
```

Returns `201` with `{ "guest": { … } }`. Creates the invitation token. `name` is trimmed; `email` is lowercased; `phone` accepts digits, spaces, `+`, `-` and brackets and is stored in one form (`+91 98480 12345` for an Indian number, typed with or without `+91` or a leading `0`). Every `eventIds` entry must be one of this wedding's events, or 400 with `fields.eventIds`.

**Duplicates are a warning, not an error.** If another guest in this wedding has the same email or the same phone, nothing is saved and the answer is `200`:

```json
{ "saved": false, "duplicates": [ { "id": "…", "name": "Lakshmi Rao", "email": "…", "phone": "…", "matchedOn": ["email", "phone"] } ] }
```

The page shows the matches and, if the member confirms, sends the same body again with `"confirmDuplicates": true`, which saves. `GUEST_EMAIL_EXISTS` is no longer used.

### GET /api/guests/:id

Returns `{ "guest": { … }, "rsvps": [ { "eventId": "…", "attending": true, "headcount": 3, "respondedAt": "…" } ] }`.

### PATCH /api/guests/:id

Takes any guest fields; `null` clears an optional one. `eventIds` replaces the whole list. Removing an event from `eventIds` also deletes the guest's RSVP for it (from Phase 4, when RSVPs exist). The duplicate warning above applies only to an email or phone that is being changed, and never counts the guest itself. Returns `{ "guest": { … } }`.

### POST /api/guests/bulk-events

```json
{ "guestIds": ["…", "…"], "add"?: ["<eventId>"], "remove"?: ["<eventId>"] }
```

Up to 500 guests per call; send at least one of `add` and `remove`. Every guest must be in this wedding, or the whole call answers 404 and changes nothing. Returns `{ "updated": 120 }`.

### POST /api/guests/bulk-delete

```json
{ "guestIds": ["…", "…"] }
```

Up to 500 guests per call, with the same all-or-404 rule. Deletes the guests and everything that depends on them. Returns `{ "deleted": 120 }`.

### GET /api/guests/households

Returns `{ "items": [ { "name": "Rao family, Vizag", "count": 6 } ] }`, sorted by name. A household is just the text typed on the guest; there is no separate record.

### GET /api/guests/summary

Returns `{ "total": 412, "households": 118, "invited": 396, "unassigned": 16 }` for the whole wedding, never the filters: guests, different household names in use, guests invited to at least one event, and guests with no event yet.

### POST /api/guests/:id/regenerate-link

Makes a new token. The old link stops working at once. Returns `{ "link": "https://…/i/<token>" }`.

### Import

Import is two steps, so the member sees errors before anything is saved.

**1. Preview**, `POST /api/guests/import/preview`, sent as `multipart/form-data` with one field, `file`: a `.csv` or `.xlsx` file of up to 2 MB and 2,000 rows. The type is decided from the file's contents as well as its name; anything else is 400 `FILE_TYPE_NOT_ALLOWED`, a file over 2 MB is 413 `FILE_TOO_LARGE`, and an unreadable file, one with no `name` column, or one with too many rows is 400 `IMPORT_FILE_INVALID`. The file is read in memory and never stored. Cells are read as text only; nothing in the file is ever evaluated.

```json
{
  "rows": [
    { "row": 2, "data": { "name": "Lakshmi Rao", "email": "…", "events": "Sangeet", "eventIds": ["…"] }, "errors": {} },
    { "row": 3, "data": { "name": "", "email": "bad-email" },
      "errors": { "name": "Name is required.", "email": "Enter a valid email address." } },
    { "row": 4, "data": { … }, "errors": { "events": "No event called \"Sangit\"." } }
  ],
  "total": 415, "valid": 410, "invalid": 2, "duplicates": 3
}
```

- The `events` column lists event names separated by semicolons (`Sangeet; Wedding (Muhurtham)`), matched to this wedding's event names, ignoring case. A name that matches no event is an error on that row.
- `row` is the row number in the spreadsheet (the header is row 1). Errors are keyed by field: `name`, `email`, `phone`, `relation`, `household`, `events`.
- `duplicates` counts valid rows whose email or phone already belongs to a guest in this wedding, or repeats an earlier row in the file. Such a row has `"duplicate": { "kind": "existing", "guestId": "…", "name": "…" }` or `{ "kind": "file", "row": 4 }`. A duplicate is a warning: the row is still valid.
- Columns can be in any order and extra columns are ignored.
- Nothing is saved at this step.

**2. Commit**, `POST /api/guests/import/commit`:

```json
{ "rows": [ { "name": "Lakshmi Rao", "email": "…", "eventIds": ["…"] } ], "onDuplicate": "skip" }
```

- `rows` holds the valid rows from the preview, sent back by the page.
- `onDuplicate` is `skip` (leave out rows that repeat a saved guest or an earlier row) or `add` (save them anyway). Merging into the existing guest is not built.
- Every row is validated again on the server, and its events must be this wedding's. A row that fails is not saved and is counted as `invalid`. Returns `{ "created": 405, "skipped": 5, "invalid": 0 }`.
- The body may be up to about 1.5 MB, enough for 2,000 rows.

### GET /api/guests/import/template

`?format=csv` (default) or `xlsx`. Returns a file with the header row `name,email,phone,relation,household,events` and one example row that uses the wedding's own first events. Every cell in an export goes through `safeCell` (`lib/spreadsheet.ts`), which puts a `'` in front of text starting with `=`, `+`, `-`, `@`, a tab or a carriage return, so a spreadsheet never runs it as a formula.

## Invitations

All invitation endpoints need **Member** access. Sending works in batches that the browser drives, as set out in the System Design under Key flows.

| Method | Path | Does |
| --- | --- | --- |
| GET | `/api/invitations/preview` | The email a guest would receive, as HTML |
| POST | `/api/invitations/test` | Send a test email to the logged-in member |
| POST | `/api/invitations/sends` | Start a send |
| GET | `/api/invitations/sends` | Recent sends, with any still in progress |
| GET | `/api/invitations/sends/:id` | Progress of one send |
| POST | `/api/invitations/sends/:id/next` | Send the next batch |
| POST | `/api/invitations/sends/:id/retry-failed` | Try failed addresses again |
| POST | `/api/invitations/sends/:id/cancel` | Stop a send |
| GET | `/api/invitations/quota` | Emails left today under the daily cap, and when a place opens |
| GET | `/api/invitations/summary` | The numbers on the Invitations page |
| POST | `/api/invitations/audience` | How many emails a send would make (nothing is sent) |

### GET /api/invitations/preview

`?guestId=…&kind=invite` or `kind=reminder`, and optionally `&eventId=…` to show only that event, as a send of one event would (400 `fields.guestId` if the guest isn't invited to it). Returns `{ "subject": "…", "html": "…" }`, built from the English template with that guest's events and link. The page shows it before sending.

### POST /api/invitations/test

```json
{ "kind": "invite", "guestId": "…" }
```

Sends the preview to the member's own email, with "\[Test\]" in the subject. Returns `{ "ok": true }`. Counts toward the daily cap.

### POST /api/invitations/sends

```json
// Request
{
  "kind": "invite",
  "eventIds"?: ["…", "…"],
  "guestFilter": { "guestIds"?: ["…"], "inviteStatus"?: "not_sent", "rsvpStatus"?: "not_replied" }
}

// 201 Response
{
  "send": {
    "id": "…", "kind": "invite", "status": "in_progress",
    "total": 400, "sent": 0, "failed": 0,
    "skippedNoEmail": 12
  }
}
```

- `eventIds` left out means every event each guest is invited to.
- The guest list is fixed at this moment. Guests added later aren't included.
- Only guests invited to at least one of `eventIds` are included. Each email lists only that guest's events.
- For a reminder, `rsvpStatus: "not_replied"` picks only guests who haven't answered for at least one of the events.
- `skippedNoEmail` counts guests left out because they have no email address.
- 409 `SEND_IN_PROGRESS` if this wedding already has a send in progress or paused for the daily limit. Finish or cancel it first.
- 400 `VALIDATION_FAILED` if nobody has an email address to send to, and 400 `VALIDATION_FAILED` (`fields.kind`) once the RSVP cut-off day has passed: guests can no longer reply, so neither an invitation nor a reminder can start. Moving the cut-off in Settings opens sending again. When a cut-off is set, every email says "Please reply by {date}."

### POST /api/invitations/sends/:id/next

Sends the next 20 emails. The browser calls this repeatedly until `status` is no longer `in_progress`.

400 `VALIDATION_FAILED` with `fields.cutoff` once the RSVP cut-off day has passed and the send still has guests to email: nothing is sent and the send keeps its status, so it carries on after the cut-off is changed. A send with nobody left may still finish.

```json
{
  "send": { "id": "…", "status": "in_progress", "total": 400, "sent": 260, "failed": 2 },
  "quota": { "remainingToday": 190 },
  "retryAfterSeconds": 60
}
```

`retryAfterSeconds` appears only when the email provider answered "not now" (a rate limit, a busy server) or refused our own settings (login, domain, account); `reason` then says which: `provider_busy` (try again shortly) or `email_setup` (the email settings need fixing, waiting alone will not help, so the page should say so). See below.

| `status` after the call | Meaning | What the page does |
| --- | --- | --- |
| `in_progress` | More to send | Calls `next` again |
| `paused_daily_limit` | Daily cap reached | Shows "Daily limit reached. Resume tomorrow." |
| `completed` | Everyone has been tried | Shows the result, and failed addresses if any |
| `cancelled` | A member stopped it | Shows how many were sent |

Calling `next` on a paused send resumes it once the cap allows; while the cap is still used up it answers 200 with the status still `paused_daily_limit` and sends nothing. Progress is saved after every single email, so a crash during a batch can repeat at most the one email in flight. Only one batch runs at a time: `next` first sets the send's `lockedUntil` to one minute ahead, and only if no lock is active. A second call meanwhile gets 409 `SEND_BUSY` and the page simply waits and tries again, so nobody gets two emails.

**When the email provider says "not now".** Emails go out at most 2 a second (`EMAIL_SENDS_PER_SECOND`). If the provider answers a rate limit or another temporary refusal, the guest it happened on is **not** marked failed and nobody after them is tried: the batch stops, the status stays `in_progress`, and the response carries `retryAfterSeconds` and `reason` (the provider's hint, otherwise 60, never more than 900). A refusal of **our own** settings is the same, with `reason: "email_setup"` and 300 seconds, and nobody is failed: a refused login, an unverified domain, a key that may not send, or an account that may only send test emails. When the provider's own **daily or monthly allowance** is used up, the send pauses as `paused_daily_limit`, exactly like our own cap (the app counts only the day, so watch the month in the provider's dashboard). The send keeps its `lockedUntil` for that long, so a `next` call before it ends gets 409 `SEND_BUSY`; the page shows "Waiting for the email service" and calls again afterwards, and the send carries on from the same guest. A refused address (a permanent rejection) is a real failure: that guest goes to `failedGuestIds` and the rest carry on. An error whose outcome is unknown (a timeout while the email was on its way) also counts as failed and is never retried on its own, so nobody is emailed twice.

### GET /api/invitations/sends/:id

Returns the same `send` object, plus `failedGuests`: `[ { "id": "…", "name": "…", "email": "…", "reason": "rejected" } ]`. `reason` is `no_email` (the guest lost their address after the send began), `rejected` (the mail server refused the address) or `failed` (anything else). It is our own wording, never the provider's text. Retrying clears the reasons.

### POST /api/invitations/sends/:id/retry-failed

Moves failed guests back into the queue and sets the status to `in_progress`. The browser then calls `next` again. 400 `VALIDATION_FAILED` with `fields.cutoff` after the RSVP cut-off day; the failed guests stay listed.

### GET /api/invitations/quota

```json
{ "cap": 90, "usedLast24h": 90, "remainingToday": 0,
  "resumeAt": "2027-01-13T04:00:00.000Z", "devRedirect": "me@example.org" }
```

- `cap` is `EMAIL_DAILY_CAP`: the page reads it from here, never from a constant.
- `resumeAt` is when a place opens again: the moment the oldest email still counted leaves the 24-hour window (worked out from the hits already recorded). `null` while there is room. The page shows it in the viewer's local time.
- `devRedirect` is present only while `EMAIL_DEV_REDIRECT` is in effect (never in production): every email then goes to that one address, and the send drawer says so.
- `POST .../next` answers with the same object under `quota`.
- A `send` that is `paused_daily_limit` carries `pauseReason`: `daily_cap` (our cap; `resumeAt` says when a place opens) or `provider_limit` (the email provider's own daily or monthly allowance; our count may still have room, `resumeAt` is null and we cannot tell when theirs reopens).
- 409 `SEND_BUSY` carries a `Retry-After` header: how long the current claim still has.
- `guestFilter.inviteStatus` also takes `not_emailed`, which the send drawer uses for "everyone not yet invited".

### GET /api/invitations/summary

```json
{
  "guests": 412, "invited": 396, "sent": 312, "replied": 187, "notReplied": 209,
  "weddingDate": "2027-02-14", "rsvpCutoffDate": "2027-01-20", "rsvpOpen": true,
  "anySendCompleted": true,
  "events": [ { "id": "…", "name": "Haldi", "date": "2027-02-13", "time": "10:00",
                "invited": 86, "attending": 68, "headcount": 140, "declined": 6, "notReplied": 12 } ]
}
```

The numbers come from the same counting code as the dashboard, so they always agree. `replied` is attending plus declined (each guest once); `notReplied` is invited guests who answered nothing; `headcount` is people coming. No guest names, emails or links.

### POST /api/invitations/audience

`{ "kind": "invite", "eventIds"?: ["…"], "guestIds"?: ["…"] }` → `{ "notYetInvited": { "recipients": 84, "skippedNoEmail": 12 }, "notReplied": { … }, "chosen"?: { … } }`. The counts the send drawer shows beside each recipient option, worked out by the same code that starts a send, so the promise and the result cannot differ. `chosen` is for the given `guestIds` under the given `kind`. It sends and saves nothing.

## Money

All Money endpoints need **Member** access.

| Method | Path | Does |
| --- | --- | --- |
| GET | `/api/expenses` | Expense log, paginated, newest first |
| POST | `/api/expenses` | Add an expense |
| GET | `/api/expenses/:id` | One expense |
| PATCH | `/api/expenses/:id` | Update an expense |
| DELETE | `/api/expenses/:id` | Delete an expense and its receipt |
| GET | `/api/expenses/summary` | Total spent, and totals by category, event and payer |
| GET | `/api/expenses/payers` | Names already used in "paid by", for suggestions |
| GET | `/api/expenses/export` | Download the log as an Excel file |
| GET | `/api/gifts` | Gift list, paginated |
| POST | `/api/gifts` | Record a gift |
| GET | `/api/gifts/:id` | One gift |
| PATCH | `/api/gifts/:id` | Update a gift or mark the return gift done |
| DELETE | `/api/gifts/:id` | Delete a gift |
| GET | `/api/gifts/summary` | Total cash, gift count and return gifts pending |
| GET | `/api/gifts/export` | Download the gift list as an Excel file |
| POST | `/api/files/upload-url` | Signed upload URL for a receipt |
| POST | `/api/files/:id/confirm` | Check the upload arrived and mark the file ready |
| GET | `/api/files/:id/download-url` | Signed view link for a ready file |
| DELETE | `/api/files/:id` | Delete a file from storage and its record |

### The expense object

```json
{
  "id": "…",
  "amountPaise": 4500000,
  "date": "2027-01-20",
  "category": "decoration",
  "description": "Stage flowers advance",
  "eventId": "…",
  "vendorId": "…",
  "vendorName": "Lens & Light Studio",
  "paidBy": "Ravi's father",
  "mode": "upi",
  "note": "Balance due on the day",
  "hasReceipt": true,
  "receiptFileId": "…",
  "receiptFileName": "mandap-receipt.jpg",
  "receiptUploadedAt": "2027-01-20T09:30:00.000Z",
  "createdBy": { "id": "…", "name": "Leela" }
}
```

- An expense has at most one receipt. `hasReceipt` is always present; `receiptFileId`, `receiptFileName` (display only, may be absent) and `receiptUploadedAt` appear only with a receipt. No object key, storage address or signed link is ever part of an expense. To view the photo, ask `GET /api/files/:receiptFileId/download-url` at the time of viewing.

- `eventName` is added to the object when it has an event.
- `amountPaise` is a whole number from 1 to 100,000,000,000 (₹100 crore). A fraction of a paisa is refused, never rounded.
- `date` is a real day from 5 years back to 10 ahead.
- `category` is one of `venue`, `catering`, `decoration`, `photography_video`, `clothing`, `jewellery`, `makeup_mehendi`, `music_entertainment`, `invitations_printing`, `gifts_return_gifts`, `priest_rituals`, `travel`, `other`. `mode` is `cash`, `upi`, `card` or `bank_transfer`.
- Deleting an expense deletes its receipt file too. If storage fails, the expense is still deleted and the file is kept marked for the cleanup.
- A `vendorId` must be one of this wedding's vendors, otherwise it is a 400 on `vendorId`. `vendorName` is added when there is a vendor: the vendor's current name while it exists, and the name it had when it was deleted after that (the expense then has no `vendorId`). `null` clears the vendor. The Excel export has a `Vendor` column.
- An `eventId` that is not this wedding's is a 400 on `eventId`.
- Text fields refuse control characters, U+FFFE, U+FFFF and half of an emoji (400): an Excel file cannot hold them. Search text (`q`, and `household` on the guest list) refuses only a null byte, which the database cannot search for, so a stored value can always be filtered on; the pages clean their address-bar search text before asking. A cursor that does not hold a real position (for expenses, a real `YYYY-MM-DD`) is a 400 on `cursor`. An expense or gift is saved together with a write to its wedding, so one saved while the wedding is deleted is removed with it or answers 404.

### GET /api/expenses

| Query | Meaning |
| --- | --- |
| `category` | One category |
| `eventId` | One event |
| `vendorId` | One vendor |
| `mode` | One payment mode |
| `paidBy` | One payer, exactly as typed |
| `from`, `to` | Date range, `YYYY-MM-DD`, inclusive |
| `q` | Search description, paid by and note |
| `limit`, `cursor` | Pagination |

Returns `{ "items": [ … ], "nextCursor": "…", "totalPaise": 125000000, "count": 64 }`. `totalPaise` is the sum and `count` the number of expenses for the current filters, not only this page. Newest `date` first; the cursor is opaque.

### POST /api/expenses

Takes the expense object without `id` and `createdBy`. `amountPaise`, `date`, `category`, `paidBy` and `mode` are required. Returns `201` with `{ "expense": { … } }`.

- `receiptFileId` (optional) must be a `ready` file of this wedding with `purpose: "receipt"` that no expense has taken yet. Anything else (missing, another wedding, unfinished, already used) is the same 400 `VALIDATION_FAILED` on `receiptFileId`.
- `PATCH /api/expenses/:id`: a `receiptFileId` sets or replaces the receipt under the same rule, `null` removes it, and leaving it out keeps it. The replaced or removed file is deleted from storage; if storage fails the change still succeeds and the file is kept marked for the cleanup.
- The Excel export has a `Receipt` column that says `Yes` or `No`. It holds no links, because links expire.
- 400 `UNKNOWN_CATEGORY` for a category not in the list.

### GET /api/expenses/summary

```json
{
  "totalPaise": 125000000,
  "count": 64,
  "lastDate": "2026-12-02",
  "byCategory": [ { "category": "catering", "totalPaise": 60000000 } ],
  "byEvent":    [ { "eventId": "…", "name": "Reception", "totalPaise": 40000000 },
                  { "eventId": null, "name": "No event", "totalPaise": 5000000 } ],
  "byPaidBy":   [ { "paidBy": "Ravi's father", "totalPaise": 70000000 } ]
}
```

Each list is sorted by total, largest first. Expenses with no event are one line, `{ "eventId": null, "name": "No event" }`. `count` is the number of expenses and `lastDate` the newest expense date (`null` when there are none). The summary always covers the whole wedding.

### GET /api/expenses/payers

`{ "items": ["Anil", "Ravi's father"] }`: each name used in `paidBy`, once, sorted ignoring case.

### GET /api/expenses/export

Returns an `.xlsx` file with the same filters as the list (paging is ignored), named `make-my-marriage-expenses-YYYY-MM-DD.xlsx`. Dates are real date cells, amounts are numbers in rupees with Indian grouping, and a total row is at the bottom. Columns: Date, Category, Description, Amount (₹), Event, Paid by, Payment mode, Note, Recorded by. Text cells go through `safeCell`, which also drops characters an XML file cannot hold (in text saved before they were refused), and text that looks like an Excel character code (`_x0041_`) is written so it reads back as typed; the file holds no formulas.

At most 5,000 rows: more is a 400 `VALIDATION_FAILED` (`fields.filters`) asking to narrow the filters, so a total never covers only part of the log.

`GET /api/gifts/export` is the same for gifts (`make-my-marriage-gifts-YYYY-MM-DD.xlsx`), with columns Recorded on (the day in India), Giver, Cash (₹), Item, Event, Return gift, Return gift done, Note, and a cash total.

### The gift object

```json
{
  "id": "…",
  "giverName": "Lakshmi Rao",
  "guestId": "…",
  "cashPaise": 1100100,
  "itemDescription": "Silver lamp pair",
  "eventId": "…",
  "returnGift": "Silk saree",
  "returnGiftDone": false,
  "note": "Blessed the couple",
  "createdAt": "2027-01-20T10:00:00.000Z"
}
```

- `POST /api/gifts` needs `giverName`, plus `cashPaise` or `itemDescription` or both. 400 `GIFT_EMPTY` if both are missing.
- When `guestId` is sent without `giverName`, the guest's name is used.
- `GET /api/gifts` takes `eventId`, `returnGiftDone` (`true` or `false`), `type` (`cash`: has a cash amount, or `item`: has an item), `q` (giver, item, return gift and note), `limit` and `cursor`, newest recorded first, and returns `totalCashPaise` and `count` (the rows matching the filters, not only this page). `returnGiftDone` only matches gifts that have a return gift written down; the export takes the same filters.
- A return gift is **done** when one is written down and handed over, **pending** when one is written down and not handed over, and neither when none is written down. `returnGiftDone` is stored `false` when `POST` sends no `returnGift`; a `PATCH` that sets it `true` with no return gift (stored or sent) is 400 on `returnGift`; taking the return gift away (`returnGift: null`) sets it back to `false`.
- `POST` and `PATCH /api/gifts/:id` answer `{ "gift": { … } }` (201 for `POST`). `cashPaise` follows the expense amount rule. A `PATCH` that would leave neither cash nor an item is 400 `GIFT_EMPTY`.
- A gift keeps its own copy of the giver's name. A `PATCH` that picks another guest without `giverName` takes that guest's name; `guestId: null` unlinks and keeps the name.
- A `guestId` or `eventId` that is not this wedding's is a 400 on that field.

### GET /api/gifts/summary

```json
{ "totalCashPaise": 45000000, "giftCount": 210, "itemCount": 64, "returnGiftsDone": 172, "returnGiftsPending": 38 }
```

`returnGiftsDone` and `returnGiftsPending` count only gifts with a return gift written down, so they add up to the gifts that have one, not to `giftCount`.

### Files (receipts now, photos later)

All file endpoints need **Admin or Manager** access and are scoped to the member's wedding. A file in another wedding answers 404 `NOT_FOUND`, the same as a file that doesn't exist. Files go straight from the browser to storage in three steps: ask for an upload link, `PUT` the file, then confirm.

#### POST /api/files/upload-url

```json
// Request
{ "purpose": "receipt", "contentType": "image/jpeg", "sizeBytes": 850000, "fileName": "bill.jpg" }  // or "purpose": "cover"

// 201 Response
{ "fileId": "…", "uploadUrl": "https://…backblazeb2.com/…",
  "headers": { "Content-Type": "image/jpeg" }, "expiresInSeconds": 300 }
```

| `purpose` | Allowed types | Size limit |
| --- | --- | --- |
| `receipt` | JPEG, PNG, WebP | 5 MB |
| `cover` | JPEG, PNG, WebP | 5 MB |

- Other purposes (`photo` and `photo-thumb` are only for guest uploads through a QR code, never through this route) answer 400 `VALIDATION_FAILED`.
- `fileName` is for display only. It is cleaned and cut to 120 characters, and never becomes part of the stored key. The key is `<prefix>/weddings/<weddingId>/receipts/<fileId>.<ext>` (`cover/` for a cover photo), with the extension chosen from the content type.
- The server records the file as `pending`. The browser sends `PUT` to `uploadUrl` with exactly the returned `headers`, within 5 minutes, then calls confirm.
- 413 `FILE_TOO_LARGE` over the limit. A size of 0 or less is 400 `VALIDATION_FAILED`. 400 `FILE_TYPE_NOT_ALLOWED` for other types. 409 `STORAGE_FULL` if this file would take the wedding over its storage cap (5 GiB unless `STORAGE_WEDDING_CAP_BYTES` says otherwise), counting ready and pending files. 429 `RATE_LIMITED` after 30 requests an hour per user. 503 `STORAGE_UNAVAILABLE` if storage can't be reached.

#### POST /api/files/:id/confirm

No body. The server checks the object exists in storage, that its size equals the declared size and that its content type matches, then marks the file `ready` and adds its size to `weddings.storageUsedBytes`.

```json
// 200 Response
{ "file": { "id": "…", "purpose": "receipt", "contentType": "image/jpeg", "sizeBytes": 850000,
            "status": "ready", "originalName": "bill.jpg" } }
```

- Confirming a file that is already `ready` returns the same answer and changes nothing.
- 400 `FILE_NOT_UPLOADED` if the object is missing or doesn't match. A wrong object is deleted, and the pending record stays until the cleanup removes it after an hour (the upload link may still be valid for a few minutes). The browser asks for a new upload link.

#### GET /api/files/:id/download-url

```json
{ "url": "https://…", "expiresInSeconds": 600 }
```

Only for a `ready` file in this wedding. A pending file answers 404.

#### DELETE /api/files/:id

Deletes the object from storage, then the record, and lowers `weddings.storageUsedBytes`. 204. A receipt that an expense holds, or a cover photo the website uses, can't be deleted here (409 `FILE_IN_USE`): change or delete the expense, or change the cover, instead. If storage can't delete the object, the record stays (marked to retry) and the answer is 503 `STORAGE_UNAVAILABLE`.

## Vendors

All vendor endpoints need **Member** access (Admin or Manager). Guests never see them, and no public route touches them.

| Method | Path | Does |
| --- | --- | --- |
| GET | `/api/vendors` | The wedding's vendors, with total paid to each, a count and counts per status |
| POST | `/api/vendors` | Add a vendor |
| GET | `/api/vendors/summary` | Vendor count, booked count, total of quotes, total paid |
| GET | `/api/vendors/options` | The cities and categories this wedding's vendors use, for the filter dropdowns |
| GET | `/api/vendors/maps-search-link` | A Google Maps search link for a category and city |
| GET | `/api/vendors/export` | Download the wedding's vendors as an Excel file |
| GET | `/api/vendors/:id` | One vendor, with its events and linked expenses |
| PATCH | `/api/vendors/:id` | Update a vendor, change its status, or stop sharing it |
| DELETE | `/api/vendors/:id` | Delete a vendor. Its expenses stay |
| POST | `/api/vendors/:id/share` | Publish to the shared directory |
| GET | `/api/shared-vendors` | Browse the shared directory, paginated |
| GET | `/api/shared-vendors/cities` | Cities that have shared vendors, for the filter |
| POST | `/api/shared-vendors/:id/add` | Copy a shared vendor into this wedding's list |
| POST | `/api/shared-vendors/:id/report` | Report a directory entry as wrong or spam |

### The vendor object

```json
{
  "id": "…",
  "name": "Lens & Light Studio",
  "category": "photography",
  "city": "Visakhapatnam",
  "contactPerson": "Suresh",
  "phone": "+91 90000 00000",
  "email": "…",
  "mapsLink": "https://maps.app.goo.gl/…",
  "websiteLink": "https://instagram.com/…",
  "status": "booked",
  "quotePaise": 8000000,
  "quoteNote": "for 2 events",
  "notes": "Includes drone",
  "eventIds": ["…"],
  "eventNames": ["Haldi", "Muhurtham"],
  "sharedWithCommunity": true,
  "sharedVendorId": "…",
  "otherCouplesShare": false,
  "paidPaise": 3000000,
  "leftToPayPaise": 5000000
}
```

- `category` is one of `photography`, `videography`, `decoration`, `catering`, `bridal_makeup`, `mehendi_artist`, `venue`, `tent_house`, `priest`, `music_dj`, `invitations_printing`, `transport`, `other`. Anything else is 400 `UNKNOWN_CATEGORY`.
- `name`, `category` and `city` are required. `city` is stored in title case, so "hyderabad" and "Hyderabad" are one city. Optional text fields are trimmed, and an empty one is the same as leaving it out (on `PATCH`, `null` or an empty value clears it).
- `phone` is stored in the same form as a guest's (`+91 98480 12345`) and a number that can't be read is a 400 on `phone`. `email` must be a valid address.
- `mapsLink` and `websiteLink` must be `https` URLs, with no username or password and no IP address or `localhost` as the host. `mapsLink` must also be a Google Maps address: `www.google.com/maps…`, `google.com/maps…`, `maps.google.com`, `maps.app.goo.gl` or `goo.gl/maps…`. `http:`, `javascript:`, `data:` and anything else is a 400 on that field.
- `quotePaise` is a whole number from 1 to 100,000,000,000 (₹100 crore), optional. `quoteNote` (up to 200 characters) says what it covers, such as "for 2 events". `leftToPayPaise` is `quotePaise` minus `paidPaise`, never below 0, and appears only when there is a quote.
- `paidPaise` is the total of expenses with this `vendorId`, worked out on read.
- `status` is `shortlisted` (the default), `contacted`, `booked` or `rejected`.
- `eventIds` must be events of this wedding. Another wedding's or an unknown id is a 400 on `eventIds`. `eventNames` is added on read.
- `sharedWithCommunity` is true when this wedding has published the vendor's business details to the directory. `sharedVendorId` is set when the vendor is published, and also when it was copied from the directory (then `sharedWithCommunity` stays false).
- `otherCouplesShare` is only on a vendor this wedding shares (`sharedWithCommunity: true`): whether at least one other wedding also shares the same directory entry. Just a yes or no, never who. When it is false, deleting or unsharing the vendor removes the directory entry too, which is what the delete dialog says.
- A wedding keeps at most 500 vendors.

### GET /api/vendors

| Query | Meaning |
| --- | --- |
| `q` | Search name, contact person and city |
| `category`, `city`, `status` | One value each |

Returns `{ "items": [ … ], "count": 12, "statusCounts": { "shortlisted": 5, "contacted": 3, "booked": 3, "rejected": 1 } }`, sorted by name. The list is not paginated. `count` is the number of vendors for the current filters. `statusCounts` follow `q`, `category` and `city` but not `status`, so the status chips keep their numbers when one is chosen.

### POST /api/vendors

Returns `201` with `{ "vendor": { … } }`. Add `"sharedWithCommunity": true` to publish the business details to the directory at the same time.

### GET /api/vendors/:id

Returns `{ "vendor": { … } }` with the vendor object plus `expenses`, the linked expenses newest first (at most 100: `id`, `date`, `amountPaise`, `category`, `eventName`, `note`, `description`, `paidBy`, `mode`; `eventName` and `note` only when the expense has them), and `expenseCount`.

### PATCH /api/vendors/:id

Any vendor field. `"sharedWithCommunity": false` stops sharing: this wedding's contribution is removed, and the directory entry is deleted too unless another wedding has also shared the same business. `"sharedWithCommunity": true` publishes. Changing the business details of a shared vendor refreshes its directory entry, but only when this wedding published that entry first; another wedding's change to the same business never rewrites it.

### DELETE /api/vendors/:id

204. Its expenses stay, keep the vendor's name in `vendorName`, and lose `vendorId`. This wedding's contribution to the directory is removed as above.

### GET /api/vendors/summary

```json
{ "vendorCount": 12, "bookedCount": 3, "totalQuotesPaise": 52000000, "totalPaidPaise": 9500000 }
```

`totalQuotesPaise` adds up the quotes of vendors that are not `rejected`. `totalPaidPaise` is every expense that has a vendor.

### GET /api/vendors/options

Returns `{ "cities": ["Hyderabad", "Vijayawada"], "categories": ["catering", "photography"] }`: only what this wedding's vendors use.

### POST /api/vendors/:id/share

Publishes the business details only: name, category, city, phone and links. Never the quote, notes, contact person, email, events or payments. If a matching entry exists, by name and city (ignoring case and spacing), or by phone in the same category and city (a renamed business; a phone number alone is not enough), the vendor is linked to it instead of making a duplicate. Returns `{ "vendor": { … }, "sharedVendorId": "…", "linkedExisting": true }`.

400 `SHARE_NEEDS_CONTACT` if the vendor has neither a phone nor a maps link, since a directory entry with no way to reach it isn't useful. Rate limit: 20 a user an hour.

### GET /api/vendors/maps-search-link

`?category=bridal_makeup&city=Visakhapatnam`. Returns:

```json
{ "url": "https://www.google.com/maps/search/?api=1&query=bridal%20makeup%20Visakhapatnam" }
```

The page opens it in a new tab. The wording is the category's label in lower case and the city, URL-encoded; the same helper is in `modules/vendors/schema.ts` for pages that don't need to ask. No Google account, key or request is involved. 400 `UNKNOWN_CATEGORY` for a category not in the list.

### GET /api/vendors/export

Returns an `.xlsx` file with the same filters as the list, named `make-my-marriage-vendors-YYYY-MM-DD.xlsx`. Columns: Name, Category, City, Contact person, Phone, Email, Status, Quote (₹), Quote note, Paid so far (₹), Events, Maps link, Website link. Amounts are numbers with Indian grouping. Text goes through `xlsxCell` (so text starting with `=`, `+`, `-` or `@` can't run as a formula), and the file holds no formulas. There is no notes column. A wedding keeps at most 500 vendors, so the file is always inside the 5,000-row limit of the other exports.

### GET /api/shared-vendors

| Query | Meaning |
| --- | --- |
| `category` | One vendor category. Optional: all categories when left out |
| `city` | One city. Optional: all cities when left out |
| `q` | Search by name |
| `limit`, `cursor` | Pagination |

```json
{
  "items": [
    { "id": "…", "name": "Lens & Light Studio", "category": "photography", "city": "Visakhapatnam",
      "phone": "…", "mapsLink": "…", "websiteLink": "…", "useCount": 7, "inMyList": false },
    { "id": "…", "name": "Katha Studios", "category": "photography", "city": "Hyderabad",
      "useCount": 3, "inMyList": true, "myVendorId": "…" }
  ],
  "nextCursor": "…"
}
```

- Sorted by `useCount`, most used first, then newest.
- `inMyList` is true if this wedding already has the vendor; `myVendorId` is then this wedding's own vendor id (for an "Open vendor" link) and is left out otherwise.
- Entries this wedding has reported are left out for this wedding, even before they are hidden for everyone.
- Only these fields are ever returned. The publishing wedding, who reported an entry and the internal match key never are. Hidden entries aren't returned.

### GET /api/shared-vendors/cities

Optional `?category=`. Returns `{ "items": ["Bengaluru", "Hyderabad"] }`, the cities that have visible entries, sorted.

### POST /api/shared-vendors/:id/add

Copies the entry into this wedding's vendors with status `shortlisted`, links it with `sharedVendorId` (`sharedWithCommunity` stays false), and raises the entry's `useCount` by 1. Returns `201` with `{ "vendor": { … } }`. Rate limit: 60 a user an hour. 404 for an unknown or hidden entry.

409 `VENDOR_ALREADY_ADDED` if this wedding already has it.

### POST /api/shared-vendors/:id/report

Reports an entry as wrong or spam. Returns `204`. A wedding's report counts once, however often it is sent. A report from the wedding that published the entry, or that still shares it, is accepted but not counted. When 3 different weddings have reported an entry it is hidden (`hidden: true`) and stops appearing in browse. There is no screen for reviewing reports in v1. Rate limit: 10 a user an hour. 404 for an unknown entry.

### Platform owner

Removing spam from the directory, or showing a wrongly hidden entry again, is done directly in the database by the platform owner in v1, by setting `hidden`. There's no endpoint for it, so no wedding member can do it.

## Tasks and dashboard

All endpoints here need **Member** access.

| Method | Path | Does |
| --- | --- | --- |
| GET | `/api/tasks` | Task list with filters, plus counts |
| POST | `/api/tasks` | Create a task |
| GET | `/api/tasks/:id` | One task |
| PATCH | `/api/tasks/:id` | Update a task |
| POST | `/api/tasks/:id/done` | Mark a task done |
| POST | `/api/tasks/:id/reopen` | Set a done task back to to do |
| DELETE | `/api/tasks/:id` | Delete a task |
| GET | `/api/dashboard` | Everything the dashboard shows, in one call |

### The task object

```json
{
  "id": "…",
  "title": "Confirm caterer headcount",
  "assignee": { "id": "…", "name": "Anil", "initial": "A", "removed": false },
  "dueDate": "2027-02-05",
  "eventId": "…",
  "eventName": "Reception",
  "status": "todo",
  "overdue": false,
  "daysOverdue": 0,
  "note": "Use RSVP numbers from the Reception",
  "completedAt": null,
  "completedBy": null,
  "createdBy": { "id": "…", "name": "Leela" }
}
```

- `overdue` is worked out on read: status `todo` and `dueDate` before today in India Standard Time. A task due today is not overdue. `daysOverdue` is the whole days since the due date (0 when not overdue). One helper, `taskOverdue` in `modules/tasks/overdue.ts`, decides this for the flag, the list filter and the page.
- `assignee.removed` is true when the assignee has no active membership in this wedding (removed or left), so the UI can flag the task for reassigning. Their tasks are never deleted, and the name stays. Any member can reassign the task to an active member.
- `initial` is the first letter of the assignee's name. `eventName` is the linked event's name, and `eventId` and `eventName` are left out when no event is linked. `completedAt` and `completedBy` are left out until the task is done.

### GET /api/tasks

| Query | Meaning |
| --- | --- |
| `view` | `all` (default), `mine` or `overdue` |
| `status` | `todo` or `done` |
| `eventId` | One event |
| `assigneeId` | One member |
| `q` | Words in the title, any case |

Returns the filtered tasks plus counts that ignore the filters:

```json
{
  "items": [ … ],
  "summary": { "total": 48, "todo": 18, "done": 30, "overdue": 3 },
  "mine": { "total": 9, "todo": 4, "done": 5, "overdue": 1 }
}
```

- Sorted with open tasks first by `dueDate`, earliest first (so overdue tasks come first), then done tasks.
- `summary` counts the whole wedding. `mine` counts the logged-in member's own tasks. Neither depends on the filters.
- Not paginated: a wedding's tasks are a small list.

### POST /api/tasks

```json
{ "title": "Confirm caterer headcount", "assigneeId": "…", "dueDate": "2027-02-05",
  "eventId"?: "…", "note"?: "…" }
```

Returns `201` with `{ "task": { … } }`. 400 `ASSIGNEE_NOT_MEMBER` if the assignee isn't an active member of this wedding. 400 `VALIDATION_FAILED` with `fields.eventId` if the linked event isn't one of this wedding's events (an unknown id and another wedding's id answer the same way).

`dueDate` must be a real day from five years back to ten years ahead of today (India Standard Time), the same window as the date picker on the Tasks page. A missing or wrong-type required field gets a plain message in `fields`, such as "Please give the task a title.".

`PATCH /api/tasks/:id` takes the same fields, all optional, and `null` clears `eventId` or `note`. It follows the same two checks, and it can't change `status`: only the done and reopen routes do. Any Admin or Manager can create, edit and delete tasks.

### GET /api/tasks/:id

Returns `{ "task": { … } }`. 404 if it doesn't exist or belongs to another wedding.

### POST /api/tasks/:id/done

Sets `status` to `done`, with `completedAt` and `completedBy`. Allowed for the assignee and for any Admin. 403 `NOT_ASSIGNEE` for any other Manager. Returns `{ "task": { … } }`.

`POST /api/tasks/:id/reopen` follows the same rule, and clears `completedAt` and `completedBy`. Both are safe to repeat: marking a done task done again, or reopening an open one, changes nothing and keeps the first `completedAt` and `completedBy`.

### GET /api/dashboard

```json
{
  "wedding": { "brideName": "Priya", "groomName": "Ravi", "weddingDate": "2027-02-14", "daysToGo": 116 },
  "upcomingEvents": [
    { "id": "…", "name": "Haldi", "type": "Haldi", "date": "2027-02-11", "time": "09:00",
      "venueName": "Home", "guestCount": 0 }
  ],
  "rsvp": null,
  "money": { "totalSpentPaise": 125000000,
             "lastExpense": { "description": "Stage flowers advance", "amountPaise": 4500000, "date": "2027-01-20" } },
  "tasks": { "total": 48, "done": 30, "pending": 18, "overdue": 3,
             "mine": { "total": 9, "pending": 4, "overdue": 1,
                       "next": [ { "id": "…", "title": "…", "dueDate": "…", "overdue": true } ] } },
  "setup": { "events": true, "tasks": true, "guests": false, "team": true },
  "pendingInviteNames": ["Anil", "Sita"]
}
```

- `daysToGo` is counted in India Standard Time, and is 0 on the wedding day.
- `upcomingEvents` holds the next 5 events dated today or later, in date and time order. Past events are left out. `guestCount` is the number of guests invited (0 until Phase 3).
- `rsvp` is `{ overall: { invited, attending, declined, notReplied }, byEvent: [ … ] }` (always present, zeros before any invitation). `money` is `{ totalSpentPaise, lastExpense }`, where `lastExpense` is the most recently recorded expense as `{ description, amountPaise, date }` (`description` falls back to the category name), or `null` when nothing has been spent.
- `rsvp.byEvent` has one row per event: `{ id, name, invited, attending, declined, notReplied, headcount }`, where `headcount` is the number of people coming.
- `rsvp.overall` counts each guest once: **attending** if they're coming to at least one event, **declined** if they declined everything they answered, and **not replied** if they haven't answered any.
- `tasks` comes from the same counts as `GET /api/tasks` (`summary` and `mine`), so the overdue rule is the one in `modules/tasks/overdue.ts`. `tasks.mine` is the logged-in member's own: how many tasks they have in all (`total`, so "nothing assigned to me" differs from "all mine are done"), their open and overdue counts, and their next 3 open tasks, earliest due date first. Only those 3 are loaded; the counts cover every task.
- `setup` tells the dashboard's setup checklist what is done: an event exists, a task exists, a guest exists (always `false` until Phase 3), another member has joined. A pending invite does not tick `team`, because it can expire. The checklist goes away once everything that can be done yet is done, so the unbuilt guests item does not hold it open.
- `pendingInviteNames` (who was invited and has not joined) is included for Admins only. Its length is the count.

## QR codes and photos

All endpoints in this section need **Member** access (Admin or Manager) and are scoped to the member's wedding. Another wedding's code or photo answers 404 `NOT_FOUND`, the same as one that doesn't exist. Built in Phase 8A: everything listed as built. Creating, regenerating, deleting and drawing QR codes, moving a photo to another event and `GET /api/storage` come with the pages that need them (8B and 8C).

| Method | Path | Does | Built |
| --- | --- | --- | --- |
| GET | `/api/qr-codes` | The whole-wedding code and one per event, with photo counts, plus storage used and the cap | 8A |
| PATCH | `/api/qr-codes/:id` | Turn uploads on or off | 8A |
| GET | `/api/photos` | Photos, including hidden, paginated, newest first | 8A |
| PATCH | `/api/photos/:id` | Hide or show a photo | 8A |
| DELETE | `/api/photos/:id` | Delete a photo and its files | 8A |
| POST | `/api/photos/bulk` | Hide, show or delete many photos at once | 8A |
| GET | `/api/photos/:id/download` | A signed link that saves one photo under a file name | 8B |
| GET | `/api/photos/export-list` | Signed links for every photo, to build a zip in the browser | 8A |
| POST | `/api/qr-codes`, `/api/qr-codes/:id/regenerate`; GET `/api/qr-codes/:id/image`; DELETE `/api/qr-codes/:id`; GET `/api/storage` | Create, replace the token, draw the PNG, delete, storage figures | later |

### The QR code object

```json
{
  "id": "…",
  "label": "Reception",
  "eventId": "…",
  "uploadsOpen": true,
  "uploadUrl": "https://make-my-marriage.vercel.app/u/<token>",
  "photoCount": 240
}
```

`eventId` is `null` for the whole-wedding code. `label` is the event's current name ("Whole wedding" for the whole-wedding code). `photoCount` counts photos including hidden ones: on the whole-wedding row it is **all** photos of the wedding, and on an event row it is the photos **in that event** (however they were uploaded: a guest on the whole-wedding code may choose an event). The photos with no event are therefore `storage.photoCount` minus the event rows. `uploadUrl` is shown so members can copy the link and share it by text as well as by QR code; the token inside it is never logged.

### GET /api/qr-codes

```json
{
  "items": [ { "id": "…", "label": "Whole wedding", "eventId": null, "uploadsOpen": true, "uploadUrl": "…", "photoCount": 12 } ],
  "storage": { "usedBytes": 1288490188, "capBytes": 5368709120, "photoCount": 612 }
}
```

The whole-wedding code first, then one per event by date. Every wedding has exactly one whole-wedding code and every event exactly one code (a database index guarantees no duplicates). They are made with the wedding and the event, and also **on first read**, so weddings and events created before Phase 8 get theirs here. `usedBytes` is the wedding's `storageUsedBytes`; `capBytes` is the cap (`STORAGE_WEDDING_CAP_BYTES`, default 5 GiB).

### PATCH /api/qr-codes/:id

`{ "uploadsOpen": false }`. Returns `{ "qrCode": { … } }`. Closing a code stops new photos at once, including photos signed but not yet confirmed.

### GET /api/photos

| Query | Meaning |
| --- | --- |
| `eventId` | One event, or `none` for whole-wedding uploads that chose no event |
| `hidden` | `true` or `false` |
| `limit`, `cursor` | Pagination, newest first (default 50, up to 100) |

```json
{
  "items": [
    { "id": "…", "eventId": "…", "eventName": "Reception", "uploaderName": "Kiran", "hidden": false,
      "width": 2000, "height": 1500, "createdAt": "…",
      "thumbUrl": "https://…", "fullUrl": "https://…" }
  ],
  "nextCursor": "…"
}
```

`thumbUrl` and `fullUrl` are signed view links valid for 10 minutes. The page asks again for a fresh page of results if they expire. `uploaderName` is plain text: show it as text, never as HTML.

### PATCH /api/photos/:id and DELETE /api/photos/:id

`PATCH` takes `{ "hidden": true }` and returns `{ "photo": { … } }`. A hidden photo disappears from every public route at once. `DELETE` answers 204: the photo and its two files are removed (the files are marked for deletion in the same transaction and removed from storage straight after; the storage cleanup finishes any that storage refused).

### GET /api/photos/:id/download

Returns `{ "url": "…", "fileName": "haldi-3fa9c21b-asha.jpg" }`. `url` is a signed link valid for 10 minutes that makes the browser save the original photo (`attachment`) under `fileName`: `<event or wedding>-<8 hex of the id>[-<uploader>].jpg`, letters, digits and dashes only. Another wedding's id and a missing one are both 404 `NOT_FOUND`.

### POST /api/photos/bulk

```json
{ "ids": ["…", "…"], "action": "hide" }
```

`action` is `hide`, `show` or `delete`. Up to 200 photos per call, and every one must belong to this wedding: if any does not, the whole call is 404 `NOT_FOUND` and nothing changes. Returns `{ "updated": 35 }`.

### GET /api/photos/export-list

`?eventId=&cursor=`. Returns pages of 100 of **every** photo (hidden ones too, marked), oldest page last, for the browser to fetch and zip with JSZip, so no server request runs long:

```json
{ "items": [ { "id": "…", "eventId": "…", "eventName": "Reception", "uploaderName": "Kiran", "hidden": false,
               "createdAt": "…", "fileName": "reception/0001-kiran.jpg", "url": "https://…" } ],
  "nextCursor": "…" }
```

`url` is a signed link to the full image, valid for 10 minutes. `fileName` is a suggestion: the event's name (or `whole-wedding`) as the folder, then a short code from the photo's id and the uploader's name, both cleaned to letters, digits and dashes (`reception/3fa9c2d1-kiran.jpg`).

## Wedding website

The settings of the public site at `/w/<slug>`. They live on the wedding (`slug`, `theme`, `websitePublished`, `galleryEnabled`, `coverFileId`, `coverFocusX`, `coverFocusY`, `coverZoom`, `coverFit`, `blessingLine`, `hostsLine`, `secondaryLanguage`, `secondaryNames`, `symbol`, `showCountdown`) and on each event (`youtubeLink`), so there is no second record to keep in step. What guests see is under "Guest-facing endpoints".

| Method | Path | Access | Does |
| --- | --- | --- | --- |
| GET | `/api/wedding/website` | Member | Settings, the share link and every event's live link |
| PATCH | `/api/wedding/website` | Member | Change the theme, the gallery toggle or the optional wording and symbol |
| PUT | `/api/wedding/website/slug` | **Admin** | Change the website address |
| POST | `/api/wedding/website/publish` | **Admin** | Make the website visible to anyone with the link |
| POST | `/api/wedding/website/unpublish` | **Admin** | Hide it again |
| PUT | `/api/wedding/website/cover` | Member | Use an uploaded file as the cover photo (resets how it is framed) |
| PATCH | `/api/wedding/website/cover` | Member | Change how the cover photo is framed: focus point and zoom |
| DELETE | `/api/wedding/website/cover` | Member | Remove the cover photo |
| PUT | `/api/wedding/website/live-links/:eventId` | Member | Set or clear one event's YouTube link |
| GET | `/api/wedding/website/preview` | Member | The member's own site as a visitor would see it, published or not |

"Member" means Admin or Manager. Only Admins can change the address, publish and unpublish; a Manager gets 403 `FORBIDDEN`.

### GET /api/wedding/website

```json
{ "website": {
    "slug": "priya-weds-ravi", "path": "/w/priya-weds-ravi", "url": "https://…/w/priya-weds-ravi",
    "theme": "kalyanam", "themes": ["kalyanam", "jasmine", "gopuram", "mayuri", "pushpa", "grace", "studio", "blush", "linen"],
    "published": false, "galleryEnabled": false,
    "blessingLine": "", "hostsLine": "", "secondaryLanguage": null, "secondaryNames": "",
    "symbol": null, "showCountdown": true,
    "coverFileId": "…" | null,
    "coverFocusX": 50, "coverFocusY": 35, "coverZoom": 1, "coverFit": "fill",
    "liveLinks": [
      { "eventId": "…", "name": "Muhurtham", "date": "2027-02-14", "time": "07:30",
        "youtubeLink": "https://www.youtube.com/watch?v=…" | null,
        "embedUrl": "https://www.youtube-nocookie.com/embed/…" | null }
    ] } }
```

To show the cover photo in the dashboard, ask `GET /api/files/:coverFileId/download-url`. `coverFocusX` and `coverFocusY` (0 to 100, default 50 and 35) say which point of the photo stays at the same place in the hero, and `coverZoom` (1 to 3, default 1) how far it is enlarged around that point. They are always numbers; without a cover they are the defaults and mean nothing. `coverFit` is `"fill"` (the default: the photo fills the frame and is framed by the three numbers) or `"fit"` (the whole photo is shown, nothing cropped, and the three numbers are kept but not used). It is always one of the two; without a cover it is `"fill"`.

### PATCH /api/wedding/website

`{ "theme"?: "jasmine", "galleryEnabled"?: true, "blessingLine"?: "…", "hostsLine"?: "…", "secondaryLanguage"?: "te" | null, "secondaryNames"?: "…", "symbol"?: "ganesha" | null, "showCountdown"?: false }`. Returns the same `{ "website": { … } }`. 400 `VALIDATION_FAILED` for an unknown theme, an unknown value, a text that breaks the rules below, or an empty body. Send only what changes.

- **Themes:** `kalyanam` (default), `jasmine`, `gopuram`, `mayuri`, `pushpa`, `grace`, `studio`, `blush`, `linen`.
- **Optional wording.** `blessingLine` and `hostsLine` (up to 80 characters each) and `secondaryNames` (up to 60) are plain text, empty by default. Nothing is ever shown to guests that the couple did not write: no sample text. Every one is public by design, so the settings page says "Everything on this page is visible to anyone with your link."
- **Text rules** (the same on the server and in the browser): whitespace is trimmed and collapsed to single spaces; control characters and the bidirectional override and isolate characters (U+202A to U+202E, U+2066 to U+2069, U+200E, U+200F, U+061C) are removed; a text containing `<` or `>` (HTML) or a web address (`://`, `www.`, or a name with a dot and a path) is a 400 with the field named.
- **`secondaryLanguage`** is `null` (the default: no second line) or one of `te` Telugu, `ta` Tamil, `kn` Kannada, `ml` Malayalam, `hi` Hindi, `mr` Marathi, `gu` Gujarati, `bn` Bengali, `or` Odia, `pa` Punjabi, `as` Assamese, `sa` Sanskrit, `ur` Urdu. `secondaryNames` is names in that language's script, so it is accepted only while a language is set: sending names with no language is a 400, and setting `secondaryLanguage` to `null` also clears `secondaryNames`. The server does not check which script the names use (the settings page only warns).
- **`symbol`** is `null` (the default: the theme's own symbol, Ganesha on the traditional and floral themes, a cross on `grace`, none on `studio`, `blush` and `linen`) or one of `none`, `kalash`, `lotus`, `om`, `ganesha`, `cross`, `rings`, `dove`, `leaf`. `none` hides it. The choice is kept when the theme changes; the `grace` theme never draws `ganesha`.
- **`showCountdown`** (default `true`) shows "N days to go" under the date.

### PUT /api/wedding/website/slug

`{ "slug": "priya-and-ravi" }`. Returns `{ "website": { … } }`.

- 3 to 60 characters: lowercase letters, digits and single hyphens, never at the start or end. Capitals are lowercased.
- 400 `SLUG_RESERVED` for reserved words (`api`, `app`, `admin`, `dashboard`, `login`, `i`, `u`, `w`, `dev`, `www`, the app's own page names and similar). 409 `SLUG_TAKEN` if another wedding has it.
- It takes effect at once. **The old address is not redirected:** it stops working immediately, and anyone can take it, so links already shared break. The app says so before saving.
- The suggested address at sign-up is `bride-weds-groom`, with `-2`, `-3` and so on if taken.

### POST /api/wedding/website/publish and /unpublish

No body. Return `{ "website": { … } }`. Unpublishing takes effect on the public routes within a minute (their responses are cached for at most 60 seconds). A published site needs no cover photo or live link.

### PUT /api/wedding/website/cover

`{ "fileId": "…" }`, a file from the uploads flow: `POST /api/files/upload-url` with `"purpose": "cover"`, `PUT` to the link, `POST /api/files/:id/confirm`. Returns `{ "website": { … } }`.

- The file must be this wedding's, `ready`, with purpose `cover`, and not used or being deleted. Otherwise 400 `VALIDATION_FAILED` with `fields.fileId`.
- Setting a new cover resets the framing to the defaults (`coverFocusX` 50, `coverFocusY` 35, `coverZoom` 1) and `coverFit` to `"fill"`. It deletes the old file (object and record) and gives back its storage. If storage can't delete it, the cover still changes and the cleanup finishes the delete.
- A cover that nobody sets within 24 hours of upload is removed by the cleanup, like an unused receipt.
- Browser-side shrinking is the page's job; the server only enforces the type (JPEG, PNG, WebP) and the 5 MB cap.

### PATCH /api/wedding/website/cover

`{ "fileId": "…", "coverFocusX": 40, "coverFocusY": 30, "coverZoom": 1.5, "coverFit": "fill" }`. Returns `{ "website": { … } }`. The photo is never changed or cropped; only how the site shows it.

- `fileId` and the three numbers are required; `coverFit` is optional, and when it is left out the saved mode stays as it is (so a client from before Fit existed still saves). `coverFocusX` and `coverFocusY` are numbers from 0 to 100, `coverZoom` a number from 1 to 3, each rounded to 2 decimals, and `coverFit` is `"fill"` or `"fit"`. Anything else is a 400 `VALIDATION_FAILED` with the field named. The three numbers are always sent, also with `"fit"`, so switching back to `"fill"` finds the same framing.
- `fileId` must be the wedding's current cover. A different file, or no cover at all, is a 400 `VALIDATION_FAILED` with `fields.fileId`, so settings made for a photo that has since been replaced are never applied to the new one.
- Admin or Manager, like the rest of the cover.

### DELETE /api/wedding/website/cover

Removes the cover, deletes its file and clears the framing (back to the defaults). Returns `{ "website": { … } }` (and works when there is none).

### PUT /api/wedding/website/live-links/:eventId

`{ "url": "https://www.youtube.com/live/abc123XYZ_-" }` or `{ "url": null }` to clear. Returns `{ "liveLink": { "eventId", "youtubeLink", "embedUrl" } }`. Another wedding's event is 404 `NOT_FOUND`. `PATCH /api/events/:id` with `youtubeLink` follows the same rules. The exception: sending back the link the event already has leaves it unchanged, so an event saved under older rules can still be edited.

**YouTube link rules** (an event's `youtubeLink`):

- Accepted: `https://youtube.com/watch?v=ID`, `https://youtube.com/live/ID` and `https://youtu.be/ID`, also on `www.` and `m.` hosts. `ID` is 11 characters: letters, digits, `-` and `_`.
- Stored in one normal form, `https://www.youtube.com/watch?v=ID`: a playback time, a playlist or tracking parameter is dropped.
- Rejected, each with a clear message (400 `VALIDATION_FAILED`, `fields.youtubeLink` or `fields.url`): `http:`, any other host (including look-alikes such as `youtube.com.example.com`), a username, password or port, `embed/` and `shorts/` links, playlists, channels and `@handles`, and a missing or malformed id.
- The site embeds the video from `https://www.youtube-nocookie.com/embed/ID`. An `embedUrl` is returned wherever a link is returned.

### GET /api/wedding/website/preview

The same shape as `GET /api/public/w/:slug`, for the member's own wedding (taken from the session, never from the address), whether or not it is published. One difference: `coverUrl` is a short-lived signed storage link, because the public cover address answers only for a published site. `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow`. 401 without a session, 403 for an account with no wedding.

### The website page `/w/<slug>`

Rendered on the server for every request, so publishing and unpublishing show at once.

- A published site is drawn in its theme, with the same data and rate limit as `GET /api/public/w/:slug`. Over the limit the page asks the visitor to try again in a minute.
- An unknown address and an unpublished one give the same "This wedding site isn't available right now." page, with HTTP 404 and no hint which it was.
- `?preview=1` shows a signed-in member (Admin or Manager) their own unpublished site under a "Preview, not published" banner. Everyone else, including a member of another wedding, gets what a visitor gets.
- `?theme=<name>` tries another theme in development only. Production ignores it.
- Link preview: title "Priya & Ravi", a description with the wedding date, Open Graph and Twitter tags with absolute addresses built from `APP_URL`. The image is the cover route when there is a cover, otherwise the theme's default at `/og/wedding/<theme>` (names nobody, reads no data). A preview never puts the signed cover link in a tag.
- Nothing is asked of YouTube until a visitor presses play; only the `youtube-nocookie.com` embed address from the API is ever put in a player.

## Guest-facing endpoints

These serve guests and photographers, who never log in. They live under `/api/public/` and carry no session cookie. Pages at `/w/<slug>`, `/i/<token>` and `/u/<token>` are rendered on the server with the same data, so these endpoints are mainly for actions and for loading more.

| Method | Path | Access | Does |
| --- | --- | --- | --- |
| GET | `/api/public/w/:slug` | Public | Wedding website content |
| GET | `/api/public/w/:slug/photos` | Public | Gallery photos, paginated, if the website is published and the gallery is on |
| GET | `/api/public/photos/:publicKey/thumb`, `/full` | Public | Redirect to a short-lived signed view link of a gallery photo |
| GET | `/api/public/invite/:token` | Token | The guest's invitation, events and current answers |
| POST | `/api/public/invite/:token/rsvp` | Token | Save RSVP answers |
| POST | `/api/public/invite/:token/opened` | Token | The invitation page reports that the guest's browser has loaded it |
| GET | `/api/public/upload/:token` | Token | Upload page details |
| POST | `/api/public/upload/:token/sign` | Token | Signed upload URLs for a batch of photos |
| POST | `/api/public/upload/:token/confirm` | Token | Check the uploaded files and save the photos |

**Search engines.** Every page under `/w/`, `/i/` and `/u/` and every `/api/public/` answer is sent with `X-Robots-Tag: noindex, nofollow`, and the pages also carry a `robots` meta tag. `/robots.txt` additionally disallows `/api/`, `/w/`, `/i/` and `/u/`. (A crawler that obeys robots.txt never reads the `noindex`, so a blocked address could still be shown as a bare link if another site links to it; the header and the meta tag cover crawlers that ignore robots.txt.)

An unknown or regenerated token always answers 404 `LINK_NOT_FOUND`, with the same message, so links can't be guessed by trying. An address that makes 20 such misses in 15 minutes gets 429 `RATE_LIMITED` on its next unknown link for the rest of the window. The token is checked first and only misses count, so a working link is never held back, not even by other people's mistakes from the same address. The replies are never cached.

### GET /api/public/w/:slug

```json
{
  "wedding": { "brideName": "Priya", "groomName": "Ravi", "weddingDate": "2027-02-14",
               "theme": "kalyanam", "galleryEnabled": true,
               "blessingLine": "With the blessings of our elders", "hostsLine": "Together with their families",
               "secondaryLanguage": "te", "secondaryNames": "రాధ & కృష్ణ", "symbol": null, "showCountdown": true,
               "coverUrl": "/api/public/w/priya-weds-ravi/cover?v=3fa9c2d1",
               "coverFocusX": 50, "coverFocusY": 35, "coverZoom": 1, "coverFit": "fill" },
  "events": [
    { "name": "Sangeet Night", "type": "Sangeet", "date": "2027-02-12", "time": "18:30",
      "venueName": "…", "address": "…", "mapLink": "https://…", "dressCode": "…",
      "youtubeEmbedUrl": "https://www.youtube-nocookie.com/embed/…", "isLiveNow": false }
  ]
}
```

- This is **everything** a visitor gets. `coverUrl` is `null` without a cover photo. `coverFocusX`, `coverFocusY` and `coverZoom` are always numbers and `coverFit` is always `"fill"` or `"fit"` (the defaults when never set); none of them is private. The wording fields (`blessingLine`, `hostsLine`, `secondaryLanguage`, `secondaryNames`, `symbol`, `showCountdown`) are public by design: text is empty and `secondaryLanguage` and `symbol` are `null` when the couple has not set them, and `showCountdown` is `true` unless switched off; the site draws nothing for an empty field. With `"fill"` the site draws the photo with `object-fit: cover`, `object-position` at the focus point and a scale of `coverZoom` around that same point, so the photo always fills the frame. With `"fit"` it shows the whole photo by layout, with nothing cropped, no blur and no second image: on a computer a portrait or square photo (width over height below 1.15) sits in a framed card beside the names and date, and a landscape photo fills the page width in a frame between 1.15:1 and 2.4:1; on a phone the photo is full width with a height of at most 4:5. A photo that does not match its frame sits centred inside it on the theme's colour, and a photo is never drawn larger than its own size. The names and date are never on the photo. `address`, `dressCode`, `mapLink` and `youtubeEmbedUrl` are left out when not set. There is no wedding id, event id, file id or object key, no notes, and nothing about guests, RSVPs, headcounts, emails, phone numbers, invitations, tasks, vendors, money or members. The website has no city and no end time to show: neither is stored.
- 404 `WEDDING_NOT_FOUND` if the slug is unknown **or** the website isn't published. The two answers are identical (same status, body and headers), so nobody can tell an unpublished wedding from one that doesn't exist.
- `isLiveNow` is true from 30 minutes before the event's time until 6 hours after (Indian time), when a link is set.
- `mapLink` is only returned when it starts with `https://`. A saved YouTube link that isn't in the accepted form is not returned.
- The theme is always one of the four names.
- Rate limit: 120 requests a minute per address, then 429 `RATE_LIMITED`.
- Headers: `X-Robots-Tag: noindex, nofollow`. A found site is sent with `Cache-Control: public, max-age=0, s-maxage=60`, so an unpublish reaches visitors within a minute; a 404 is `no-store`.

### GET /api/public/w/:slug/cover

The cover photo for a published website, as the image itself (`image/jpeg`, `image/png` or `image/webp`), read by the server from private storage and sent on. The address uses `?v=` only to bring a new photo past caches. 404 `WEDDING_NOT_FOUND` (the same answer as above) when the site is unknown or unpublished, or has no cover.

- It is streamed rather than redirected on purpose: a redirect would hand out a signed storage link, which contains the storage host and the object key. No key, bucket or signed link appears in any response.
- Headers: `Cache-Control: public, max-age=60, s-maxage=60` (so unpublishing hides it within a minute), `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox`, `X-Robots-Tag: noindex, nofollow`. Same rate limit as above.

### GET /api/public/w/:slug/photos

`?eventId=<id>&limit=24&cursor=…` (default 24, up to 48). Returns photos that aren't hidden, newest first:

```json
{ "items": [ { "publicKey": "…", "eventId": "…", "eventName": "Reception", "uploaderName": "Kiran",
               "width": 2000, "height": 1500,
               "thumbUrl": "/api/public/photos/<publicKey>/thumb", "fullUrl": "/api/public/photos/<publicKey>/full" } ],
  "nextCursor": "…" }
```

- 404 `WEDDING_NOT_FOUND` (the same answer, byte for byte, as an unknown slug) when the slug is unknown, the website isn't published, **or the gallery is off**. `GALLERY_OFF` is no longer used.
- `eventId` and `eventName` are `null` for a whole-wedding upload that chose no event. `uploaderName` is absent when none was given, and is plain text.
- Headers: `Cache-Control: no-store` (a hidden photo must vanish at once) and `X-Robots-Tag: noindex, nofollow`. Same address rate limit as the website.

### GET /api/public/photos/:publicKey/thumb and /full

Redirects (302) to a signed view link valid for 1 minute (the browser follows it at once), with `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow`. The same 404 `WEDDING_NOT_FOUND` for every failure: an unknown or malformed key, a hidden or deleted photo, an unpublished site, or the gallery off. The redirect names the storage host and the object key for that minute (unlike the cover photo, which is streamed), because photos are large and are not sent through the app. Rate limit: 600 requests a minute per address.

### GET /api/public/invite/:token

```json
{
  "guest": { "name": "Lakshmi Rao" },
  "wedding": { "brideName": "Priya", "groomName": "Ravi", "weddingDate": "2027-02-14",
               "slug": "priya-weds-ravi", "rsvpCutoffDate": "2027-02-01", "rsvpOpen": true },
  "maxHeadcount": 20,
  "opened": false,
  "events": [
    { "id": "…", "name": "Reception", "type": "Reception", "date": "2027-02-14", "time": "19:00",
      "venueName": "…", "address": "…", "mapLink": "…", "dressCode": "…",
      "rsvp": { "attending": true, "headcount": 3, "respondedAt": "2027-01-02T06:30:00.000Z" } }
  ]
}
```

- Only the events this guest is invited to are listed.
- `rsvp` is `null` for events not yet answered. `respondedAt` is when the answer was saved (the page shows its day in India time).
- `type` is the event's type, shown as a chip. `maxHeadcount` is the most people one answer can bring (the "People coming" control stops there).
- `rsvpOpen` is false after the cut-off date.
- Calling this endpoint sets `inviteOpenedAt` the first time. The page at `/i/<token>` is rendered on the server **without** marking it. `opened` says whether it is recorded; when it is not, the page's browser code calls `POST /api/public/invite/:token/opened` once after load (204, no body, repeating it changes nothing), so a mail scanner that only fetches the page does not count as "opened". A scanner that runs the page's JavaScript still would, so read "opened" as "the link was opened", not "the guest read it".
- An address that has made too many unknown-link lookups sees the same "not valid" page (a working link is never limited). The page `/i/<token>` is sent with `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and `X-Robots-Tag: noindex, nofollow`. An unknown, malformed or replaced token gives the same "This link is not valid" page with HTTP 404.

### POST /api/public/invite/:token/rsvp

```json
// Request
{ "answers": [
    { "eventId": "…", "attending": true, "headcount": 3 },
    { "eventId": "…", "attending": false }
] }

// 200 Response
{ "saved": 2 }
```

- Each `eventId` must be one the guest is invited to. 400 `EVENT_NOT_INVITED` otherwise.
- `headcount` is required when attending, from 1 to 20. It's set to 0 when not attending.
- 403 `RSVP_CLOSED` after the cut-off date.
- Rate limit: 20 saves per guest per hour.

### GET /api/public/upload/:token

```json
{ "couple": { "brideName": "Priya", "groomName": "Ravi" },
  "uploadsOpen": true,
  "target": { "kind": "event", "name": "Reception", "date": "2027-02-14" },
  "limits": { "maxPhotos": 50, "maxImageBytes": 5242880, "maxThumbBytes": 153600 },
  "gallery": { "slug": "priya-weds-ravi" } }
```

- For the whole-wedding code `target` is `{ "kind": "wedding", "weddingDate": "…", "events": [ { "id": "…", "name": "…", "date": "…" } ] }`, so the guest can say which event the photos belong to.
- A switched-off code answers 200 with `uploadsOpen: false` and only `couple`; there is no `target` and no `limits`.
- `gallery` is `null` unless the website is published and the gallery is on. Nothing else is returned: no wedding id, storage key or private data.
- An unknown, malformed or deleted code answers 404 `LINK_NOT_FOUND`, always the same body. An address that makes 20 such misses in 15 minutes gets 429 `RATE_LIMITED`. Rate limit for a working link: 60 requests a minute per address.

### POST /api/public/upload/:token/sign

```json
// Request
{ "count": 12, "eventId"?: "…" }

// 200 Response
{ "uploads": [
    { "ticket": "…", "image": { "url": "https://…", "headers": { "Content-Type": "image/jpeg" } },
      "thumb": { "url": "https://…", "headers": { "Content-Type": "image/jpeg" } } }
], "expiresIn": 300 }
```

- `count` is 1 to 50. `eventId` is only allowed on the whole-wedding code, and must be an event of this wedding (400 `VALIDATION_FAILED`, `fields.eventId`).
- Every photo is a JPEG (the browser converts while compressing). The browser `PUT`s the image and the thumbnail to the two URLs with exactly the returned headers, within 5 minutes. The image is at most 5 MB and the thumbnail at most 150 KB; both are checked again when the photo is confirmed.
- `ticket` is opaque. It is valid for 1 hour and only for this code. It carries no id or key a guest could read.
- 403 `UPLOADS_OFF` when the code is switched off. 409 `STORAGE_FULL` when the wedding's cap (counted from stored and pending files) would be passed. 429 `UPLOADS_BUSY` (with `Retry-After`) when a limit is reached: 15 requests per address per 10 minutes, 40 per code per hour, 300 per wedding per hour, and 1,500 photos per wedding per hour. A sign request refused for the hourly total or for the storage cap does not use up a place in the per-address, per-code and per-wedding limits.

### POST /api/public/upload/:token/confirm

```json
// Request
{ "uploaderName"?: "Kiran", "photos": [ { "ticket": "…", "width": 2000, "height": 1500 } ] }

// 200 Response
{ "results": [ { "ok": true }, { "ok": false, "code": "FILE_NOT_UPLOADED" } ] }
```

- 1 to 50 photos, answered in the same order. A failed photo does not stop the others, so one answer can mix both.
- For each photo the server checks both objects exist in private storage with a sane size and `image/jpeg`, reads their first bytes and requires a JPEG signature, then saves the photo and marks both files ready in one transaction. A rejected photo's files are marked for cleanup.
- **Safe to repeat:** confirming a ticket that was already saved answers `ok: true` and changes nothing.
- Per-photo codes: `FILE_NOT_UPLOADED` (missing, empty, or not a JPEG), `FILE_TOO_LARGE`, `FILE_TYPE_NOT_ALLOWED` (not `image/jpeg`), `TOKEN_INVALID` (a ticket that is tampered with, expired, from another code, or for an event that has been deleted).
- `uploaderName` is optional plain text up to 60 characters, trimmed, with control and direction-override characters removed. HTML or a web address is a 400 `VALIDATION_FAILED` with `fields.uploaderName`. No IP address or browser details are stored.
- 403 `UPLOADS_OFF` when the code is switched off. 429 `UPLOADS_BUSY`: 30 requests per address per 10 minutes, 120 per code per hour.

## Error codes

Every error code the API returns, grouped by area. The UI matches on `code`, and shows `message` to the person.

### General

| Code | Status | When |
| --- | --- | --- |
| `VALIDATION_FAILED` | 400 | Input failed the Zod schema. `fields` says which and why |
| `NOT_AUTHENTICATED` | 401 | No session, or it has expired |
| `NO_WORKSPACE` | 403 | Logged in but not a member of any wedding |
| `FORBIDDEN` | 403 | The member's role can't do this, such as a Manager on an Admin route |
| `FORBIDDEN_ORIGIN` | 403 | A write request came from another site |
| `NOT_FOUND` | 404 | The record doesn't exist, or belongs to another wedding |
| `RATE_LIMITED` | 429 | Too many attempts. `Retry-After` gives the wait in seconds |
| `SERVER_ERROR` | 500 | Something failed on the server. Details are only in the logs |

### Auth and members

| Code | Status | When |
| --- | --- | --- |
| `EMAIL_TAKEN` | 409 | Signup with an email that already has an account |
| `INVALID_CREDENTIALS` | 401 | Wrong email or password, or a wrong current password |
| `TOKEN_INVALID` | 400 | Reset or invite link unknown, expired or used |
| `ALREADY_IN_WORKSPACE` | 409 | Creating a wedding while already in one |
| `ALREADY_MEMBER` | 409 | Inviting someone already in this wedding |
| `IN_OTHER_WORKSPACE` | 409 | Inviting or accepting for someone in, or invited to, another wedding |
| `LAST_ADMIN` | 409 | A change that would leave no Admin |
| `CREATOR_PROTECTED` | 403 | Removing the workspace creator |

### Wedding and events

| Code | Status | When |
| --- | --- | --- |
| `SLUG_TAKEN` | 409 | Website address used by another wedding |
| `SLUG_RESERVED` | 400 | Website address is a reserved word |
| `UNKNOWN_EVENT_TYPE` | 400 | Event type isn't a default or custom type |
| `TYPE_EXISTS` | 409 | Adding a custom type that already exists |
| `TOO_MANY_TYPES` | 400 | More than 30 custom types |

### Guests and invitations

| Code | Status | When |
| --- | --- | --- |
| `GUEST_EMAIL_EXISTS` | 409 | Not used. A duplicate email or phone is a warning (see `POST /api/guests`) |
| `IMPORT_FILE_INVALID` | 400 | Not a `.csv` or `.xlsx`, missing the header row, or over 2,000 rows |
| `SEND_IN_PROGRESS` | 409 | Starting a send while another is in progress |
| `SEND_BUSY` | 409 | A batch for this send is already running. Try again shortly |
| `EMAIL_CAP_REACHED` | 429 | The daily email cap is used up, or the provider's own daily or monthly allowance |
| `EMAIL_UNAVAILABLE` | 503 | An email could not be sent right now (the provider is busy, our email settings are refused, or the outcome is unknown). Nothing from the provider is shown. `Retry-After` says when to try again |

### Money, vendors and tasks

| Code | Status | When |
| --- | --- | --- |
| `UNKNOWN_CATEGORY` | 400 | Expense or vendor category not in the list |
| `GIFT_EMPTY` | 400 | A gift with neither cash nor an item |
| `SHARE_NEEDS_CONTACT` | 400 | Sharing a vendor with no phone or maps link |
| `VENDOR_ALREADY_ADDED` | 409 | Adding a shared vendor already in the list |
| `ASSIGNEE_NOT_MEMBER` | 400 | Assigning a task to someone not in the wedding |
| `NOT_ASSIGNEE` | 403 | A Manager completing someone else's task |

### Files, photos and QR codes

| Code | Status | When |
| --- | --- | --- |
| `FILE_TOO_LARGE` | 413 | A file over its size limit |
| `FILE_TYPE_NOT_ALLOWED` | 400 | A file type that isn't allowed for its purpose |
| `FILE_IN_USE` | 409 | Deleting a file that an expense holds |
| `FILE_NOT_UPLOADED` | 400 | Confirming a file that isn't in storage, or whose size or type doesn't match what was declared |
| `STORAGE_UNAVAILABLE` | 503 | Storage can't be reached or refused the request. The message never names the bucket, a key or a setting |
| `STORAGE_FULL` | 409 | The wedding has reached its storage cap |
| `QR_EXISTS_FOR_EVENT` | 409 | Creating a second QR code for one event |
| `UPLOADS_OFF` | 403 | Signing or confirming photos through a switched-off QR code |
| `UPLOADS_BUSY` | 429 | Too many upload requests from one address, code or wedding. A gentle message and `Retry-After` |

### Guest-facing

| Code | Status | When |
| --- | --- | --- |
| `LINK_NOT_FOUND` | 404 | Unknown or regenerated invitation or QR link |
| `WEDDING_NOT_FOUND` | 404 | Unknown slug, or the website isn't published |
| `GALLERY_OFF` | 404 | Not used since Phase 8A: a gallery that is off answers `WEDDING_NOT_FOUND`, like an unknown slug |
| `EVENT_NOT_INVITED` | 400 | An RSVP for an event the guest isn't invited to |
| `RSVP_CLOSED` | 403 | An RSVP after the cut-off date |
