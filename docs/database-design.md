# Make My Marriage — Database Design (v1)

Oct 21, 2026 · @Leela Manikanta Cheekatla

## Overview and conventions

This document defines every MongoDB collection for version 1 of Make My Marriage: fields, types, rules, references, indexes, the main queries, and what happens when data is deleted. It expands the data model in the System Design document and is the reference for writing the Mongoose models.

**Database:** one MongoDB Atlas database per environment, `mmm_dev` and `mmm_prod`. There are 18 collections.

### Conventions

| Topic | Rule |
| --- | --- |
| IDs | Every document uses MongoDB's default `_id` (ObjectId). References to other documents are ObjectIds named `<thing>Id`, such as `weddingId` or `eventId` |
| Names | Collections are plural camelCase (`memberInvites`). Fields are camelCase |
| Wedding scope | Every collection except `users`, `passwordResets`, `sharedVendors` and `rateLimits` has a required, indexed `weddingId`. Every query on those collections filters by it |
| Timestamps | Every collection has `createdAt` and `updatedAt`, set by Mongoose's `timestamps: true`. They're not repeated in the field tables below |
| Money | Stored in **paise** as whole numbers (`Int`). ₹80,000 is `8000000`. Never stored as a decimal |
| Dates | A calendar date with no time of day, such as an event date, is stored as a string `YYYY-MM-DD`. A moment in time, such as `respondedAt`, is a `Date` in UTC. The UI shows times in India Standard Time |
| Times of day | Stored as a string `HH:mm` in 24-hour time, such as `18:30` |
| Text | Trimmed on save. Emails are stored lowercase |
| Enums | Stored as lowercase strings, such as `admin` or `manager`. The allowed values are listed with each field |
| Tokens | Never stored in plain form. Every token is looked up by its SHA-256 hash, a 64-character hex string. Guest invitation and QR tokens, which must be re-sent or re-printed, are also stored encrypted with AES-256-GCM using a server key. Member invite and password reset tokens are hash only |
| Files | The bytes are never stored in MongoDB, only in S3-compatible private storage (Backblaze B2). A `files` document holds the object key and the details. Receipts, cover photos and guest photos (the image and its thumbnail) are tracked there |
| Deletes | Records are deleted outright, except `memberships`, which change to status `removed` so the history of who was in a workspace is kept |

### Field table legend

Each collection below has a table with these columns:

- **Field** is the name in the document.
- **Type** is the MongoDB type: `ObjectId`, `String`, `Int`, `Boolean`, `Date`, or an array such as `[ObjectId]`.
- **Req** says whether the field must be present: **Yes** or **No**.
- **Rules** lists validation, defaults and allowed values. The same rules are written in the Zod schema for that module.

## Relationships

The `weddings` document is the centre of the data. Thirteen collections point to it through `weddingId`, so deleting a wedding means deleting everything that carries its ID.

&#91;embedded content: collections by group · linked by weddingId\]

The dashed line shows that `sharedVendors` isn't owned by one wedding. A wedding's vendor can be copied from it, or published to it. Two collections sit outside the picture: `passwordResets` belongs to a user, and `rateLimits` belongs to no one.

### References

| From | Field | Points to | Kind |
| --- | --- | --- | --- |
| `memberships` | `userId` | `users` | Each user has at most one active or invited membership |
| `memberships` | `invitedBy` | `users` | Optional. Empty for the workspace creator |
| `files` | `uploadedBy` | `users` | The member who asked for the upload link. Empty for a photo uploaded by a guest |
| `photos` | `fileId`, `thumbFileId` | `files` | The image and its thumbnail |
| `weddings` | `createdBy` | `users` | The creator, who can't be removed |
| `memberInvites` | `invitedBy` | `users` | The Admin who sent the invite |
| `passwordResets` | `userId` | `users` |  |
| `guests` | `eventIds` | `events` | Array. The events a guest is invited to |
| `rsvps` | `guestId`, `eventId` | `guests`, `events` | One answer per guest per event |
| `invitationSends` | `guestIds`, `eventIds` | `guests`, `events` | Arrays fixed when the send starts |
| `expenses` | `eventId`, `vendorId` | `events`, `vendors` | Both optional |
| `gifts` | `guestId`, `eventId` | `guests`, `events` | Both optional. A giver doesn't have to be on the guest list |
| `vendors` | `eventIds` | `events` | Array. Events the vendor serves |
| `vendors` | `sharedVendorId` | `sharedVendors` | Optional. Set when copied from, or published to, the directory |
| `sharedVendors` | `addedByWeddingId` | `weddings` | Who published it. Kept as a plain ID, not cascaded |
| `tasks` | `assigneeId`, `eventId` | `users`, `events` | `eventId` is optional |
| `qrCodes` | `eventId` | `events` | Optional. Empty means the whole-wedding QR code |
| `photos` | `eventId`, `qrCodeId` | `events`, `qrCodes` | `eventId` is optional |

**Why references and not embedding:** guests, RSVPs, expenses and photos grow into the hundreds or thousands per wedding, and each is listed, filtered and edited on its own. Separate collections keep every document small and every query simple. The two small, fixed lists, a guest's `eventIds` and a wedding's `customEventTypes`, are embedded as arrays.

## Accounts and members

### users

One document per person who can log in. Guests and photographers never have one.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `name` | String | Yes | 1 to 80 characters |
| `email` | String | Yes | Valid email, lowercase, unique |
| `passwordHash` | String | Yes | bcrypt hash, cost 12. Never returned by any API |
| `lastLoginAt` | Date | No | Set on each successful login |
| `passwordChangedAt` | Date | No | Set when the password is reset or changed. A session issued before this moment is refused, so a reset ends every other session |

### memberships

Links a user to the one wedding they belong to, with their role.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `userId` | ObjectId | Yes | Refers to `users` |
| `role` | String | Yes | `admin` or `manager` |
| `status` | String | Yes | `active` or `removed`. Default `active`. A pending invite lives in `memberInvites` until accepted |
| `invitedBy` | ObjectId | No | Refers to `users`. Empty for the creator |
| `joinedAt` | Date | No | Set when the status becomes `active` |
| `removedAt` | Date | No | Set when the status becomes `removed`, or when the member leaves |

**Rules the app enforces:**

- A user can have only one `active` membership. A partial unique index guarantees it. An invite is also refused if the email already has a pending, unexpired invite from another wedding.
- A wedding must always have at least one `active` membership with role `admin`.
- The membership of `weddings.createdBy` can't be set to `removed` by another member.

### memberInvites

An invitation to join a wedding, sent by email. It becomes a membership when accepted.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `name` | String | Yes | 1 to 80 characters, used to pre-fill signup |
| `email` | String | Yes | Valid email, lowercase |
| `role` | String | Yes | `admin` or `manager` |
| `tokenHash` | String | Yes | SHA-256 hex, unique |
| `invitedBy` | ObjectId | Yes | Refers to `users` |
| `expiresAt` | Date | Yes | 7 days after sending. TTL index deletes it after this time |
| `acceptedAt` | Date | No | Set on use. An accepted invite can't be used again |

Resending an invite to the same email replaces the earlier unaccepted invite for that wedding, so only one link works at a time.

### passwordResets

A one-time password reset link.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `userId` | ObjectId | Yes | Refers to `users` |
| `tokenHash` | String | Yes | SHA-256 hex, unique |
| `expiresAt` | Date | Yes | 1 hour after the request. TTL index deletes it after this time |
| `usedAt` | Date | No | Set on use |

A new reset request deletes any earlier unused reset for that user.

## Wedding and events

### weddings

One document per workspace. It holds the wedding details and the website settings.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `brideName` | String | Yes | 1 to 60 characters |
| `groomName` | String | Yes | 1 to 60 characters |
| `weddingDate` | String | Yes | `YYYY-MM-DD`. Drives the dashboard countdown |
| `coverFileId` | ObjectId | No | Refers to `files` (purpose `cover`, `ready`, this wedding's). The cover photo of the website. Setting a new one, or removing it, deletes the old file. The object key is never returned by any API |
| `coverFocusX` | Number | No | 0 to 100, the point of the cover photo, across, that stays in place in the hero. Missing is read as 50. Reset to 50 when a new cover is set, removed when the cover is removed. The photo itself is never cropped |
| `coverFocusY` | Number | No | 0 to 100, the same, down. Missing is read as 35 (faces usually sit in the upper half). Same reset and removal |
| `coverZoom` | Number | No | 1 to 3, how far the photo is enlarged around the focus point. Missing is read as 1. Same reset and removal |
| `coverFit` | String | No | `fill` or `fit`. `fill` frames the photo with the three numbers above (it always fills the hero); `fit` shows the whole photo with nothing cropped and keeps the three numbers for when the couple switches back. Missing is read as `fill`, so older weddings need no change. Reset to `fill` when a new cover is set, removed when the cover is removed |
| `slug` | String | Yes | Unique. Lowercase letters, digits and single hyphens (never at the start or end), 3 to 60 characters. Suggested from the names, such as `priya-weds-ravi`, and editable by Admins only. A change takes effect at once and the old address is not kept or redirected, so it is free for anyone |
| `theme` | String | Yes | `kalyanam`, `jasmine`, `gopuram`, `mayuri`, `pushpa`, `grace`, `studio`, `blush` or `linen`. Default `kalyanam`. A stored value outside this list (an older name) is read as `kalyanam` |
| `blessingLine` | String | No | Optional line above the names on the website, up to 80 characters, plain text (trimmed, control and bidirectional override characters removed, no HTML or web address). Public by design. Missing means nothing is shown |
| `hostsLine` | String | No | Optional line below the names, same rules, up to 80 characters |
| `secondaryLanguage` | String | No | `te`, `ta`, `kn`, `ml`, `hi`, `mr`, `gu`, `bn`, `or`, `pa`, `as`, `sa` or `ur`. Missing means no second line. An unknown stored value is read as missing |
| `secondaryNames` | String | No | The names in that language's script, up to 60 characters, same rules. Only kept while `secondaryLanguage` is set; it is removed when the language is |
| `symbol` | String | No | `none`, `kalash`, `lotus`, `om`, `ganesha`, `cross`, `rings`, `dove` or `leaf`. Missing means the theme's own symbol; `none` hides it. Kept when the theme changes |
| `showCountdown` | Boolean | No | Missing is read as `true`: the website shows "N days to go" under the date until the last event has passed |
| `websitePublished` | Boolean | Yes | Default `false`. When false, the website address shows "not available", exactly as for an address nobody uses. Only Admins change it |
| `galleryEnabled` | Boolean | Yes | Default `false`. When true, the gallery shows on the website |
| `rsvpCutoffDate` | String | No | `YYYY-MM-DD`. After it, RSVP answers become read-only |
| `customEventTypes` | \[String\] | Yes | Default empty. Event types added with **+ Add new type**, up to 30, each 1 to 40 characters |
| `storageUsedBytes` | Int | Yes | Default `0`. Sum of the sizes of `ready` files (receipts, cover photos, and the image and thumbnail of every photo). The cap check (5 GiB, or `STORAGE_WEDDING_CAP_BYTES`) adds the sizes of `pending` files and the new file to this |
| `createdBy` | ObjectId | Yes | Refers to `users`. Can't be changed |

Website slugs that clash with app routes are reserved and refused, such as `api`, `login`, `dashboard` and `admin`.

### events

One document per event in the wedding.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `name` | String | Yes | 1 to 80 characters, such as "Sangeet Night" |
| `type` | String | Yes | One of the default types or one of the wedding's `customEventTypes` |
| `date` | String | Yes | `YYYY-MM-DD` |
| `time` | String | Yes | `HH:mm` |
| `venueName` | String | Yes | 1 to 120 characters |
| `address` | String | No | Up to 300 characters |
| `mapLink` | String | No | Must be an `https` URL |
| `dressCode` | String | No | Up to 120 characters |
| `notes` | String | No | Up to 1,000 characters |
| `youtubeLink` | String | No | A YouTube video link in its normal form, `https://www.youtube.com/watch?v=<11-character id>`. The API accepts `youtube.com/watch?v=`, `youtube.com/live/` and `youtu.be/` links and stores this form; anything else is refused. Shown as the live stream on the website, embedded from `youtube-nocookie.com`. It is a field of the event, so it goes when the event does |

**Default event types**, defined in code rather than in the database: Engagement, Haldi, Mehendi, Sangeet, Pellikuthuru / Pellikoduku, Wedding (Muhurtham), Reception, Vratham / Pooja. The type dropdown shows these first, then the wedding's custom types.

Events are always sorted by `date`, then `time`. Because both are fixed-width strings, sorting them as text gives the right order.

## Guests, RSVPs and invitations

### guests

One document per invited person or family contact.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `name` | String | Yes | 1 to 100 characters |
| `email` | String | No | Valid email, lowercase. Needed to receive an emailed invitation |
| `phone` | String | No | Up to 20 characters. Stored in one normalised form: `+91 98480 12345` for an Indian number (typed with or without `+91` or a leading `0`), `+` and digits for other international numbers, digits otherwise. The way it was typed is not kept |
| `relation` | String | No | Up to 60 characters, such as "Mother's cousin" |
| `household` | String | No | Up to 80 characters. Groups guests from one family, such as "Rao family, Vizag" |
| `eventIds` | \[ObjectId\] | Yes | Refers to `events`. Default empty |
| `inviteTokenHash` | String | Yes | SHA-256 hex, unique. Created with the guest |
| `lastInviteSentAt` | Date | No | Set when an invitation email goes out |
| `lastReminderSentAt` | Date | No | Set when a reminder email goes out |
| `reminderCount` | Int | Yes | Default `0`. How many reminder emails the guest has been sent |
| `inviteOpenedAt` | Date | No | Set the first time the guest opens their link |

**The guest's link** is also stored as `inviteTokenEnc` (String, required): the token encrypted with `TOKEN_ENCRYPTION_KEY`. Reminder emails decrypt it to include the same link again. A database leak alone doesn't expose working links, because the key lives only in the environment.

**Import from CSV or Excel:** the template's columns are `name`, `email`, `phone`, `relation`, `household` and `events`. The `events` column lists event names separated by semicolons, matched to the wedding's events ignoring case. Each row is validated with the same Zod schema before anything is saved, and the import shows errors per row.

**Duplicates:** two guests in the same wedding may share an email or phone. The app warns and asks the member to confirm (it compares the stored forms), so the index on `weddingId` and `email` is partial but **not unique**.

### rsvps

One guest's answer for one event.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `guestId` | ObjectId | Yes | Refers to `guests` |
| `eventId` | ObjectId | Yes | Refers to `events`. Must be in the guest's `eventIds` |
| `attending` | Boolean | Yes |  |
| `headcount` | Int | Yes | 0 when not attending, otherwise 1 to 20 |
| `respondedAt` | Date | Yes | Updated on every change |

A guest with no `rsvps` document for an event counts as **not replied**. Saving an answer is an upsert on `guestId` and `eventId`, so changing an answer replaces the old one.

### invitationSends

One batched send of invitations or reminders, with its progress.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `kind` | String | Yes | `invite` or `reminder` |
| `eventIds` | \[ObjectId\] | Yes | Events the emails cover |
| `guestIds` | \[ObjectId\] | Yes | Every guest to email, fixed when the send starts. Guests without an email are left out up front. A separate optional Date field, lockedUntil, is set for one minute while a batch is sending, so only one batch runs at a time |
| `sentGuestIds` | \[ObjectId\] | Yes | Default empty. Guests emailed so far |
| `failedGuestIds` | \[ObjectId\] | Yes | Default empty. Guests whose email failed |
| `pauseReason` | String | No | `daily_cap` or `provider_limit`. Set only while paused |
| `failedReasons` | \[{ guestId, reason }\] | Yes | Default empty. Why each failed guest failed: `no_email`, `rejected` or `failed`. Our own wording, never the provider's text. Cleared by retry |
| `status` | String | Yes | `in_progress`, `paused_daily_limit`, `completed` or `cancelled` |
| `startedBy` | ObjectId | Yes | Refers to `users` |
| `completedAt` | Date | No | Set when the status becomes `completed` |

**Next batch:** the next 20 guests are those in `guestIds` that are in neither `sentGuestIds` nor `failedGuestIds`. Progress is `sentGuestIds` plus `failedGuestIds` against the length of `guestIds`.

**Daily cap:** before each batch, the server adds up emails sent across all of the app's sends in the last 24 hours. Every sent email is logged with a timestamp in the `rateLimits` collection under the key `email:daily`, so the count is one query.

**Size:** a wedding of 1,000 guests gives three arrays of up to 1,000 ObjectIds, about 36 KB in all. That is well under MongoDB's 16 MB document limit.

## Money and vendors

### expenses

One line in the expense log.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `amountPaise` | Int | Yes | 1 to 100,000,000,000 (₹0.01 to ₹100 crore) |
| `date` | String | Yes | `YYYY-MM-DD`, the day it was paid |
| `category` | String | Yes | One of the categories below |
| `description` | String | No | Up to 200 characters, such as "Stage flowers advance" |
| `eventId` | ObjectId | No | Refers to `events` |
| `vendorId` | ObjectId | No | Refers to `vendors`. Cleared when the vendor is deleted |
| `vendorName` | String | No | Up to 120 characters. A copy of the vendor's name, set when the vendor is deleted, so the expense stays readable (the same idea as a gift's `giverName`). While `vendorId` is set the name shown is the vendor's own |
| `paidBy` | String | Yes | 1 to 80 characters. The person's name, typed in, since the payer may not be a member |
| `mode` | String | Yes | `cash`, `upi`, `card` or `bank_transfer` |
| `note` | String | No | Up to 500 characters |
| `receiptFileId` | ObjectId | No | Refers to `files`: the one receipt photo. Unique across expenses. Sizes are counted by the `files` record |
| `createdBy` | ObjectId | Yes | Refers to `users`. Who recorded it |

**Categories**, defined in code (`modules/money/schema.ts`): venue, catering, decoration, photography and video, clothing, jewellery, makeup and mehendi, music and entertainment, invitations and printing, gifts and return gifts, priest and rituals, travel, other. Stored as `venue`, `catering`, `decoration`, `photography_video`, `clothing`, `jewellery`, `makeup_mehendi`, `music_entertainment`, `invitations_printing`, `gifts_return_gifts`, `priest_rituals`, `travel`, `other`.

### gifts

One gift or cash amount received.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `giverName` | String | Yes | 1 to 100 characters. Filled from the guest when `guestId` is set |
| `guestId` | ObjectId | No | Refers to `guests` |
| `cashPaise` | Int | No | 1 to 100,000,000,000 |
| `itemDescription` | String | No | Up to 200 characters, such as "Silver lamp pair" |
| `eventId` | ObjectId | No | Refers to `events` |
| `returnGift` | String | No | Up to 200 characters. What was given back |
| `returnGiftDone` | Boolean | Yes | Default `false` |
| `note` | String | No | Up to 500 characters |
| `createdBy` | ObjectId | Yes | Refers to `users` |

A gift must have `cashPaise`, `itemDescription`, or both. Zod checks this, since MongoDB can't require one of two fields on its own.

### vendors

A vendor in this wedding's list. Private to the wedding.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `name` | String | Yes | 1 to 120 characters |
| `category` | String | Yes | One of the vendor categories below |
| `city` | String | Yes | 1 to 60 characters. Stored in title case so filters and directory matches agree |
| `contactPerson` | String | No | Up to 80 characters |
| `phone` | String | No | Up to 20 characters, stored in the same form as a guest's phone number |
| `email` | String | No | Valid email |
| `mapsLink` | String | No | `https` URL on a Google Maps address (`google.com/maps`, `maps.google.com`, `maps.app.goo.gl`, `goo.gl/maps`), up to 500 characters |
| `websiteLink` | String | No | `https` URL, such as a website or Instagram page, up to 500 characters. No username or password in it, and no IP address as the host |
| `status` | String | Yes | `shortlisted`, `contacted`, `booked` or `rejected`. Default `shortlisted` |
| `quotePaise` | Int | No | 1 to 100,000,000,000 (₹0.01 to ₹100 crore). The quote received |
| `quoteNote` | String | No | Up to 200 characters, what the quote covers, such as "for 2 events" |
| `notes` | String | No | Up to 1,000 characters |
| `eventIds` | \[ObjectId\] | Yes | Refers to `events`. Default empty |
| `sharedWithCommunity` | Boolean | Yes | Default `false`. True when this wedding has published the vendor's business details to the directory |
| `sharedVendorId` | ObjectId | No | Refers to `sharedVendors`. Set when the vendor is published, or copied from the directory (then `sharedWithCommunity` stays `false`) |

**The quote is an amount plus a note.** `quotePaise` lets the app add quotes up and work out what is left to pay; `quoteNote` keeps the wording that doesn't fit a number ("for 2 events", "per plate"). Actual payments are recorded as `expenses` with `vendorId` set, and the vendor page shows their total. A wedding keeps at most 500 vendors.

**Vendor categories**, defined in code (`modules/vendors/schema.ts`): photography, videography, decoration, catering, bridal makeup, mehendi artist, venue, tent house, priest, music and DJ, invitations and printing, transport, other. Stored as `photography`, `videography`, `decoration`, `catering`, `bridal_makeup`, `mehendi_artist`, `venue`, `tent_house`, `priest`, `music_dj`, `invitations_printing`, `transport`, `other`.

### sharedVendors

The community vendor directory. Readable by every wedding, and holds business details only.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `name` | String | Yes | 1 to 120 characters |
| `category` | String | Yes | One of the vendor categories |
| `city` | String | Yes | 1 to 60 characters. Stored in title case so filters match |
| `phone` | String | No | Up to 20 characters, normalised like a guest's phone number |
| `mapsLink` | String | No | `https` Google Maps URL |
| `websiteLink` | String | No | `https` URL |
| `matchKey` | String | Yes | Internal. The lower-cased name and city with spacing removed. Unique, so two weddings publishing the same business at once make one entry. Never shown |
| `addedByWeddingId` | ObjectId | Yes | Refers to `weddings`. The wedding that published it first, and the only one whose edits refresh it. Moves to another sharing wedding if it stops sharing. Never shown to other weddings |
| `reportedByWeddingIds` | \[ObjectId\] | Yes | Internal. The weddings that reported the entry, one report each. At 3 the entry is hidden. Never shown |
| `useCount` | Int | Yes | Default `1`. Goes up when another wedding adds it to their list, used to sort the directory |
| `hidden` | Boolean | Yes | Default `false`. Set when 3 different weddings have reported the entry, or by the platform owner, to remove spam or wrong entries |

A shared entry holds business details only: never a quote, notes, contact person, email, payments or events, and nothing that identifies the wedding or its users in any response.

Publishing a vendor that matches an existing entry by phone number, or by name and city, links to that entry instead of creating a duplicate. When a wedding stops sharing, or deletes the vendor or the wedding, the entry is deleted only if no other wedding still shares it.

## Tasks, QR codes and photos

### tasks

One task in the wedding's task list.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `title` | String | Yes | 1 to 150 characters |
| `assigneeId` | ObjectId | Yes | Refers to `users`. Must have an active membership in this wedding |
| `dueDate` | String | Yes | `YYYY-MM-DD` |
| `eventId` | ObjectId | No | Refers to `events` |
| `status` | String | Yes | `todo` or `done`. Default `todo` |
| `note` | String | No | Up to 1,000 characters |
| `completedAt` | Date | No | Set when the status becomes `done`, cleared if set back to `todo` |
| `completedBy` | ObjectId | No | Refers to `users` |
| `createdBy` | ObjectId | Yes | Refers to `users` |

**Overdue** isn't stored. A task is overdue when `status` is `todo` and `dueDate` is before today's date in India Standard Time. Working it out at query time means it can never go stale.

### qrCodes

One QR code that opens the photo upload page. Every wedding has one whole-wedding code and every event one code of its own.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `eventId` | ObjectId | No | Refers to `events`. Empty for the whole-wedding code |
| `label` | String | Yes | 1 to 80 characters, such as "Reception" or "Whole wedding". Set when the code is made; the API shows the event's current name |
| `tokenHash` | String | Yes | SHA-256 hex, unique. `select: false` |
| `tokenEnc` | String | Yes | The token, encrypted with `TOKEN_ENCRYPTION_KEY`. `select: false` |
| `uploadsEnabled` | Boolean | Yes | Default `true`. The API calls it `uploadsOpen` |

**Unique index** on `{ weddingId, eventId }`: a missing `eventId` is indexed as empty, so a wedding can have only one whole-wedding code and only one per event, even when two requests create them together. The token is 32 random bytes (43 URL-safe characters), never derived from an id.

One whole-wedding code is created with the wedding, and one with each event. Weddings and events from before Phase 8 get theirs the first time `GET /api/qr-codes` runs (an upsert, so it can't make a second). Regenerating a code replaces `tokenHash` and `tokenEnc`, so printed copies of the old one stop working (a later step).

**The plain token** is also stored as `tokenEnc` (String, required), encrypted with `TOKEN_ENCRYPTION_KEY`. The QR image and the `uploadUrl` are drawn on request from the decrypted token, so members can copy or download it again at any time.

### photos

One uploaded photo. The images are two `files` records (the picture and a small thumbnail); this document ties them to the wedding, the event and the code.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `eventId` | ObjectId | No | Refers to `events`. The event the guest chose, or the event of the code. Empty for whole-wedding uploads that chose none |
| `qrCodeId` | ObjectId | Yes | Refers to `qrCodes`. The code it was uploaded through, kept even if that code is later deleted |
| `publicKey` | String | Yes | 24 random URL-safe characters, unique. Used in the public gallery's image addresses; never derived from an id |
| `fileId` | ObjectId | Yes | Refers to `files` (purpose `photo`). Unique |
| `thumbFileId` | ObjectId | Yes | Refers to `files` (purpose `photo-thumb`). Unique |
| `width`, `height` | Int | Yes | Pixels of the stored image, 1 to 10,000, so the gallery can lay out before images load |
| `uploaderName` | String | No | Up to 60 characters of plain text typed by the guest: trimmed, control and direction-override characters removed, no HTML, no web address |
| `hidden` | Boolean | Yes | Default `false`. Hidden photos never reach any public route |
| `createdAt` | Date | Yes | Set by the server |

No IP address or browser details are stored. Sizes are on the two `files` records, so the wedding's storage counter has one source. The two files' object keys are `<prefix>/weddings/<weddingId>/photos/<fileId>.jpg`.

### files

One uploaded file (a receipt now, photos later) and where it is in the upload. The bytes live in storage; this document tracks them.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `weddingId` | ObjectId | Yes | Refers to `weddings` |
| `purpose` | String | Yes | `receipt`, `cover` (the website's cover photo), `photo` (a guest's image) or `photo-thumb` (its thumbnail) |
| `objectKey` | String | Yes | Unique. `<prefix>/weddings/<weddingId>/receipts/<fileId>.<ext>`. The extension comes from `contentType`, never from the file name |
| `contentType` | String | Yes | `image/jpeg`, `image/png` or `image/webp` for a receipt |
| `sizeBytes` | Int | Yes | The declared size at first, replaced by the size storage reports when the upload is confirmed. 1 byte to 5 MB |
| `status` | String | Yes | `pending` (link issued, not yet confirmed) or `ready` |
| `uploadedBy` | ObjectId | Receipt and cover only | Refers to `users`. Missing for a photo uploaded by a guest |
| `originalName` | String | No | For display only: cleaned of control characters and path parts, up to 120 characters. Never used in a key |
| `confirmedAt` | Date | No | Set when the status becomes `ready` |
| `attachedAt` | Date | No | Set when an expense takes the file, in the same transaction. An attached file belongs to one expense and can only be deleted through it |
| `deleteFailedAt` | Date | No | Set when a delete of the file starts. A file with it can't be confirmed or downloaded. If the delete doesn't finish (storage refused), the cleanup retries it |
| `createdAt` | Date | Yes | Set by the server. Pending files older than 1 hour are removed by the cleanup |

A `files` document is created as `pending` when the upload link is issued, and counts against the storage cap from then on. The cap is checked before the record is created and again after, so a burst of requests can't pass it together. Confirming checks the object in storage and adds its size to `weddings.storageUsedBytes`. See "Cleaning up abandoned uploads" under Data lifecycle.

## System collections

### rateLimits

One document per counted action: a login attempt, an RSVP save, an upload request, or an email sent. Vercel keeps no memory between requests, so counts live here. Counting documents with one key inside a time window gives the rate.

| Field | Type | Req | Rules |
| --- | --- | --- | --- |
| `key` | String | Yes | What is being counted, in the form below |
| `expiresAt` | Date | Yes | When the record stops mattering. A TTL index deletes it after this time |

| Key | Counts | Limit | Window |
| --- | --- | --- | --- |
| `login:<email>` and `login:ip:<ip>` | Failed login attempts | 5 | 15 minutes |
| `signup:ip:<ip>` | Signups | 5 | 1 hour |
| `forgot:<email>` | Password reset requests | 3 | 1 hour |
| `rsvp:<guestId>` | RSVP saves | 20 | 1 hour |
| `upload-info:ip:<ip>` | Reads of the guest upload page's details | 60 | 1 minute |
| `upload-sign:ip:<ip>`, `upload-sign:code:<qrCodeId>`, `upload-sign:wedding:<weddingId>` | Requests for signed upload links by a guest | 15, 40, 300 | 10 minutes, 1 hour, 1 hour |
| `upload-confirm:ip:<ip>`, `upload-confirm:code:<qrCodeId>` | Photo confirmations by a guest | 30, 120 | 10 minutes, 1 hour |
| `upload-miss:ip:<ip>` | Upload-link lookups with an unknown or malformed token (only misses count) | 20 | 15 minutes |
| `photo-image:ip:<ip>` | Gallery image redirects (`/api/public/photos/:publicKey/thumb` and `/full`) | 600 | 1 minute |
| `upload-url:<userId>` | Upload links requested by a member through `/api/files/upload-url` | 30 | 1 hour |
| `slug-check:<userId>` | Website address checks (`GET /api/wedding/slug-available`) | 60 | 10 minutes |
| `site:ip:<ip>` | Reads of a public wedding website and its cover photo (found or not) | 120 | 1 minute |
| `test-email:<weddingId>` | Test emails sent from the Invitations page | 10 | 1 hour |
| `invite-miss:ip:<ip>` | Guest-link lookups with an unknown or regenerated token (only misses count) | 20 | 15 minutes |
| `email:daily` | Every email the app sends: invitations, reminders, member invites, password resets | `EMAIL_DAILY_CAP` (90 with SMTP, 450 with the Gmail fallback) | 24 hours |

**How a check works:**

1. Count documents with that `key` and `createdAt` inside the window.
2. If the count is at the limit, refuse the request with status 429 and a "Try again later" message.
3. Otherwise, do the action and insert one document with that `key`, with `expiresAt` at the end of the window.

The IP address comes from Vercel's `x-forwarded-for` header. Keys never hold passwords or tokens.

**Size:** at the daily cap, `email:daily` holds at most the cap small documents at a time, and the TTL index clears the rest. The whole collection stays at a few thousand documents.

## Indexes

Every index below is declared in its Mongoose schema and created when the app starts in development. In production, indexes are created once with a script, `npm run db:indexes`, so a deploy never rebuilds them by surprise. MongoDB's automatic `_id` index isn't listed.

| Collection | Index | Options | Serves |
| --- | --- | --- | --- |
| `users` | `{ email: 1 }` | unique | Login, signup duplicate check |
| `memberships` | `{ userId: 1 }` | unique, partial where `status` is `active` | One workspace per person; loading the session's wedding |
| `memberships` | `{ weddingId: 1, status: 1, role: 1 }` |  | Member list; counting active Admins |
| `memberInvites` | `{ tokenHash: 1 }` | unique | Accepting an invite |
| `memberInvites` | `{ email: 1, acceptedAt: 1 }` |  | Pending-invite check across weddings |
| `memberInvites` | `{ expiresAt: 1 }` | TTL, `expireAfterSeconds: 0` | Deleting expired invites |
| `passwordResets` | `{ tokenHash: 1 }` | unique | Using a reset link |
| `passwordResets` | `{ expiresAt: 1 }` | TTL, `expireAfterSeconds: 0` | Deleting expired resets |
| `weddings` | `{ slug: 1 }` | unique | Opening the wedding website |
| `events` | `{ weddingId: 1, date: 1, time: 1 }` |  | Events in order; upcoming events on the dashboard |
| `guests` | `{ weddingId: 1, name: 1, _id: 1 }` (name `weddingId_1_name_1__id_1_en`, collation `en` strength 2) |  | Guest list sorted by name, ignoring case. The collation must match the list query's, or MongoDB sorts in memory. A plain `{ weddingId, name }` index from before can be dropped |
| `guests` | `{ weddingId: 1, createdAt: -1, _id: -1 }` |  | Guest list, newest first |
| `guests` | `{ weddingId: 1, email: 1 }` | partial where `email` exists | Finding a guest with the same email (the duplicate warning) |
| `guests` | `{ weddingId: 1, eventIds: 1 }` |  | Guests invited to an event |
| `guests` | `{ inviteTokenHash: 1 }` | unique | Opening a guest's invitation link |
| `rsvps` | `{ guestId: 1, eventId: 1 }` | unique | Saving and reading a guest's answers |
| `rsvps` | `{ weddingId: 1, eventId: 1, attending: 1 }` |  | Headcounts and RSVP counts per event |
| `invitationSends` | `{ weddingId: 1, status: 1 }` |  | Finding sends to resume |
| `expenses` | `{ weddingId: 1, date: -1 }` |  | Expense log, newest first; total spent |
| `expenses` | `{ weddingId: 1, vendorId: 1 }` |  | Total paid to a vendor |
| `expenses` | `{ receiptFileId: 1 }` | unique, partial where `receiptFileId` exists | One expense per receipt |
| `gifts` | `{ weddingId: 1, createdAt: -1 }` |  | Gift list; totals |
| `vendors` | `{ weddingId: 1, category: 1, status: 1 }` |  | Vendor list by category and status |
| `vendors` | `{ weddingId: 1, sharedVendorId: 1 }` |  | "Already in my list" on the directory |
| `vendors` | `{ sharedVendorId: 1, sharedWithCommunity: 1 }` | partial where `sharedVendorId` exists | Whether another wedding still shares an entry |
| `sharedVendors` | `{ category: 1, city: 1, hidden: 1, useCount: -1 }` |  | Browsing the directory, most used first |
| `sharedVendors` | `{ hidden: 1, useCount: -1, _id: -1 }` |  | Browsing every category or city at once |
| `sharedVendors` | `{ phone: 1 }` | partial where `phone` exists | Duplicate check when publishing |
| `sharedVendors` | `{ matchKey: 1 }` | unique | Duplicate check by name and city; stops two entries for one business |
| `tasks` | `{ weddingId: 1, status: 1, dueDate: 1 }` |  | Task summary, overdue tasks, task list |
| `tasks` | `{ weddingId: 1, assigneeId: 1, status: 1 }` |  | My tasks |
| `qrCodes` | `{ tokenHash: 1 }` | unique | Opening the upload page |
| `qrCodes` | `{ weddingId: 1, eventId: 1 }` | unique | One whole-wedding code and one per event |
| `photos` | `{ weddingId: 1, createdAt: -1 }` |  | Admin list and the gallery, newest first |
| `photos` | `{ weddingId: 1, eventId: 1, createdAt: -1 }` |  | One event's photos, newest first |
| `photos` | `{ publicKey: 1 }` | unique | The public image addresses |
| `photos` | `{ fileId: 1 }`, `{ thumbFileId: 1 }` | unique | One photo per file; makes a repeated confirm safe |
| `files` | `{ weddingId: 1, _id: 1 }` |  | Every file query, always scoped to a wedding |
| `files` | `{ objectKey: 1 }` | unique | One record per object |
| `files` | `{ status: 1, createdAt: 1 }` |  | Finding abandoned pending uploads |
| `rateLimits` | `{ key: 1, createdAt: 1 }` |  | Counting actions in a window |
| `rateLimits` | `{ expiresAt: 1 }` | TTL, `expireAfterSeconds: 0` | Deleting old records |

The TTL deleter in MongoDB runs about once a minute, so an expired document can linger briefly. The app always checks `expiresAt` itself as well, and never relies on the deletion having happened.

## Main queries

Each query below runs inside a module's service, always with the member's `weddingId`. `today` is today's date in India Standard Time as `YYYY-MM-DD`.

### Dashboard

`GET /api/dashboard` runs these in parallel with `Promise.all`, so the page waits for the slowest one rather than all of them in turn:

| Card | Query | Index used |
| --- | --- | --- |
| Countdown | `weddings.findById(weddingId)` | `_id` |
| Upcoming events | `events.find({ weddingId, date: { $gte: today } }).sort({ date: 1, time: 1 }).limit(5)` | `events` by date |
| RSVP counts | The RSVP aggregation below | `rsvps` by event |
| Total spent | The total-spent aggregation below | `expenses` by date |
| Task summary and my tasks | The task aggregation (the same one `GET /api/tasks` uses for `summary` and `mine`) | `tasks` by status |
| Pending invites | `memberInvites.countDocuments({ weddingId, acceptedAt: null, expiresAt: { $gt: now } })`, Admins only | `memberInvites` |

### RSVP counts and headcount per event

```ts
rsvps.aggregate([
  { $match: { weddingId } },
  { $group: {
      _id: "$eventId",
      attending: { $sum: { $cond: ["$attending", 1, 0] } },
      declined:  { $sum: { $cond: ["$attending", 0, 1] } },
      headcount: { $sum: "$headcount" },
  } },
]);
```

**Invited** per event comes from `guests.countDocuments({ weddingId, eventIds: eventId })`. **Not replied** is invited minus attending minus declined. Headcount is the number used for catering.

### Total spent

```ts
expenses.aggregate([
  { $match: { weddingId } },
  { $group: { _id: null, totalPaise: { $sum: "$amountPaise" } } },
]);
```

The Money module's summary uses the same pipeline with `_id` set to `"$category"`, `"$eventId"` or `"$paidBy"` for the three breakdowns.

### Task summary

```ts
tasks.aggregate([
  { $match: { weddingId } },
  { $group: {
      _id: null,
      total:   { $sum: 1 },
      done:    { $sum: { $cond: [{ $eq: ["$status", "done"] }, 1, 0] } },
      overdue: { $sum: { $cond: [{ $and: [
        { $eq: ["$status", "todo"] }, { $lt: ["$dueDate", today] },
      ] }, 1, 0] } },
  } },
]);
```

**Pending** is total minus done. **My tasks** is `tasks.find({ weddingId, assigneeId: userId, status: "todo" }).sort({ dueDate: 1 })`.

### Guest's invitation page

1. `guests.findOne({ inviteTokenHash: sha256(token) })` finds the guest and their `weddingId`.
2. `events.find({ _id: { $in: guest.eventIds } }).sort({ date: 1, time: 1 })` loads only their events.
3. `rsvps.find({ guestId: guest._id })` loads their current answers.
4. On the first visit, `inviteOpenedAt` is set.

### Public gallery

`photos.find({ weddingId, hidden: false, eventId })` sorted by `createdAt` and `_id`, newest first, 24 at a time (48 at most). The next page uses the last photo's `createdAt` and `_id` as a cursor, which stays fast however many photos there are. The answer holds addresses of the form `/api/public/photos/<publicKey>/thumb`; each one redirects to a signed view link only when it is opened.

### Totals per vendor

```ts
expenses.aggregate([
  { $match: { weddingId, vendorId: { $ne: null } } },
  { $group: { _id: "$vendorId", paidPaise: { $sum: "$amountPaise" } } },
]);
```

The vendor list joins these totals in code, by `vendorId`.

## Data lifecycle and integrity

MongoDB doesn't enforce references between collections, so the app keeps them consistent itself. These rules say what happens to related data when something is deleted or changed.

### What a delete affects

| When this is deleted | The app also |
| --- | --- |
| A wedding | Deletes every stored object under `<prefix>/weddings/<weddingId>/` first (only when the wedding has files), then every document with its `weddingId` in every wedding collection (photos included), and sets its members' memberships to `removed`. Its contribution to `sharedVendors` is removed first: an entry it published is deleted unless another wedding still shares the same business (then it stays, and belongs to that wedding), and its reports are withdrawn |
| An event | Removes it from every `guests.eventIds` and `vendors.eventIds`, deletes its `rsvps`, clears `eventId` on its expenses, gifts and tasks, and deletes its QR code. Its photos are deleted with it, and their two files are marked for deletion in the same transaction (the storage cleanup removes the objects and lowers the counter). Its YouTube link is a field of the event, so it goes with it and the website stops showing the event |
| A guest | Deletes their `rsvps`, and clears `guestId` on their gifts. The gift's `giverName` stays |
| A vendor | Clears `vendorId` on its expenses and keeps the vendor's name on them in `vendorName`. The expenses themselves stay, since the money was spent. If the vendor was shared, its contribution to `sharedVendors` is removed as above |
| A photo | Deletes the full image and thumbnail from storage, and lowers `weddings.storageUsedBytes` |
| A file (a receipt, or an expense with one) | Deletes the object from storage, then its `files` document, and lowers `weddings.storageUsedBytes` if it was `ready`. If storage fails, the document stays marked for a retry |
| A cover photo (replaced or removed on the website settings) | Same as a file: `coverFileId` changes first, then the old object and its `files` document are deleted. An uploaded cover that is never set is removed by the cleanup after 24 hours |
| A member (set to `removed`) | Leaves their tasks assigned to them, so the task list shows a removed member who needs reassigning. Records they created keep `createdBy` |

Deleting an event shows a confirmation with what it touches, such as "Removes 120 RSVPs and 1 QR code".

### Transactions

Atlas clusters, the free one included, support multi-document transactions. The app uses them where two writes must succeed or fail together:

- **Accepting a member invite:** create or find the user, create the membership, and mark the invite accepted.
- **Changing or removing an Admin:** count active Admins and update the membership in one transaction, so two Admins demoting each other at once can't leave the wedding with none.
- **Deleting an event:** all the clean-up writes above.
- **Deleting a wedding:** the stored files are deleted first (the whole `<prefix>/weddings/<weddingId>/` folder, so objects with no record go too). If storage fails, the delete stops with `STORAGE_UNAVAILABLE` and nothing else is touched, so it can be retried. Then all database deletes run in one transaction. If that transaction fails, the wedding still exists with receipts that no longer open, and running the delete again finishes it.

Everything else is a single write and needs no transaction.

### Cleaning up abandoned uploads

A browser (or a guest's phone) can ask for an upload link and never finish. A guest's photo is two `pending` files, removed the same way after an hour. `cleanupStaleFiles` (run with `npm run storage:cleanup`) deletes every `pending` file older than 1 hour, object first and then the record, and retries any file marked `deleteFailedAt`. It also removes `ready` receipts that no expense has taken 24 hours after they were confirmed (a panel closed without saving), and `ready` cover photos that the website settings have not taken in that time. A receipt that an expense lets go of is marked `deleteFailedAt` in the same transaction as the expense change, so a delete that never ran is retried like any other. The browser does not delete a file whose upload is unfinished (storage might still write it after the record had gone); the 1-hour pending cleanup does. It claims each file before deleting it, so a file confirmed a moment earlier is left alone, and the wedding's counter is lowered only by the record actually removed. Pending files count against the cap until then. A deleted photo's two files are marked `deleteFailedAt` in the transaction that deletes the photo, so a removal that never ran is retried like any other; the service also removes them right after the transaction (`sweepMarkedFiles`), so nothing waits for the scheduled cleanup.

### Keeping counters correct

`weddings.storageUsedBytes` is updated with `$inc` in the same step as each photo or receipt is added or removed. A script, `npm run db:recount-storage`, recalculates it from the `ready` `files` in case it ever drifts.

### Common mistakes to avoid

- **Aggregations don't convert IDs.** Mongoose turns string IDs into ObjectIds in `find`, but not in `aggregate`. Pass `new Types.ObjectId(weddingId)` in every `$match`.
- **Never return internal fields.** `passwordHash`, `tokenHash`, `inviteTokenEnc` and `tokenEnc` are set to `select: false` in the schema, so they only load when a query asks for them by name.
- **Use `lean()` for reads.** List pages read plain objects with `.lean()`, which is faster and uses less memory than full Mongoose documents.

### Environments and changes to the schema

- **Development and production use separate databases**, `mmm_dev` and `mmm_prod`, with separate database users. The development user can't reach production.
- **Seed data:** `npm run db:seed` fills the development database with one sample wedding, 5 events, 60 guests, RSVPs, expenses, gifts, vendors, tasks and sample photos.
- **Schema changes:** a new optional field needs nothing, because old documents simply don't have it. A change that renames, removes or reshapes a field gets a script in `scripts/migrations/`, numbered and dated, run once against production after a backup.
- **Backups:** a weekly `mongodump` of production, kept for 4 weeks. Restore it into `mmm_dev` once a month to check it works.
