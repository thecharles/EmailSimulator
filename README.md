# Email Simulator

A web-based email simulator built with ASP.NET Core MVC and TailwindCSS. Designed for local development and testing of email integrations without needing a real SendGrid account — send emails to a local endpoint, eyeball the rendered HTML in a browser, and let AI tools / E2E tests assert on what was sent via the query API.

Split out of the `TwillioSimulator` project (which now handles SMS only).

## Features

- Receive emails via REST API (`POST /api/email/receive`)
- List received emails and render the HTML body in a sandboxed viewer
- Query API for E2E tests / AI tools (`list`, `{id}`, `clear`)
- In-memory database (no setup required)
- No authentication required

## Requirements

- .NET 10 SDK
- Node.js (for TailwindCSS, only if rebuilding CSS)

## Getting Started

```bash
cd src/EmailSimulator
dotnet run --launch-profile http
```

The application will be available at `http://localhost:5029` — the port the W1Salon backend's `FakeEmailProvider` targets by default (overridable via its `FakeEmailUrl` config key).

To rebuild the TailwindCSS output (only needed after changing views/JS classes):

```bash
npm install
npm run css:build   # or css:watch
```

## API Endpoints

### Receive an email

```http
POST /api/email/receive
Content-Type: application/json

{
    "from": "bookings@w1salon.local",
    "to": "customer@example.com",
    "cc": ["manager@example.com"],
    "subject": "Your booking is confirmed",
    "bodyHtml": "<html><body><h1>Confirmed</h1></body></html>"
}
```

**Response:** `{ "emailId": "guid", "status": "received" }` · `400` if `subject` or `bodyHtml` missing. `from` defaults to `noreply@w1salon.local`.

### List received emails (newest first, no body)

```http
GET /api/email/list
```

**Response:** `[ { "id", "from", "subject", "receivedAt" } ]`

### Get a single email (with body)

```http
GET /api/email/{id}
```

**Response:** `{ "id", "from", "to", "cc", "subject", "bodyHtml", "receivedAt" }` · `404` if not found. `cc` is stored comma-joined.

### Clear all emails

```http
DELETE /api/email/clear
```

**Response:** `{ "status": "cleared", "deleted": N }`

## Project Structure

```
src/EmailSimulator/
├── Controllers/
│   ├── Api/
│   │   └── EmailApiController.cs
│   └── HomeController.cs
├── Data/
│   └── SimulatorDbContext.cs
├── DTOs/
│   ├── EmailDetailDto.cs
│   ├── EmailListItemDto.cs
│   └── EmailReceiveDto.cs
├── Models/
│   └── EmailMessage.cs
├── Services/
│   ├── EmailService.cs
│   └── IEmailService.cs
├── Views/
│   ├── Home/
│   │   └── Index.cshtml
│   └── Shared/
│       └── _Layout.cshtml
└── wwwroot/
    ├── css/
    └── js/
        └── site.js
```

## Notes

- Data is stored in-memory and will be lost when the application restarts
- The UI polls every 3 seconds; a chime plays when a new email arrives
- Email bodies render inside a sandboxed `<iframe>` (scripts disabled, styles isolated)
- Full API contract: [docs/integration-doc.md](docs/integration-doc.md)

## Deployment

Deployed to DigitalOcean App Platform at **https://simulator-email.colbek.app** (app `simulator-email`,
built from the `Dockerfile` in this repo; spec in [deploy/app-spec.yml](deploy/app-spec.yml)). Every push
to `main` redeploys it, and because storage is in-memory, every deploy or restart wipes all emails.
`GET /healthz` is the health check. There is no authentication: it is a developer tool, so only send it
test data.

```bash
docker build -t email-simulator .
docker run --rm -p 8080:8080 email-simulator   # http://localhost:8080
```
