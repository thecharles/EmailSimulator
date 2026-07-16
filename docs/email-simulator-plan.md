# Email Simulator — Implementation Plan

## Goal

Add an **email simulator** alongside the existing Twilio SMS simulator, on the
same page. Split the screen **50 / 50**:

- **Left 50%** — the existing Twilio SMS simulator (unchanged behavior).
- **Right 50%** — the new email simulator.

The email simulator is **display-only**: a list of received emails at the top
(From, Date, Subject); clicking a row renders that email's HTML in a viewer
panel below. No reply / forward / delete actions.

## What already exists (SMS — the pattern to mirror)

The SMS side is a clean vertical slice we copy for email:

| Layer | SMS file |
|---|---|
| Model | `src/TwilioSimulator/Models/SmsMessage.cs`, `Conversation.cs` |
| DbContext | `src/TwilioSimulator/Data/SimulatorDbContext.cs` (in-memory EF) |
| Service | `Services/SmsService.cs` + `ISmsService.cs` |
| API | `Controllers/Api/SmsApiController.cs` (`/api/sms/*`) |
| DTOs | `DTOs/SmsReceiveDto.cs`, `MessageDto.cs`, `ConversationDto.cs` |
| UI | `Views/Home/Index.cshtml`, `wwwroot/js/site.js` (3s polling) |

Stack: ASP.NET Core 8 MVC, **in-memory** EF Core (no DB setup), TailwindCSS
(`wwwroot/css/output.css` built from `input.css`), no auth.

## Real email payload (align the receive endpoint to this)

The backend's email contract is `W1Salon.Application.Providers.EmailProvider.DTO.SendEmailRequest`:

```csharp
record SendEmailRequest {
    string       To;         // required
    List<string> Cc = [];
    string       Subject;    // required
    string       BodyHtml;   // required
}
```

There is **no `From`** on the request — the sender is a configured address.
So the simulator's receive DTO uses `To`, `Cc`, `Subject`, `BodyHtml`, plus an
**optional `From`** (defaulting to a placeholder like `noreply@w1salon.local`)
so the list's "From" column has a value.

---

## Implementation steps

### 1. Model — `Models/EmailMessage.cs`

```csharp
public class EmailMessage
{
    public Guid     Id         { get; set; }
    public string   From       { get; set; } = string.Empty;
    public string   To         { get; set; } = string.Empty;
    public string   Cc         { get; set; } = string.Empty;   // comma-joined
    public string   Subject    { get; set; } = string.Empty;
    public string   BodyHtml   { get; set; } = string.Empty;
    public DateTime ReceivedAt { get; set; }
}
```

Simpler than SMS — no conversation grouping, just a flat list of received emails.

### 2. DbContext — `Data/SimulatorDbContext.cs`

Add one line:

```csharp
public DbSet<EmailMessage> EmailMessages => Set<EmailMessage>();
```

(No relationships / indexes needed. In-memory DB — nothing else to configure.)

### 3. DTOs — `DTOs/`

- `EmailReceiveDto` — inbound POST body, `[JsonPropertyName]` for `from`
  (optional), `to`, `cc` (`List<string>`), `subject`, `bodyHtml`.
- `EmailListItemDto` — `Id`, `From`, `Subject`, `ReceivedAt` (list rows; **no
  body** to keep the list payload small).
- `EmailDetailDto` — `Id`, `From`, `To`, `Cc`, `Subject`, `BodyHtml`,
  `ReceivedAt` (single-email view).

### 4. Service — `Services/IEmailService.cs` + `EmailService.cs`

```csharp
Task<Guid>                 ReceiveEmailAsync(EmailReceiveDto dto);
Task<List<EmailListItemDto>> GetEmailsAsync();        // newest first
Task<EmailDetailDto?>      GetEmailByIdAsync(Guid id);
```

`ReceiveEmailAsync`: map DTO → `EmailMessage` (join `Cc` with `", "`, default
`From` when blank, `ReceivedAt = DateTime.UtcNow`), save, return `Id`.
No callback service (unlike SMS — email is one-way, display-only).

### 5. API — `Controllers/Api/EmailApiController.cs`  (`[Route("api/email")]`)

| Verb | Route | Purpose |
|---|---|---|
| `POST` | `/api/email/receive` | ingest an email (validates `Subject`/`BodyHtml` present) |
| `GET`  | `/api/email/list` | list rows (From, Subject, ReceivedAt) newest-first |
| `GET`  | `/api/email/{id}` | full email incl. `BodyHtml` (404 if missing) |

### 6. DI — `Program.cs`

```csharp
builder.Services.AddScoped<IEmailService, EmailService>();
```

### 7. UI layout — `Views/Home/Index.cshtml`

Restructure the root into a 50/50 horizontal split. The existing SMS markup
moves wholesale into the left half (keeping its own internal 20/80 contacts /
messages split); the right half is the new email simulator.

```html
<div class="flex h-screen">
  <!-- LEFT 50% — Twilio SMS simulator (existing markup, unchanged) -->
  <div class="w-1/2 flex border-r-2 border-gray-300 overflow-hidden">
    ... existing contacts (w-1/5) + messages (w-4/5) ...
  </div>

  <!-- RIGHT 50% — Email simulator -->
  <div class="w-1/2 flex flex-col">
    <div class="p-4 border-b bg-emerald-600">
      <h1 class="text-lg font-semibold text-white">Email Simulator</h1>
    </div>

    <!-- Top: received-email list (From, Date, Subject) -->
    <div id="email-list" class="h-1/3 overflow-y-auto border-b border-gray-200">
      <div class="p-4 text-gray-500 text-center text-sm">No emails yet</div>
    </div>

    <!-- Bottom: HTML viewer for the selected email -->
    <div id="email-viewer" class="flex-1 overflow-hidden bg-gray-50 flex flex-col">
      <div class="flex items-center justify-center h-full text-gray-400">
        <p>Select an email to view its content</p>
      </div>
    </div>
  </div>
</div>
```

Use a distinct accent color (e.g. `emerald`) for the email side so the two
simulators are visually separable. The internal SMS `w-1/5` / `w-4/5` split now
sits inside a `w-1/2`, which is fine.

### 8. UI behavior — `wwwroot/js/site.js`

Add email functions next to the SMS ones (or a new `email.js` referenced from
`_Layout.cshtml` — either works; keeping it in `site.js` matches the current
single-file setup). Extend the existing 3-second poll to also refresh the email
list:

- `loadEmails()` → `GET /api/email/list` → `renderEmailList()`.
- `renderEmailList(emails)` — rows showing **From**, **Subject**, and a
  formatted **Date** (reuse `formatDate`); highlight the selected row; `onclick`
  → `selectEmail(id)`.
- `selectEmail(id)` → `GET /api/email/{id}` → `renderEmail(detail)`.
- `renderEmail(detail)` — show a small header (From / To / Cc / Subject /
  date), then render `BodyHtml`.

**Rendering the HTML safely — use a sandboxed iframe.** Email HTML carries its
own `<style>`, tables, and inline CSS that would collide with the page's
Tailwind and could contain scripts. Render it into an isolated frame rather
than `innerHTML`:

```js
const frame = document.createElement('iframe');
frame.className = 'w-full h-full border-0 bg-white';
frame.setAttribute('sandbox', '');          // no script execution, style-isolated
frame.srcdoc = detail.bodyHtml;
viewer.replaceChildren(header, frame);
```

The empty `sandbox=""` disables scripts and same-origin access — the email is
shown exactly as authored but cannot touch the simulator page.

Add `loadEmails()` to `DOMContentLoaded` init and to the `startPolling()`
interval (do **not** re-fetch the open email body on every poll — only refresh
the list; re-render the body only when the list gains new items or on click, to
avoid flicker in the iframe).

---

## Optional — feeding real emails into the simulator (out of scope, note only)

Nothing in this project sends to the simulator yet; today `FakeEmailProvider`
(`w1salon-api/.../EmailProvider/FakeEmailProvider.cs`) just writes to the
console. To see real backend emails here later, add a
`SimulatorEmailProvider : IEmailProvider` in `w1salon-api` that `POST`s
`SendEmailRequest` to `http://localhost:5000/api/email/receive` (configurable
URL), and select it via config the way `FakeSmsProvider`/`FakeEmailProvider`
are wired. **Delegate that to the `w1salon-api` subagent** — it lives in the
backend, not this simulator. For now, the `/api/email/receive` endpoint can be
exercised with `curl`/Postman.

## Testing / acceptance

1. `npm run css:build` then `dotnet run` in `src/TwilioSimulator` → app on
   `http://localhost:5000`.
2. Page shows two side-by-side panels: SMS (left), Email (right).
3. `POST /api/email/receive` with a rich-HTML body → appears at the top of the
   email list within ~3s (From, Date, Subject).
4. Click the row → HTML renders in the bottom viewer inside the sandboxed
   iframe, styles isolated from the page.
5. Existing SMS flow still works unchanged.

## File change summary

**New**
- `Models/EmailMessage.cs`
- `DTOs/EmailReceiveDto.cs`, `DTOs/EmailListItemDto.cs`, `DTOs/EmailDetailDto.cs`
- `Services/IEmailService.cs`, `Services/EmailService.cs`
- `Controllers/Api/EmailApiController.cs`

**Modified**
- `Data/SimulatorDbContext.cs` — add `EmailMessages` DbSet
- `Program.cs` — register `IEmailService`
- `Views/Home/Index.cshtml` — 50/50 split, add email panel
- `wwwroot/js/site.js` — email list/viewer + polling
- `README.md` — document the email endpoints (optional)
</content>
</invoke>
