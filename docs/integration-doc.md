# Integration Guide — Email Simulator

This tool is a local development simulator for **Email**. It lets your
application send email traffic to a local endpoint and inspect it in a browser
UI instead of hitting a real SendGrid account. It also gives AI tools / E2E
tests an instant query API to assert on what was sent (recipients, subject,
HTML layout).

- **Base URL (default):** `http://localhost:5029`
- **Hosted (shared dev instance):** `https://simulator-email.colbek.app`, which is wiped on every
  deploy or restart.
- **Auth:** none. It is a developer tool, so send it test data only.
- **Content type:** `application/json` for all `POST` bodies.
- **Storage:** in-memory. **All data is cleared when the app restarts.**
- **UI:** open the base URL in a browser. The email list is on top and the
  sandboxed HTML viewer below; the list polls every 3 seconds and a chime
  plays when a new email arrives.

> SMS simulation lives in the separate `TwillioSimulator` project
> (default `http://localhost:5030`).

---

## Feature: Email

Simulates outbound transactional email. Your app **sends** an email to the
simulator; it appears in the email list and its HTML body is rendered in a
sandboxed viewer. Email is **one-way** — there is no reply/callback.

The payload mirrors the backend's `SendEmailRequest`
(`To`, `Cc`, `Subject`, `BodyHtml`), plus an optional `from` for display.

### 1. Receive an email (your app → simulator)

```http
POST /api/email/receive
Content-Type: application/json

{
    "from": "bookings@w1salon.local",
    "to": "customer@example.com",
    "cc": ["manager@example.com"],
    "subject": "Your booking is confirmed",
    "bodyHtml": "<html><body><h1>Confirmed</h1><p>See you soon.</p></body></html>"
}
```

| Field | Type | Required | Notes |
|---|---|---|---|
| `from` | string | no | Sender shown in the list. Defaults to `noreply@w1salon.local` when blank. |
| `to` | string | no | Recipient address. |
| `cc` | string[] | no | CC addresses; stored comma-joined. |
| `subject` | string | yes | Shown in the list and viewer header. |
| `bodyHtml` | string | yes | Full HTML; rendered in a sandboxed `<iframe>` (scripts disabled, styles isolated). |

**Response `200 OK`**
```json
{ "emailId": "guid", "status": "received" }
```
**`400 Bad Request`** — `subject` or `bodyHtml` missing.

### 2. List received emails

Returns lightweight rows (no body), newest first.

```http
GET /api/email/list
```
```json
[
    {
        "id": "guid",
        "from": "bookings@w1salon.local",
        "subject": "Your booking is confirmed",
        "receivedAt": "2026-07-01T12:00:00Z"
    }
]
```

### 3. Get a single email (with body)

```http
GET /api/email/{id}
```
```json
{
    "id": "guid",
    "from": "bookings@w1salon.local",
    "to": "customer@example.com",
    "cc": "manager@example.com",
    "subject": "Your booking is confirmed",
    "bodyHtml": "<html>…</html>",
    "receivedAt": "2026-07-01T12:00:00Z"
}
```
**`404 Not Found`** — no email with that id.

### 4. Clear all emails

Deletes every stored email (used by the **Clear** button in the UI header).

```http
DELETE /api/email/clear
```
**Response `200 OK`** `{ "status": "cleared", "deleted": 5 }`

### End-to-end flow (Email)

```
Your App ──POST /api/email/receive──▶ Simulator ──list row ──▶ click ──▶ HTML viewer
```

---

## Quick reference

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/email/receive` | Deliver an email |
| GET | `/api/email/list` | List received emails |
| GET | `/api/email/{id}` | Full email incl. HTML body |
| DELETE | `/api/email/clear` | Delete all emails |

## Example integrations

**cURL — send an email**
```bash
curl -X POST http://localhost:5029/api/email/receive \
  -H "Content-Type: application/json" \
  -d '{"from":"noreply@w1salon.local","to":"me@example.com","subject":"Hi","bodyHtml":"<b>Hello</b>"}'
```

**C# — point a fake provider at the simulator**

Backends that already produce a `SendEmailRequest` (`To`/`Cc`/`Subject`/
`BodyHtml`) can add a provider that `POST`s that payload to
`/api/email/receive`. The JSON field names above match those DTOs directly,
so serialization needs no custom mapping.

```csharp
var http = new HttpClient { BaseAddress = new Uri("http://localhost:5029") };
await http.PostAsJsonAsync("/api/email/receive", new
{
    from = "noreply@w1salon.local",
    to = request.To,
    cc = request.Cc,
    subject = request.Subject,
    bodyHtml = request.BodyHtml
});
```
