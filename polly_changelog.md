# Polly changelog

A log of each phase and change to Polly, newest first. Dates are US Central time.
The full plan and decisions are in the claude.ai project "Polly - Interactive polling API for Power Point" (`Polly_Development_Plan.md`).

## 2027-01-01

### Reopen an ended session
- **Database change:** run `npm run db:migrate` before pushing (`0009_session_reopen_clear`).
- **Reopen** an ended session from the poll's Sessions list or its results page, with no time limit. Choose **Leave everything as it is** (keeps the answers and the last question, closed) or **Clear the board** (permanently erases every answer). People and the join code stay either way.
- It's refused while the poll has another session open. Facilitators can reopen sessions they started; admins can reopen any.
- Phones still showing the thank-you page come back by themselves.
- Slideshows and shared links now use the same rule to choose a session: started, reopened or used in the last 12 hours.

## 2026-12-31

### Questions reliably follow the slides
- **Database change:** run `npm run db:migrate` before pushing (`0008_session_state_version`).
- Fixed: the last slide's "close" could overwrite the next slide's "open". Commands now run one at a time against the latest state, and a delayed one can't replace a newer slide's question.
- Fixed: a slide asked for its question to open only once. It now repeats until Polly confirms, without restarting the timer. It also recovers if the slideshow starts with a poor connection.
- Fixed: a phone that missed one live update stayed on the old question. Phones now check every 4 seconds (`/api/j/{code}/version`) and catch up, and phones and screens ignore updates that arrive out of order.
- Only the slide on screen holds a live connection. Before, a deck with 23 questions could use 23 of the Ably plan's connections.
- User Guide: copied slides have to be saved again.

## 2026-12-30

### Share a poll by email or flyer
- **Database change:** run `npm run db:migrate` before pushing (`0007_poll_invite_code`).
- Every poll has a permanent QR code and link, `poll-y.com/p/{code}`, that lasts until the poll is deleted. It leads to the session that's running. People who open it early wait and join when it starts.
- **Share** beside each poll on the Polls page, near the top of the poll's own page, and in the console: copy the link, copy or download the QR code, or download a one-page PDF flyer with the organization's name.
- The codes on slides are unchanged. The User Guide covers sharing.

### User Guide
- **Polly User Guide** for facilitators and organization admins, with screenshots. The Support pop-up and page have a button to download the PDF (`public/guides/Polly-User-Guide.pdf`). The Word version is `docs/Polly User Guide.docx`.
- It replaces the public parts of Polly Setup and Add-in Guide.docx. The rest is in a private Owner Guide, which isn't in this repository.
- Fix: on the join screen, `poll-y.com/j` no longer splits across two lines at the hyphen.

## 2026-12-29

### Moved to poll-y.com
- Polly's main address is `https://poll-y.com` (was `polly.oucsda.org`). Pages at the old address forward to the new one. Add-ins installed before the move and Clover's notices still work there.
- The add-in (version 1.1.0.0) loads from `poll-y.com` and names Digital Support Systems of Alabama, LLC as its provider. Its ID is the same, so slides that already have a poll keep their settings.
- Emails come from `support@poll-y.com` once `EMAIL_FROM` is changed in Vercel.

### Footer with About, Privacy and Support
- Every page except slides and the presenter view has a footer. Its links open pop-ups; the same text is at `/about`, `/privacy` and `/support` for direct links.
- The text is in `components/site/info.tsx`. The company name, support email, phone, hours and the privacy page's date are in `lib/site.ts`.
- `support@poll-y.com` replaces `ouc-it@oucsda.org` wherever users see a contact address. The platform admin sign-in is unchanged.
- The name and email form for polls links to the privacy text.

### Two-step sign-in for everyone
- The header has a **Two-step sign-in** link. It's optional for organization users and still required for platform admins.
- **Reset two-step** for someone who lost their phone and recovery codes: organization admins on the Users page, platform admins on an organization's page. The person is signed out everywhere and gets an email.
- Organization admins without it see a tip on the Polls page. **Hide this tip** hides it in that browser for 90 days.
- Invitation emails now recommend it, with a link to set it up.
- An organization's admins can't reset platform admins or people who also belong to another organization; Polly support does that. Nobody can reset their own.
- Both pages show who has two-step on. No database changes.

### New look, matching the flyer
- New master style sheet, `app/theme.css`: brand colors, fonts and the look of buttons, tables, cards and pages. Change the values in `:root` to restyle the whole site. `globals.css` now holds only layout.
- Deep teal header with an amber line, teal buttons, Montserrat headings and Inter text. The header marks the current section. The home and sign-in pages use the flyer's teal background and amber arc; phone and payment pages have a teal band with the logo, and a picked answer turns solid teal.
- Always light: Polly no longer switches to dark colors with the device.
- Fonts are served by Polly (`public/fonts`) instead of Google.
- Fixes: the sign-in card ran off the edge of narrow phones; wide tables now scroll on phones; new "Page not found" page.
- Slides, the presenter view and their themes are unchanged.

### Billing with Clover Hosted Checkout (switched off)
- Nothing changes for anyone until `BILLING_ENABLED=true` is set. **Run `npm run db:migrate` before deploying this version.**
- **$19.95 a month or $199 a year**, paid on Clover's page each time; nothing renews automatically. New organizations get a 30-day trial. Organizations that already exist start theirs the day billing is switched on. Oakwood University Church is free (set by the migration).
- **Billing page** (`/admin/billing`, organization admins only): status and due date, both plans, payment history, and a payment link to forward to someone without a Polly account (`/pay/...`). The link can be replaced.
- A payment counts only when Clover's signed webhook (`/api/clover/webhook`) confirms it, exactly once. Paying early or in the grace period runs from the old due date.
- **Daily job** (`/api/cron/billing`, set up in `vercel.json`, 15:00 UTC): reminders before and after the due date, 14 days' grace, then suspension. It won't suspend an organization that used Polly in the last 6 hours. Polls and results are kept and paying restores access.
- **Platform billing** (`/platform/billing` and each organization's page): make free, give free days, record a check, mark a payment paid or refunded. Refunds themselves are made in Clover.
- **$1 test payment** on Platform → Billing, for checking the real Clover connection. It works while billing is off, isn't linked to any organization, and shows whether Clover's confirmation arrived. A checklist there shows which settings are missing.
- Fix after the first real $1 payment: Clover sends the checkout number as `checkoutSessionId`, not `data`, so Polly ignored an approved payment. The signature and merchant checks passed as built.
- Database: migration `0006_clover_tests` adds the table for test payments. Migration `0005_billing` adds columns to `tenants` and the `payments` and `billing_notices` tables. The unused `stripe_*` columns stay for now.
- Tests: `tests/billing.test.ts`. Tested against a simulated Clover; **the real Clover sandbox test is still to do**.

### Delete a session
- Any session that isn't live (waiting or ended) has a **Delete** button in the poll's Sessions list and on the session page. A warning says how many participants and answers will be removed. Deleting is permanent.
- Organization admins can delete any session; facilitators only the ones they started. A live session must be ended first. Deleting a waiting session tells anyone who already joined that it's over. The server checks all of this again when deleting.
- The poll and its other sessions aren't affected. Once all of a poll's sessions are deleted, the poll itself can be deleted; its message now says so.
- The Sessions list shows how many people joined, and has a **Show all** link when there are more than 20.
- A console, presenter view, slide or phone still open on a deleted session says so instead of failing.
- **Ended** is now plain gray text (it looked like a red button), and when someone can't delete a session, the poll and session pages say who can.
- Fix: **End session** could look clickable but do nothing, either because the browser was blocking pop-up confirmations or because another command was still running. Confirmations now appear in the page (here and everywhere else Polly asks "are you sure?"), ending a session no longer waits for other commands, disabled red buttons look disabled, and a failure shows a message.
- A slow connection to Ably can hold up the facilitator's buttons for only a few seconds.
- No database changes: the existing foreign keys remove a session's questions, participants and answers.

## 2026-12-28

### Facilitators can download and install the PowerPoint add-in
- Microsoft 365 admin deployment only reaches people signed in with a work account in that organization. Everyone else needs another way to get Polly, so the add-in can now be downloaded from the website.
- The **Polls** page has a "Don't see Polly in PowerPoint?" card with a download for the person's computer and a link to installation help.
- The **PowerPoint add-in** page (`/admin/addin`) is now open to facilitators as well as admins. It has steps for Windows, Mac, PowerPoint for the web, an IT department, and running Polly without the add-in. It also says which PowerPoint versions work.
- New **Windows setup file** (`polly-setup.cmd`, served at `/addin/setup-windows`). It saves the manifest in `%LOCALAPPDATA%\Polly\PowerPoint` and registers it under `HKCU\Software\Microsoft\Office\16.0\WEF\Developer`, for that Windows user only and without administrator rights. Running it again offers to reinstall or remove Polly. The file isn't code-signed, so Windows may show a warning.
- Facilitator invitation emails now link to the setup page. Admin emails still link to the manifest too.
- Tests: `tests/addin-setup.test.ts` (new). No database changes.
- **Still to test in real PowerPoint:** Windows setup file, Mac folder method, and upload in PowerPoint for the web, each without a work account.

## 2026-12-22

### New question type: Choices (pick several)
- Poll editor: new answer type **Choices (pick several)**. It uses the same choice list as pick one (2 to 20 choices, no duplicates) plus an optional **Pick up to** limit (blank = any number). Switching between pick one and pick several keeps the choices.
- Phone: choices show as checkboxes with "Pick up to N." or "Pick all that apply." Once the limit is reached the other choices are disabled. Participants tap **Submit**, and can change their picks and tap **Update answer** while the question is open. A refreshed phone shows its saved picks.
- Results: each choice shows how many people picked it and the **% of people** who answered (so the column can add up to more than 100%). The footnote says so. Console, presenter view and PowerPoint slides all use it; the console's question list shows "Pick several".
- Database: migration `0004_multi_select` adds `value_multi` to `questions.answer_type` and `session_questions.answer_type`, and a new `response_choices` table (one row per ticked choice; the person's row in `responses` stays the parent). The limit is stored as `settings.maxPicks`. Run `npm run db:migrate` **before** deploying.
- Tests: `tests/answers.test.ts` (new) plus pick-several cases in `poll-input` and `tally` tests.

## 2026-12-20

### Sign in with Google
- The sign-in page has a **Sign in with Google** button above the email and password form. It appears only when `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set (plus `APP_SECRET`).
- Polly stays invite-only: the Google account's verified email must match an existing Polly account. An invited person who hasn't set a password yet can sign in with Google instead (their Google name is used if they had none). Anyone else sees "There's no Polly account for that Google email."
- Two-step sign-in still applies: accounts with it turned on enter their authenticator code after Google. Platform admins must still set up two-step sign-in.
- Works for the PowerPoint add-in sign-in too (the `next` page is carried through Google).
- Built with the OAuth 2.0 code flow + PKCE, state and nonce checks; no new packages. New files: `lib/auth/google.ts`, `app/api/auth/google/route.ts`, `app/api/auth/google/callback/route.ts`. No database changes.

## 2026-12-14

### Show/hide password
- Password fields on the sign-in, accept-invitation and reset-password pages have a **Show / Hide** button (eye icon) to check what was typed. It's keyboard accessible, and Edge's own reveal button is hidden so there's only one.
- Fix: the "Polly" wordmark is now light in dark mode, so it's readable on dark pages.

### Slide themes: match the PowerPoint deck
- Each Polly slide now has a **Look** setting in the add-in: **Match this deck** (the default for new slides) or one of six Polly themes (Polly, Midnight, Slate, Sunrise, Forest, High contrast). A preview shows the colors and title font before you save.
- **Match this deck** reads the slide's theme colors, its background color (when it's a solid fill) and its title font, using PowerPoint's API 1.10. Text and accent colors are picked so they stay readable on the background. Picture and gradient backgrounds use the theme's background color instead.
- The colors are saved in the presentation when you click **Save for this slide**, so the slideshow uses them on any computer. PowerPoint versions without API 1.10 start new slides on Polly's look and say so if you choose Match this deck.
- The **presenter view** uses the colors and title font saved from the deck (the join-screen slide's look; otherwise the first Polly slide shown). Sessions started from the website keep Polly's look.
- The QR code now sits on a white tile so it scans on dark backgrounds. Join codes and big result numbers use the accent color.
- Database: migration `0003_session_theme` adds `sessions.theme`. Run `npm run db:migrate`.

### PowerPoint add-in setup for organizations
- Polly now serves the add-in manifest at `/addin/manifest.xml` (download). One manifest works for every organization; people pick their organization when they sign in to the add-in. A local copy of Polly serves the development manifest instead.
- New **PowerPoint add-in** page (`/admin/addin`) for every organization admin, linked in the admin menu: manifest download, the Microsoft 365 admin center steps, a ready-to-copy message for the organization's IT department, and how to add a poll to a slide. Facilitators don't see it.
- Invitation emails to organization admins (including the first admin when an organization is created) now include a "Set up the PowerPoint add-in" section with links to that page and the manifest. Facilitator invitations are unchanged.

### Branding: Polly parrot logo
- Chose logo concept 2, **Polly the parrot** (teal #0E8F80, beak #F59E0B, wordmark in Nunito 900), from five concepts on the "Polly logo concepts" design canvas.
- Logo now appears on the landing page, sign-in and two-step pages, the `/admin` and `/platform` headers, the phone (participant) pages, the join screen on slides and in the presenter view, and the PowerPoint add-in's setup panel.
- New browser tab icon (`app/icon.svg`) and home-screen icon (`app/apple-icon.png`).
- PowerPoint add-in icons (`public/addin/icon-*.png`) replaced with the parrot. PowerPoint may keep showing the old icon until its add-in cache clears.
- Invitation and password-reset emails show the logo (loaded from `https://polly.oucsda.org/brand/polly-mark-128.png`, so it appears once the site is live) and use a teal button.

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
