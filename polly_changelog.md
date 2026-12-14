# Polly changelog

A log of each phase and change to Polly, newest first. Dates are US Central time.
The full plan and decisions are in the claude.ai project "Polly - Interactive polling API for Power Point" (`Polly_Development_Plan.md`).

## 2026-12-14

### Docs
- Added **Polly Setup and Add-in Guide.docx**: local commands, super-user sign-in, installing the PowerPoint add-in (local and public), and using Polly on slides.
- Started this changelog (`polly_changelog.md`).

### Housekeeping
- `.gitignore` now excludes `certificates/` (local HTTPS keys created by `npm run dev:https`).

## 2026-12-13

### Phases 3 + 4: Presenter view and PowerPoint add-in (commit `82e64a8`)
- **Presenter view** at `/present/{session}`: full-screen join screen and question view for the projector. Keys and presentation clickers: → / Space / Page Down (close voting or open the next question), ← / Page Up (previous), + (add 15 s), Q (join screen), F (full screen). Opened from the session console.
- **PowerPoint content add-in** ("Polly Live Poll"), for PowerPoint on Windows and Mac (Microsoft 365) and PowerPoint for the web:
  - While editing: sign in, choose a poll, and choose what the slide shows (join screen or a question). Saved in the .pptx.
  - During the slideshow: one shared session per deck; a question opens automatically when its slide appears and closes when the slideshow moves on.
  - Signs in through an Office dialog and uses a Bearer token, because cookies are unreliable inside PowerPoint for the web.
  - Manifests: `addin/manifest.xml` (public) and `addin/manifest.dev.xml` (`https://localhost:3000`).
- Shared live view used by the presenter and the add-in; sizes adapt to a full screen or a slide box.
- New scripts: `npm run dev:https`, `npm run addin:validate`.
- Tested in a browser with PowerPoint simulated; still to be tested in real PowerPoint.

### Platform admin tools
- **Two-step sign-in required for platform admins** (authenticator app codes, 10 one-time recovery codes, secrets encrypted with `APP_SECRET`). A password reset still asks for the code.
- **Platform admins page** (`/platform/admins`): add, remove, resend invitation, reset another admin's two-step sign-in.
- `npm run create-admin` can turn off two-step sign-in if you lose your authenticator.
- Database migration `0002_two_step_signin`.

### Fixes
- `npm run create-admin` looked frozen: readline erased its prompts. Prompts now show and password typing is hidden.
- Phones could be counted twice if the page started twice. The device ID is now created in the browser before joining.

### Phase 2: Live session engine
- **Start live session** from a poll creates a session with a 6-character join code and QR code.
- Phone pages at `/j` and `/j/{code}`: anonymous by default, or name / name + email as set on the poll.
- Device identification with a browser-created ID kept in a cookie and localStorage; one answer per device per question.
- Server-kept countdown, add time (+15 s / +30 s), close early, automatic lock when time runs out; the next question waits for the facilitator.
- Changing an answer while the question is open replaces it ("Answer updated").
- Live totals: Yes/No counts, or a list of groups with totals and percentages (typed answers grouped after cleanup).
- Real-time through Ably, with automatic 2–3 second polling when Ably isn't available.
- Facilitator console at `/admin/sessions/{id}`, with per-question results after the session ends.

### Phase 1: Accounts and poll editor (commit `2f58a56`)
- Platform admin area (`/platform`): create organizations, invite their first admin, suspend or reactivate.
- Email + password sign-in (Argon2id), lockout after 5 failed attempts, forgot / reset password, invitations by email through SendGrid.
- Roles: **admin** and **facilitator** (migration `0001_roles_admin_facilitator`).
- Organization admin area (`/admin`): users page (invite, change role, remove, resend), organization switcher.
- Poll editor: name, default timer, participant mode; questions with Yes/No, choices or typed answers; timer on/off and own length per question; reorder, duplicate, delete.
- `npm run create-admin` creates the platform admin account (`ouc-it@oucsda.org`).

### Phase 0: Foundation (commit `950091d`)
- Converted the repo from Express to Next.js + TypeScript.
- MariaDB 10.11 on Bluehost over TLS (private CA certificate), one connection per function on Vercel.
- Database schema and first migration (`0000_init`).
- `npm run db:check` and `npm run db:migrate`; health check at `/api/health`.
- Unit tests (Vitest) and a GitHub Actions workflow.
