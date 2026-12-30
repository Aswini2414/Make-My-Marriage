# Make My Marriage — System Design (v1)

Oct 19, 2026 · @Leela Manikanta Cheekatla

## Overview

This document describes how version 1 of Make My Marriage is built. It turns the requirements in the PRD into an architecture, a data model, an API and the key technical flows. It's written for one developer building alone on free-tier services.

### Design decisions

| Area | Decision | Why |
| --- | --- | --- |
| Architecture | One Next.js app (App Router), a monolith | One codebase, one deploy, one language. Next.js route handlers replace a separate Express server. |
| Language | TypeScript throughout | Catches mistakes early when building alone. |
| UI | Tailwind CSS with our own components, no component library | Full control and fewer dependencies. |
| Database | MongoDB Atlas, with Mongoose | Managed cluster, flexible documents, free tier. |
| Validation | Zod on every form and API input | One schema checks both the browser and the server. |
| Login | Our own email and password login with JWT, no auth library | Simple, and fully understood. |
| Photos and receipts | S3-compatible private storage (Backblaze B2), private bucket | 10 GB free storage and a free download allowance, which suits a busy gallery. Any S3-compatible provider can replace it by changing the `B2_*` variables. |
| Email | Any SMTP provider through Nodemailer: Resend from our own domain (makemymarriage.cyou) in production; Gmail with an App Password still works as a fallback | Resend's free plan allows about 100 emails a day and about 3,000 a month. Gmail allows about 500 a day. One shared daily cap (`EMAIL_DAILY_CAP`) stays below the provider's limit. |
| Hosting | Vercel free plan | Built for Next.js, no server to manage. |
| Organisation | Code grouped by module | Each module's pages, API and models live together. |

### What's not in this design

- No microservices, message queues or separate backend server.
- No custom domain in v1. The app runs on a `vercel.app` address, and a domain can be added later without code changes.
- No real-time features such as live chat or push notifications.

## Architecture

The whole product is one Next.js app. Pages and the API live in the same codebase and deploy together to Vercel. The app talks to three outside services: MongoDB Atlas for data, an SMTP email provider (Resend), and S3-compatible private storage (Backblaze B2) for files.

&#91;embedded content: system architecture · 1 app, 3 services\]

The admin Photos page (`/photos`, `components/photos/`) is a client view over the member photo and QR APIs. The printable QR card is drawn in the browser (canvas, loaded only on click) and saved as a PNG or an A5 PDF.

Photos are the one exception to everything going through the app. They upload straight from the browser to the storage bucket, because Vercel limits a single request to about 4.5 MB and phone photos are often larger.

### Parts of the app

| Part | What it does |
| --- | --- |
| Pages and UI | React pages for the dashboard and every module, the public wedding website, the guest invitation and RSVP page, and the QR upload page |
| Route handlers | The API, under `/api`, grouped by module. Each handler validates input with Zod, checks access, then reads or writes data |
| Shared library | Code every module uses: database connection, Mongoose models, JWT and password helpers, access checks, and the storage and email clients |
| Proxy (formerly middleware) | Runs before every request to logged-in pages, and sends anyone without a valid session to the login page. Also runs on `/`, sending anyone with a valid session to the dashboard |

### How a request flows

1. A member clicks something in the dashboard, for example "Add expense".
2. The browser sends the request to a route handler, with the session cookie attached.
3. The handler reads the JWT from the cookie and finds the member's wedding and role.
4. It validates the input with Zod and rejects anything malformed.
5. It reads or writes MongoDB, always filtered by that member's `weddingId`.
6. It returns JSON, and the page updates.

### Rendering

| Page | How it renders | Why |
| --- | --- | --- |
| Landing page (`/`) | Static, rebuilt once a day | Visitors who aren't logged in. It explains the product and links to sign-up and login |
| Wedding website | On the server, for every request | Loads fast and shows a proper link preview when shared. Marked `noindex` so search engines skip it. The only browser script of ours is the live-stream play button |
| Guest invitation and RSVP page | On the server, using the token in the link | No login needed, and the guest sees only their own events |
| QR upload page | On the server for the shell, then in the browser for uploads | Uploading and compressing happen in the browser |
| Dashboard and modules | In the browser, behind login | Interactive pages with forms, filters and tables |

## Project structure

Routes live in `app/`, as Next.js requires. Everything else is grouped by module in `modules/`, so each module's models, validation and logic sit together.

```
make-my-marriage/
├── app/
│   ├── (marketing)/            landing page at /, for visitors who aren't logged in
│   ├── (auth)/                 login, signup, forgot and reset password, accept invite
│   ├── (dashboard)/            logged-in area, protected by middleware
│   │   ├── dashboard/
│   │   ├── events/
│   │   ├── guests/
│   │   ├── invitations/
│   │   ├── money/
│   │   ├── vendors/
│   │   ├── tasks/
│   │   ├── website/            website settings
│   │   ├── photos/
│   │   └── members/
│   ├── w/[slug]/               public wedding website
│   ├── i/[token]/              guest invitation and RSVP page
│   ├── u/[token]/              QR photo upload page
│   └── api/                    route handlers, one folder per module
├── modules/
│   ├── auth/                   password hashing, JWT, session helpers
│   ├── members/
│   ├── weddings/
│   ├── events/
│   ├── guests/
│   ├── invitations/            email templates, batch sending
│   ├── money/                  expenses, gifts
│   ├── vendors/
│   ├── tasks/
│   └── photos/
│       ├── model.ts            Mongoose schema
│       ├── schema.ts           Zod schemas
│       └── service.ts          business logic used by route handlers
├── components/                 our own UI components, built with Tailwind
├── lib/
│   ├── db.ts                   cached MongoDB connection
│   ├── access.ts               membership and Admin checks
│   ├── storage.ts              signed upload and download URLs, head and delete (S3-compatible storage)
│   ├── mailer.ts               Nodemailer with any SMTP provider (settings in lib/env.ts), pacing and the daily cap
│   └── tokens.ts               random tokens for invites, RSVP, QR
├── proxy.ts                    redirects to login without a valid session (Next.js 16 name for middleware.ts)
└── .env.local                  secrets, never committed
```

Each module folder has the same three files as `photos/`: `model.ts`, `schema.ts` and `service.ts`. Route handlers stay thin. They parse the request, call `access.ts`, then call the module's service.

### Our own components

The `components/` folder holds a small set of reusable pieces, styled with Tailwind:

- Button, Input, Select, Textarea, Checkbox
- Modal, ConfirmDialog, Toast
- Table with sorting and an empty state
- Card, Badge, Tabs
- FileDrop for uploads
- PageHeader and Sidebar for the dashboard layout

## Data model

MongoDB stores everything except files. Every collection except `users`, `passwordResets`, `sharedVendors` and `rateLimits` carries a `weddingId`, and every query on those collections filters by it.

### Rules for all collections

- **Money is stored in paise as whole numbers.** ₹80,000 is stored as `8000000`. This avoids rounding errors from decimals, and the UI formats it back to rupees.
- **Every document has `createdAt` and `updatedAt`**, through Mongoose timestamps.
- **Files are never stored in MongoDB.** A document keeps only the object key, such as `<prefix>/weddings/<weddingId>/photos/<photoId>.jpg`. The prefix is `STORAGE_KEY_PREFIX`, which defaults to `local` outside production and `prod` in production, so local and production objects never mix in a shared bucket. Every key is scoped by `weddingId`.
- **Tokens are stored as hashes.** Invite, RSVP, QR and password-reset tokens are random strings sent in links. MongoDB keeps their SHA-256 hash for lookup. Guest invitation and QR tokens are also kept encrypted, so they can be re-sent or re-printed. A database leak alone doesn't expose working links.

### Collections

| Collection | Key fields | Notes |
| --- | --- | --- |
| `users` | name, email, passwordHash | Email is unique and stored lowercase |
| `weddings` | brideName, groomName, weddingDate, coverFileId, coverFocusX, coverFocusY, coverZoom, coverFit, slug, theme, websitePublished, galleryEnabled, customEventTypes, createdBy | `slug` is unique, for example `priya-weds-ravi` |
| `memberships` | weddingId, userId, role (admin or manager), status (active or removed), invitedBy | Links a user to their one wedding |
| `memberInvites` | weddingId, email, role, tokenHash, expiresAt, acceptedAt | Pending invites to join as Admin or Manager |
| `events` | weddingId, name, type, date, time, venueName, address, mapLink, dressCode, notes, youtubeLink | `date` and `time` are kept separate, matching the form |
| `guests` | weddingId, name, phone, email, relation, household, eventIds, inviteTokenHash | One personal invitation link per guest |
| `rsvps` | weddingId, guestId, eventId, attending, headcount, respondedAt | One document per guest per event |
| `invitationSends` | weddingId, kind (invite or reminder), eventIds, guestIds, sentCount, failedGuestIds, status, startedBy | Tracks batched sending and progress |
| `expenses` | weddingId, amountPaise, date, category, eventId, vendorId, vendorName, paidBy, mode, note, receiptFileId | `eventId` and `vendorId` are optional; `vendorName` is the copy kept when the vendor is deleted |
| `gifts` | weddingId, giverName, guestId, cashPaise, itemDescription, eventId, returnGift, returnGiftDone, note | Either cash or an item, or both |
| `vendors` | weddingId, name, category, city, contactPerson, phone, email, mapsLink, websiteLink, status, quotePaise, quoteNote, notes, eventIds, sharedWithCommunity, sharedVendorId | Private to the wedding |
| `sharedVendors` | name, category, city, phone, mapsLink, websiteLink, useCount, hidden, matchKey, addedByWeddingId, reportedByWeddingIds | The community directory. Business details only, no `weddingId` filter on reads. The last three fields are internal and never returned |
| `tasks` | weddingId, title, assigneeId, dueDate, eventId, status (todo or done), note, completedAt |  |
| `qrCodes` | weddingId, eventId, label, tokenHash, tokenEnc, uploadsEnabled | `eventId` is empty for the whole-wedding QR code. One whole-wedding code and one per event (unique on weddingId and eventId) |
| `photos` | weddingId, eventId, qrCodeId, publicKey, fileId, thumbFileId, width, height, uploaderName, hidden | The images are two `files` records (`photo` and `photo-thumb`), so storage use per wedding has one source |
| `passwordResets` | userId, tokenHash, expiresAt, usedAt | Expires after 1 hour |

### Indexes

| Collection | Index | Purpose |
| --- | --- | --- |
| `users` | `email`, unique | Login lookup, no duplicate accounts |
| `weddings` | `slug`, unique | Website address lookup |
| `memberships` | `userId`, unique where status is active | Enforces one workspace per person at the database level. Pending invites live in `memberInvites` and are checked in code |
| `memberships` | `weddingId, role` | Member list and the at-least-one-Admin check |
| `guests` | `weddingId, name`; `inviteTokenHash`, unique | Guest list; invitation link lookup |
| `rsvps` | `guestId, eventId`, unique; `weddingId, eventId` | One answer per guest per event; headcounts |
| `expenses` | `weddingId, date` | Expense log in date order, total spent |
| `tasks` | `weddingId, status, dueDate`; `assigneeId` | Task summary, overdue list, My tasks |
| `photos` | `weddingId, createdAt`; `weddingId, eventId, createdAt`; `publicKey` (unique); `fileId`, `thumbFileId` (unique) | Admin list, gallery by event, public image addresses |
| `sharedVendors` | `category, city` | Directory browsing |
| `memberInvites`, `passwordResets` | `tokenHash`, unique; `expiresAt` with a TTL | Link lookup; MongoDB deletes expired documents automatically |

## API design

All routes live under `/api` as Next.js route handlers and return JSON. The wedding is never passed in the URL for logged-in routes. It comes from the member's session, so one wedding can't reach another's data by changing an ID.

**Access levels:**

- **Public** needs nothing.
- **User** needs a valid session, with or without a wedding.
- **Token** needs a valid invitation or QR token in the URL.
- **Member** needs an active Admin or Manager.
- **Admin** needs an active Admin.

**Errors** use one shape: `{ "error": { "code": "VALIDATION_FAILED", "message": "…", "fields": {…} } }`, with status 400 for bad input, 401 for not logged in, 403 for not allowed, 404 for not found and 409 for conflicts like a duplicate email.

### Auth and members

| Method | Route | Access | Does |
| --- | --- | --- | --- |
| POST | `/api/auth/signup` | Public | Create an account |
| POST | `/api/auth/login` | Public | Check password, set the session cookie |
| POST | `/api/auth/logout` | User | Clear the session cookie |
| GET | `/api/auth/me` | User | Current user, wedding and role |
| POST | `/api/auth/forgot-password` | Public | Email a reset link. Always answers the same way, so it doesn't reveal which emails exist |
| POST | `/api/auth/reset-password` | Public | Set a new password with a reset token |
| POST | `/api/weddings` | Logged in, no wedding | Create a workspace and become its first Admin |
| GET, PATCH | `/api/wedding` | Member | Read or update wedding details |
| DELETE | `/api/wedding` | Admin | Delete the workspace and all its data |
| GET | `/api/members` | Member | Member list |
| POST | `/api/members/invites` | Admin | Invite by name, email and role |
| POST | `/api/members/accept` | Public | Accept an invite with its token and set a password |
| PATCH | `/api/members/:id` | Admin | Change role |
| DELETE | `/api/members/:id` | Admin | Remove a member |
| POST | `/api/members/leave` | Member | Leave the workspace |

### Wedding modules

Each of these modules has the usual list, create, read, update and delete routes, all with **Member** access:

| Module | Routes | Extra routes |
| --- | --- | --- |
| Events | `/api/events`, `/api/events/:id` | `POST /api/events/types` adds a custom event type |
| Guests | `/api/guests`, `/api/guests/:id` | `POST /api/guests/import` checks and saves a CSV or Excel upload |
| Expenses | `/api/expenses`, `/api/expenses/:id` | `GET /api/expenses/summary`, `GET /api/expenses/export` |
| Gifts | `/api/gifts`, `/api/gifts/:id` | `GET /api/gifts/summary`, `GET /api/gifts/export` |
| Vendors | `/api/vendors`, `/api/vendors/:id` | `POST /api/vendors/:id/share` publishes to the directory; `GET /api/vendors/summary`, `/options`, `/maps-search-link`, `/export` |
| Shared vendors | `GET /api/shared-vendors` | Filter by `category` and `city`; `POST /api/shared-vendors/:id/add` copies one, `POST /api/shared-vendors/:id/report` reports one |
| Tasks | `/api/tasks`, `/api/tasks/:id` | `POST /api/tasks/:id/done`, `POST /api/tasks/:id/reopen` |
| Dashboard | `GET /api/dashboard` | One call returns countdown, upcoming events, RSVP counts, total spent, task summary and pending invites |

### Invitations, photos and files

| Method | Route | Access | Does |
| --- | --- | --- | --- |
| POST | `/api/invitations/sends` | Member | Start a send for chosen guests and events, invites or reminders |
| POST | `/api/invitations/sends/:id/next` | Member | Send the next batch of a send in progress |
| GET | `/api/invitations/sends/:id` | Member | Progress, such as 250 of 400 sent |
| GET | `/api/qr-codes` | Member | The whole-wedding code and one per event, with photo counts and storage used (made on first read if missing). Create, regenerate, image and delete come later |
| PATCH | `/api/qr-codes/:id` | Member | Turn uploads on or off (`uploadsOpen`) |
| GET | `/api/photos/:id/download` | Member | A signed download link and file name for one photo (10 minutes) |
| GET | `/api/photos` | Member | Photos, including hidden ones, newest first, with signed thumbnail and full links (10 minutes) |
| PATCH, DELETE | `/api/photos/:id` | Member | Hide, show or delete a photo |
| POST | `/api/photos/bulk` | Member | Hide, show or delete up to 200 photos, all or nothing |
| GET | `/api/photos/export-list` | Member | Signed links for every photo in pages of 100. The browser downloads them and builds the zip, so no request runs too long |
| POST | `/api/files/upload-url` | Admin, Manager | Signed upload URL for a receipt, and a pending `files` record |
| POST | `/api/files/:id/confirm` | Admin, Manager | Checks the upload in storage and marks the file ready |
| GET | `/api/files/:id/download-url` | Admin, Manager | Signed view link for a ready file |
| DELETE | `/api/files/:id` | Admin, Manager | Deletes the object and the record |

### Guest-facing routes

| Method | Route | Access | Does |
| --- | --- | --- | --- |
| GET | `/api/public/invite/:token` | Token | The guest's invitation and events |
| POST | `/api/public/invite/:token/rsvp` | Token | Save RSVP answers per event |
| GET | `/api/public/upload/:token` | Token | What the upload page needs: names, the event or the event list, whether uploads are on, limits, whether a gallery link exists |
| POST | `/api/public/upload/:token/sign` | Token | Signed upload URLs (image and thumbnail) for up to 50 photos |
| POST | `/api/public/upload/:token/confirm` | Token | Check the uploaded objects and save the photos. Safe to repeat |
| GET | `/api/public/w/:slug` | Public | Website content: names, date, theme, cover framing, events with venue, dress code, map and live-stream embed |
| GET | `/api/public/w/:slug/cover` | Public | The cover photo, streamed from private storage |
| GET | `/api/public/w/:slug/photos` | Public | Gallery photos (never hidden ones) with image addresses, if the website is published and the gallery is on |
| GET | `/api/public/photos/:publicKey/thumb`, `/full` | Public | Redirect to a short-lived signed view link |

## Authentication and access control

Login is built in-house with no auth library: bcrypt for passwords and a signed JWT for the session.

### Passwords

- Hashed with **bcrypt** at cost 12, using the pure-JavaScript `bcryptjs` package to avoid native builds on Windows and Vercel. Plain passwords are never stored or logged.
- At least 8 characters, checked by Zod on both the form and the server.
- Login answers "Email or password is incorrect" for both a wrong email and a wrong password, so it doesn't reveal which accounts exist.
- Login, signup and forgot-password are rate-limited per email and IP, for example 5 tries in 15 minutes, to slow down password guessing.

### Sessions

- On login, the server signs a **JWT** with `jose` (works in both middleware and route handlers) and a secret from the environment.
- The JWT holds only `userId` and an expiry of 7 days. Role and wedding are looked up fresh on each request, so a removed member loses access immediately.
- It's stored in a cookie set as `httpOnly`, `secure`, `sameSite=lax` and `path=/`. Browser scripts can't read it.
- Logout clears the cookie. There are no refresh tokens in v1. After 7 days, the member logs in again.
- Resetting or changing the password ends every other session: `users.passwordChangedAt` is set, and a token issued before it is refused with 401. The person who changed the password gets a new cookie and stays logged in.

### Access checks

Every logged-in route handler starts with one helper from `lib/access.ts`:

```ts
const { user, membership } = await requireMember(req);          // any active member
const { user, membership } = await requireMember(req, "admin"); // Admins only
```

`requireMember` does three things:

1. Verifies the JWT from the cookie, or answers 401.
2. Loads the member's active membership, or answers 403.
3. If a role is required, checks it, or answers 403.

Every database query then filters by `membership.weddingId`. A small wrapper in each module's service takes `weddingId` as its first argument, so a query without it can't be written by accident.

### Member rules enforced on the server

| Rule | Where it's enforced |
| --- | --- |
| One workspace per person | Partial unique index on `memberships.userId`, plus a check before sending an invite |
| At least one Admin | Before demoting or removing an Admin, or an Admin leaving, count the active Admins and refuse if it would drop to zero |
| Workspace creator can't be removed | `weddings.createdBy` is checked before removing a member |
| Only Admins manage members | `requireMember(req, "admin")` on every members route except list, leave and accept (accept is public, using the invite token) |

### Guest tokens

- Invitation and QR tokens are 32 random bytes from Node's `crypto`, encoded as a URL-safe string.
- MongoDB stores the SHA-256 hash for lookup, plus an encrypted copy so reminder emails and QR images can reuse the same token. A lookup hashes the token from the URL and finds the match.
- An invitation token only reaches that guest's own invitation, events and RSVP. A QR token only reaches the upload routes for its wedding and event.
- An Admin or Manager can regenerate a guest's link or a QR code if it's shared too widely. The old token stops working at once.

### Member invites and password reset

- Both use the same token pattern, with an expiry: 7 days for invites, 1 hour for password reset.
- A token can be used once. `acceptedAt` or `usedAt` is set on use.
- Accepting an invite creates the user (or links an existing user with no workspace), creates the membership as active, and logs them in.

## Key flows

### Sending invitations in batches

The email provider allows only so many emails a day (Resend's free plan about 100, Gmail about 500) and a few a second, and a single Vercel request can't run for long. So the browser drives the sending in small batches, and the server records progress after each one.

1. A member picks the guests, the events, and invite or reminder, then clicks **Send**.
2. `POST /api/invitations/sends` creates an `invitationSends` record listing every guest to email, with status `in_progress`.
3. The browser calls `POST /api/invitations/sends/:id/next` in a loop. Each call sends the next **20 emails** through Nodemailer, records who succeeded or failed, and returns the progress.
4. The page shows a progress bar, such as "250 of 400 sent".
5. Before each batch, the server counts emails sent by this app in the last 24 hours. At `EMAIL_DAILY_CAP` (90 with Resend's free plan, 450 with Gmail: always below the provider's limit), it stops and sets the status to `paused_daily_limit`. The page says "Daily limit reached. Resume tomorrow."
6. If the member closes the tab, the send just pauses. Opening Invitations shows a **Resume** button for any send in progress.
7. Failed addresses are listed at the end with a **Retry failed** button.

Each email is built from one English template. It includes the couple's names, the events the guest is invited to with date, time, venue and map link, the wedding website link, and the guest's personal invitation link.

### Guest RSVP

1. The guest opens their personal link, `/i/<token>`.
2. The server hashes the token, finds the guest, and renders their invitation with only the events they're invited to.
3. For each event, the guest picks attending or not, and how many people are coming.
4. `POST /api/public/invite/:token/rsvp` validates the answers and saves one `rsvps` document per event, replacing any earlier answer.
5. After the RSVP cut-off date the form becomes read-only, showing the guest's last answers.
6. Headcounts per event are a sum over `rsvps`, used by the dashboard and the guest list.

### Photo upload by QR code

1. The guest scans the QR code and opens `/u/<token>`. The server checks the token and that uploads are on, then shows the upload page with an optional name field.
2. The guest picks up to 50 photos. In the browser, `lib/image-compress.ts` makes two versions of each: a full image at about 2000px wide and under 2 MB, and a thumbnail at about 400px wide.
3. The browser calls `POST /api/public/upload/:token/sign` with the number of photos (and, for the whole-wedding code, the chosen event). The server checks the code, that uploads are on, the rate limits and the wedding's storage cap (counted from stored and pending files), records two `pending` `files` for each photo (`photo` and `photo-thumb`, JPEG only) and returns two **signed upload URLs** per photo, valid for 5 minutes, with an opaque `ticket` per photo. The ticket is the guest's receipt for the pair: it is encrypted with the token key, valid for 1 hour and only for this code, so the guest never sees a file id or an object key.
4. The browser uploads each file straight to storage with a `PUT` to its signed URL, showing progress per photo. Signed URLs can't limit a file's size, so sizes are enforced at the next step.
5. The browser calls `POST /api/public/upload/:token/confirm` with the tickets, the sizes in pixels and the optional name. For each photo the server checks both objects with a `HEAD` (they exist, the image is at most 5 MB, the thumbnail at most 150 KB, both `image/jpeg`), reads their first bytes to see a JPEG signature, and then, in one transaction, marks both files `ready` and attached, adds their sizes to the wedding's counter and saves the `photos` record with a random `publicKey`. A bad pair is marked for deletion. A repeated confirm finds the saved photo and answers success without counting it twice.
6. If gallery sharing is on, the photos appear on the wedding website straight away.

### Viewing photos

- The bucket is private. Nothing in it can be opened without a signed link.
- Members: the API returns each photo with **signed view URLs**, valid for 10 minutes.
- The public gallery: the API returns image addresses such as `/api/public/photos/<publicKey>/thumb`. Each one checks, on every request, that the photo is not hidden and that the website is published with the gallery on, then redirects to a signed view link valid for 1 minute (the redirect is not cached, so a hidden photo stops being reachable within a minute). Any failure is the same 404 as an unknown website. Unlike the cover photo this is a redirect, not a stream, because photos are large; the redirect shows the storage host and object key for those few minutes.
- The gallery loads thumbnails first and opens the full image when one is tapped.
- Hidden photos are never returned to the public gallery, only to members.

### Receipts in Money

1. While adding or editing an expense, the member picks a photo (or takes one on a phone). The browser shrinks it with `lib/image-compress.ts`: orientation applied, long edge at most 1600 px, re-encoded as JPEG (which drops the metadata), aiming under 500 KB. Phase 8 reuses this helper.
2. The browser calls `POST /api/files/upload-url` with `purpose: "receipt"`, the content type, the size and the file name. The server checks the type, size, the wedding's storage cap and a rate limit, saves a `pending` `files` record and returns a signed upload URL valid for 5 minutes.
3. The browser uploads straight to storage with `PUT`, then calls `POST /api/files/:id/confirm`. The server checks the object's size and type against what was declared and marks the file `ready`. A wrong object is deleted and the browser asks for a new link; the pending record is removed later by the cleanup.
4. Saving the expense sends the `receiptFileId`; the server marks the file attached in the same transaction. Replacing, removing or deleting the expense deletes the old file. Backblaze keeps old versions and a delete by name only hides a file, so `lib/storage.ts` deletes every version of the object by its version id.
5. Viewing the photo requests a fresh signed URL (`GET /api/files/:id/download-url`, valid 10 minutes) each time, so receipts are only ever visible to members.

### Adding a member

1. An Admin enters a name, email and role.
2. The server checks that the email isn't already active or invited in another workspace, then creates a `memberInvites` record.
3. Nodemailer emails the invite link, `/accept-invite?token=…`.
4. The person opens it, sets a password (or logs in, if they already have an account with no workspace), and lands on the dashboard as an active member.

## Infrastructure and operations

### Services and setup

| Service | Setup | Notes |
| --- | --- | --- |
| Vercel | Free plan, connected to the GitHub repo. Every push to `main` deploys; every pull request gets a preview link | Set the function region to Mumbai (`bom1`), close to the database |
| MongoDB Atlas | Free M0 cluster in the Mumbai region if offered, otherwise Singapore | Separate databases for development and production. Allow Vercel's access with a database user and password |
| Backblaze B2 (S3-compatible) | One private bucket (`make-my-marriage-prod`), shared by local and production through the key prefix | Separate application keys for local and production, each limited to that bucket. CORS allows `PUT` and `GET` from the app's own address and `http://localhost:3000` only. Steps in docs/deployment.md |
| Resend (email) | The domain `makemymarriage.cyou` verified with SPF, DKIM, a bounce MX record and a DMARC record, and a Sending access API key limited to that domain | Used only for sending, over SMTP. A separate key for production and for local. Steps in docs/deployment.md |
| Gmail (deprecated fallback) | A dedicated account with 2-step verification and an App Password | Used only when `SMTP_HOST` is not set. Never your personal Gmail |

### Environment variables

Kept in `.env.local` for development and in Vercel's project settings for production. Never committed to Git.

| Variable | Holds |
| --- | --- |
| `MONGODB_URI` | Atlas connection string |
| `JWT_SECRET` | Long random string for signing sessions |
| `TOKEN_ENCRYPTION_KEY` | 32-byte key for encrypting guest invitation and QR tokens |
| `APP_URL` | The app's base address, used in email links |
| `B2_BUCKET_NAME`, `B2_REGION`, `B2_ENDPOINT`, `B2_APPLICATION_KEY_ID`, `B2_APPLICATION_KEY` | Storage access. Server-side only, checked only when the files area is used |
| `STORAGE_KEY_PREFIX` | Optional first part of every object key. Default `local` outside production, `prod` in production |
| `STORAGE_WEDDING_CAP_BYTES` | Optional. Per-wedding storage cap in bytes. Default 5 GiB (5368709120) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM_ADDRESS` | The sending account (Resend: `smtp.resend.com`, `465`, `resend`, an API key, `invitations@makemymarriage.cyou`) |
| `EMAIL_FROM_NAME`, `EMAIL_REPLY_TO` | Optional From name and Reply-To address |
| `EMAIL_DAILY_CAP` | Daily send stop for every email the app sends, shared by all weddings. Default `90` with SMTP, `450` with Gmail. Keep it below the provider's own limit |
| `EMAIL_SENDS_PER_SECOND` | Optional, default `2` |
| `EMAIL_DEV_REDIRECT` | Development and tests only: every email goes to this one address. Ignored when `NODE_ENV` is `production` |
| `GMAIL_USER`, `GMAIL_APP_PASSWORD` | Deprecated fallback, used only when `SMTP_HOST` is not set |

### Cached database connection

`lib/db.ts` keeps one Mongoose connection on a global variable and reuses it on every request. Without this, each request on Vercel could open a new connection and quickly hit Atlas's connection limit.

### Security

- **Rate limiting** is stored in a small `rateLimits` collection with a TTL index, because Vercel doesn't keep memory between requests. It covers login, signup, forgot-password, RSVP and upload routes.
- **Cross-site request protection:** the session cookie is `sameSite=lax`, and every write request checks that the `Origin` header matches `APP_URL`.
- **Input** is validated by Zod on every route. Mongoose is set to `strictQuery` so unexpected fields are ignored.
- **Uploads** are limited to image types for photos and receipts, with size checks before signed URLs are issued.
- **Security headers** set in `next.config`: Content-Security-Policy, X-Frame-Options and Referrer-Policy.
- **The website page** (`app/w/[slug]`, components in `components/site/`) calls the website service directly (`modules/website/page-data.ts`). A member's `?preview=1` of their own unpublished site is decided there, from the session and membership. `GET /api/wedding/website/preview` returns the same data, scoped to the member's wedding and never cached by shared caches. `/og/wedding/<theme>` are images built at build time with no wedding data.
- **The cover photo's framing** is stored as three numbers (`coverFocusX`, `coverFocusY`, `coverZoom`), never as a cropped file, and one function (`modules/website/cover.ts`) turns them into CSS (`object-position` at the focus point, `transform: scale()` around the same point, so the photo always fills its frame). One component (`components/site/CoverImage.tsx`) draws every cover: the site's hero and the two previews in the adjuster on the Website page, so they cannot drift apart. The frame shapes come from the same file, per theme family: Traditional (Kalyanam, Jasmine) 16:9 on computers and 9:19 on phones, Modern (Studio, Blush) 7:6 and 1:1. The phone shape applies below 640 px wide (exact, the height follows the width); wider screens, tablets included, use the computer shape. On computers the hero's height cap (92% of the window) can make it a little shorter than the nominal shape. The Open Graph image is the unframed cover route.
- **Showing the whole photo.** `coverFit` (`fill` or `fit`, default `fill`) picks how the cover is drawn. In `fit` the three numbers are not used (but kept) and the whole photo is shown by layout, with no blur and no second image. `modules/website/coverLayout.ts` holds every constant and the maths, so the public hero and both adjuster previews cannot differ: a photo with width over height below 1.15 is `split` on computers (a framed card beside the names; the card has the photo's own shape, is at most 80% of the window height and never larger than the photo's own pixels), from 1.15 to 2.4 the hero is `clamped` to the photo's own shape, and a wider or narrower photo sits centred inside the clamped frame on the theme's colour; on phones the frame is the photo's own shape but never taller than 4:5, and the names follow below. The photo's size is not stored: the browser reads it when the image loads (`naturalWidth`, `naturalHeight`), and until then the hero holds a default frame. The photo is drawn by one `<img>` (`object-fit: scale-down`, high priority, alt text with the couple's names). The theme says which side the card is on (`photoSide`: left for Kalyanam and Jasmine, right for Studio and Blush) and its frame (`frame`: a thin antique-gold border with a small inner margin, or a hairline). Text is never on the photo: names and date use the theme's `text` and `muted` on the page colour, which pass 4.5:1. The dashboard previews render the same hero at a computer width and a phone width, scaled down. In `fill` the traditional hero keeps its overlay, with the wash under the text at 80% of the theme's text colour or more, so the light text passes 4.5:1 even over a white photo.
- **Themes, wording and languages.** `modules/website/themes.ts` is the only list of themes (nine: key, label, category, palette, fonts, layout, default symbol, ornaments and the shape the photo takes in Fill only); the Look card, the public renderer, the share image and the dev gallery all read it, and an unknown key is an error in development and tests and the default theme plus a log in production. Categories are traditional, floral, christian, modern and simple; the traditional layout draws kalyanam, jasmine, gopuram, mayuri, pushpa and grace, the modern layout draws studio, blush and linen. The arch, floral arch and church-window shapes clip the photo in Fill only; in Fit nothing clips it. Decorations are small inline SVG components (`components/site/art/`), `aria-hidden`, in the theme's colours, with no image files and no external requests. The optional wording (blessing line, hosts line, names in a regional language, symbol, countdown) is plain text checked by `modules/website/wording.ts` on the server and in the browser; every field is empty by default and renders nothing when empty. `modules/website/languages.ts` is the one table of the 13 regional languages (code, English and native name, script, Noto font family, direction, example names); the picker, the font loader and the renderer read it, and an unknown code is an error in development and tests and "no second line" plus a log in production. Fonts are local files (`assets/fonts/`), loaded with `display: swap` and a system fallback, and only the chosen language's font class is put on the page, so a visitor downloads that one font and none when no language is set; a blessing or hosts line containing that script uses the same font. Urdu is drawn right to left with isolated direction for the "&". The symbol is drawn once, above the names, never over the cover photo (in Fill, where the names sit on the photo, it sits in a strip above the photo), never as a pattern, in the footer or on a share image. The countdown counts days in Indian time to the first event (the wedding date when there are no events), shows "Today" on that day and hides after the last event. The link preview uses the names and the date only, never the blessing. `/dev/themes` (development only, 404 in production) draws every theme from a built-in sample in Fill, Fit, with and without a cover.
- **Celebration look (7I).** Every theme is drawn as bands: a hero band (the theme's gradient, its backdrop artwork, and a bordered panel that holds the names, date and wording), then section bands that alternate light, tinted, light, event cards in a grid (one column on phones, two from 768 px, three from 1024 px; an event with a live link spans two columns), the gallery when enabled, and a footer band that ends with "Made with Make My Marriage". The names always sit on a clean panel (no photo, Fit portrait, Fit landscape) or, in Fill, on the photo's own dark wash as before; decoration is never drawn over the photo or the names (absolutely positioned, `aria-hidden`, `pointer-events: none`, below the content). Arch, floral arch and window shapes clip the photo in Fill only; in Fit the photo sits in a plain frame and a dark-hero theme (Kalyanam, Gopuram, Mayuri, Studio) shows its hero colour around it. A theme is tokens in `modules/website/themes.ts`: hero gradient, bands, footer, card style, a medallion colour set per event kind, and a list of every text colour with the surface it is drawn on, so a test checks 4.5:1 for all of them in all nine themes and all four hero states. Bright decorative colours (marigold, gold, magenta, peach) are for ornaments and large marks only.
- **Theme artwork.** Each theme's artwork lives in `components/site/themes/<theme>/`, all original inline SVG, server-rendered; `loadThemeArt(theme)` imports only the active theme's module, and no client component imports a theme module, so a guest receives one theme's artwork and none of it is in the browser bundle. Shared pieces (petals, sparkles, flower clusters, event icons) are in `components/site/art/` and repeat through SVG `<use>`. A test renders each theme's artwork, gzips it and fails above 60 KB; `npm run build` runs it first. Under 768 px the side garlands and large corner pieces are hidden and the remaining pieces use a lighter form (CSS only, so hidden pieces still count toward the budget); decoration has no size of its own that can shift the layout.
- **Motion.** Petals, buds, sparkles and a slight garland sway use CSS `transform` and `opacity` only, defined only inside `@media (prefers-reduced-motion: no-preference)` (so under reduced motion every theme shows its static arrangement), at most 12 animated items per theme on computers and 6 on phones. A small client component pauses them while the tab is hidden. There is no animation loop. `/dev/themes?motion=off` switches them off to check the static look.
- **Event icons and the Studio monogram.** An event's icon comes from `eventIconKey(name)` in `modules/website/eventIcon.ts`: the lower-cased name is matched against keyword lists (haldi, mehendi, sangeet, wedding or muhurtham, reception, church) and anything else gets a neutral icon; the event type is not used. Studio's monogram (`modules/website/monogram.ts`) is the first letter of each name in a double gold ring; it is left out when either name has no letter.
- **The wedding website** sends `noindex` so search engines don't list it, and `robots.txt` also disallows `/w/`, `/i/` and `/u/`. The public routes return a fixed list of fields (no ids, no member, guest, money or vendor data). An unpublished address and an unknown one answer identically. The cover photo is streamed through `GET /api/public/w/:slug/cover`, not redirected, so no storage address, key or signed link is ever sent to a visitor; it is cached for 60 seconds, so an unpublish reaches everyone within a minute.
- **Secrets** live only in environment variables. Errors returned to the browser never include stack traces.
- **Deleting a wedding** removes all its documents and every stored object under `<prefix>/weddings/<weddingId>/`.

### Limits and free tiers

| Limit | Value | How the app stays within it |
| --- | --- | --- |
| Email sending | Resend free: about 100 a day, about 3,000 a month, and a low rate per second. Gmail: about 500 a day | The daily cap stays below the daily limit, sends are spaced to 2 a second, a rate-limit reply pauses the send, and batched sending resumes later. The monthly total is not counted |
| Vercel request body | About 4.5 MB | Files upload straight to storage, never through the app |
| Free storage | 10 GB across all weddings | Browser compression, and a per-wedding cap of 5 GiB (so two full weddings fit the free 10 GB), tracked through `weddings.storageUsedBytes` |
| Atlas free cluster | 512 MB | Only text data in MongoDB. Files stay in storage |

### Monitoring and backups

- Vercel's logs show every request and error. Each route logs failures with the route name and `weddingId`, never passwords or tokens.
- Export the production database weekly with `mongodump`, since the free cluster has no automatic backups.
- Stored objects aren't backed up separately in v1. Admins and Managers can download the full gallery as a zip after the wedding.

### Local development

1. Clone the repo, run `npm install`, and copy `.env.example` to `.env.local`.
2. Point `MONGODB_URI` at the development database and `STORAGE_KEY_PREFIX` at `local` (the default), so development objects stay apart from production's in the shared bucket.
3. Run `npm run dev` and open `localhost:3000`.
4. Add `localhost:3000` to the development bucket's CORS rules so uploads work locally.

A note on versions: the app is pinned to Next.js 16, where the `middleware.ts` file is called `proxy.ts`. Development and Vercel both run Node.js 24 LTS.
