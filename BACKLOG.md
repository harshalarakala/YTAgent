# YTAgent backlog: RPM Trivia dashboard

QA report, bug list, and feature specs for the YTAgent dashboard (Create React App + Firebase). Written so a coding agent can implement items without asking questions.

## How to use this file

1. Pick the top unchecked item. Do bugs first, highest severity first, then features in the order listed (P1 before P2 before P3). Skip anything that says it depends on an unfinished item.
2. Read the whole spec. File and line references point at commit `b85f0c8` (origin/main when this was written). A polish refactor of `src/` was in progress at the time, so search by symbol name if the line numbers have moved.
3. Implement the item. Keep the existing style: Tailwind classes, `liquid-glass-card` / `GlassButton` / `Field` from `src/components/ui.tsx`, toasts through `react-toastify`, and every write going through `src/services/dashboardService.ts` so `guardWrite()` keeps Sample data read-only.
4. Run the checks with Node 22 (`export PATH="$HOME/.nvm/versions/node/v22.21.1/bin:$PATH"`):
   - `npx tsc --noEmit -p .`
   - `cd functions && npx tsc --noEmit`
   - `npm run build` (this rebuilds `docs/`, which GitHub Pages serves, so commit `docs/` along with the source)
5. Check the item off: change `- [ ]` to `- [x]`, append `(done in <short commit hash>)`, and move the entry into `## Done`.
6. Deploys are separate. Pushing to `main` only updates the static site on GitHub Pages. If an item says it needs functions, rules, or secrets, the owner has to run one of these after merge (or you run it if you have Firebase access):
   - Functions: `firebase deploy --only functions:ytagent`
   - Firestore and Storage rules: `firebase deploy --only firestore,storage`
   - New secrets: `firebase functions:secrets:set <NAME>` before deploying functions
   Write these deploy needs into the commit message and the Done entry.
7. Never write to production Firestore or Storage from tests. Use Sample data (owner testing bar) or the emulators.

---

## Test report

**Date:** 2026-12-02
**Build under test:** origin/main `b85f0c8` ("Step-by-step loading screen with progress percentage"). The live site serves the committed `docs/` build of that commit.

**Environment**
- Live site: http://ytagent.harshalarakala.com/ (GitHub Pages, HTTPS cert still pending). Headless Chrome auto-upgrades `http://` to HTTPS, and that upgrade fails while the cert is pending, so the live UI was tested by serving the identical committed `docs/` folder on `localhost:3002`. HTTP-level checks hit the real domain.
- Signed-in screens: isolated git worktree of origin/main on `localhost:3001` (CRA dev server, Node 22). `useAuth` was stubbed to a fake owner session, and Sample data was turned on. Every role was exercised through the testing bar. The stub was never committed.
- Viewports: 1280×900 desktop and 390×844 mobile (touch emulation).
- Browser automation: headless Chrome 157 driven over the DevTools protocol (the embedded Cursor browser was unavailable).
- Backend: read-only Firestore REST calls with the public web API key, unauthenticated callable POSTs, and OAuth callback GETs with a bad `state`. Nothing was written to production.
- Type checks on `b85f0c8`: `npx tsc --noEmit -p .` passed, and `functions: npx tsc --noEmit` passed.
- Note: the dev machine had about 600 MB of free disk during testing, and copying `node_modules` failed with ENOSPC. Free space before running `npm run build`.

| Area | Check | Result |
|---|---|---|
| Live, signed out | Page loads, title `RPM Trivia · YTAgent`, meta description, `robots noindex`, one `h1` | Pass |
| Live, signed out | Console errors | Pass (only `favicon.ico` 404) |
| Live, signed out | Links (channel URL ×2, harshalarakala.com) | Pass |
| Live, signed out | Mobile 390px: no horizontal overflow, hamburger menu opens and shows Sign in | Pass |
| Live, signed out | HTTPS | Fail (cert pending; HTTPS-upgrading browsers fall back with a warning). See BUG-009 |
| Live, signed out | Favicon / app icons / Open Graph tags | Fail (missing). See POL-001 |
| Live, signed out | Sign-in popup blocked shows raw `Firebase: Error (auth/popup-blocked)` toast | Fail. See BUG-021 |
| Owner (sample) | Overview, Queues, Videos, Settings render; nav shows 4 items | Pass |
| Owner (sample) | Queue tab counts (open links + cuts waiting) | Pass (3 / 3) |
| Owner (sample) | Every write (add link, skip, remove, approve, request changes, mark ready, post, schedule, save link, video edit, settings save) shows the read-only toast | Pass |
| Owner (sample) | Publish-at in the past is rejected client-side | Pass |
| Management partner (sample) | Nav is Overview / Queues / Videos. Review form shown, upload controls and edit hidden | Pass |
| Editor 1 / Editor 2 (sample) | Nav is Overview / My queue / Videos / Submit, data scoped to that editor | Pass |
| Editor (sample) | Responding to "Changes requested" | Fail (no way to resubmit). See BUG-012, FEAT-001 |
| Settings validation | Duplicate email (case and space insensitive), owner email, editor = partner email | Pass |
| Settings validation | Malformed email | Pass (blocked by native `type=email` bubble, no toast) |
| Settings validation | Pace field: −3 and 1.5 show "−6 / 3 shorts a day" in the summary, then save is silently blocked by native validation | Fail (low). See BUG-019 |
| Inspiration link | `youtube.com/...` without scheme rejected | Pass |
| Inspiration link | `https://` alone accepted. Duplicate of an existing link accepted with no warning | Fail. See BUG-015, FEAT-007 |
| Submit cut | Empty / title-only / non-video file rejected | Pass |
| Submit cut | `.mov` with empty MIME type (common on Windows) rejected. No title length limit | Fail (low). See BUG-025 |
| Video edit | Non-YouTube host rejected | Pass |
| Video edit | Revenue `$12.50` and views `abc` silently save as 0 | Fail. See BUG-003 |
| YouTube link parsing | shorts, watch (`v=` anywhere), youtu.be with `?si=`, m., bare id, no scheme, trailing slash on /shorts | Pass |
| YouTube link parsing | `youtu.be/ID/`, `studio.youtube.com/video/ID/edit`, `HTTPS://YOUTU.BE/ID`, youtube-nocookie embed | Fail. See BUG-014 |
| Layout | No horizontal overflow on any signed-in screen at 390px or 1280px | Pass |
| Accessibility | Nav items are `<li onClick>` with no tabindex or role, so they can't be reached by keyboard | Fail. See BUG-010 |
| Accessibility | Unlabeled inputs: Settings name and email per person, Queue "Posted it yourself?" link and date | Fail. See POL-004 |
| Firestore REST, unauthenticated | `ytagent_config`, `ytagent_videos`, `ytagent_inspirations`, `ytagent_youtube/status`, `ytagent_private/youtube` | Pass (all 403) |
| Firestore REST, unauthenticated | `experiences`, `projects`, `interviews` | Pass (all 200) |
| Callables, unauthenticated | `ytagentConnectYouTube`, `ytagentDisconnectYouTube` | Pass (403 PERMISSION_DENIED) |
| Callables, unauthenticated | `ytagentSyncYouTubeNow`, `ytagentRefreshMyAccess`, forged bearer token | Pass (401) |
| OAuth callback | Malformed state / unknown 48-hex state | Pass (302 to dashboard with `youtube=error&detail=…`) |
| OAuth callback | Redirect target is `https://ytagent…`, which doesn't serve yet | Fail. See BUG-009 |
| Auth config | `ytagent.harshalarakala.com` is covered by the authorized domain `harshalarakala.com` (the Firebase JS SDK accepts subdomains) | Pass |
| Code review | Upload, sync, revenue, timezone, removed editors, rules | 25 bugs logged below |

---

## Bugs

### High

_All fixed. See Done._

### Medium

_All fixed. See Done._

### Low

- [ ] BUG-016 (severity: low) Linking a short posted by hand stamps today's date, and sync never corrects it
  - **Where:** `src/components/Queue.tsx:278` (`uploadDate` defaults to `todayInputValue()`), `functions/src/sync.ts:181` (only fills `uploadDate` when it's missing).
  - **Repro:** Link a short posted three days ago without touching the date. Running views and any per-day stats then credit it to today.
  - **Suggested fix:** Default the date input to empty, labeled "Posted on (optional, filled from YouTube)". In sync, when `youtube.linkedBy` is `manual` or `auto_match` and `youtube.uploadDateSource !== "user"`, overwrite `uploadDate` with `publishedAt`. Set `youtube.uploadDateSource = "user"` only when the owner actually types a date. Deploy: functions.

- [ ] BUG-017 (severity: low) Auto-link by title can attach an unreviewed or "changes requested" cut to a public video
  - **Where:** `functions/src/sync.ts:57-95`.
  - **Repro:** Trivia titles repeat ("Guess the redline"). A pending cut whose title happens to equal an existing upload gets linked, flipped to `uploaded`, and removed from the queue.
  - **Suggested fix:** Only auto-link records where `review.state === "approved"` or `status === "ready"`, and only uploads published after the record's `submittedAt`. Record `youtube.linkedBy = "auto_match"` (already done) and show an "Auto-linked, undo" button in VideoLog that calls `unlinkPostedVideo` (exists but is unused). Deploy: functions.

- [ ] BUG-018 (severity: low) A partial failure on Submit leaves an orphaned file or produces a duplicate record
  - **Where:** `src/components/SubmitCut.tsx:54-75`.
  - **Repro:** If `createVideo` fails after the Storage upload, the file is orphaned. If `updateInspiration` fails after `createVideo`, the editor sees an error toast for a cut that was actually submitted, retries, and creates a duplicate.
  - **Suggested fix:**
    - Treat the inspiration update as best-effort: wrap it, and on failure `toast.warn("Submitted, but the link wasn't marked done")`.
    - Add a `beforeunload` guard while `progress !== null`.
    - Disable the form fields during upload.

- [ ] BUG-022 (severity: low, security) Any signed-in Google account can read the team roster
  - **Where:** `firestore.main.rules:57-60` (`ytagent_config` read: `signedIn()`).
  - **Impact:** A stranger who signs in can read `ytagent_config/dashboard`, including every editor and partner email. The app needs this read to work out the role, so restrict it instead of removing it.
  - **Suggested fix:**
    - Allow read if `isOwner() || email() in resource.data.editorEmails || email() in resource.data.managementPartnerEmails`.
    - For "not on the allowlist" users, the existing `permission-denied` path in `App.tsx` already shows a message. Adjust it to say "not on the allowlist" when the read is denied.
    - Deploy: rules.

- [ ] BUG-024 (severity: low) Abandoned OAuth state docs pile up in `ytagent_private`
  - **Where:** `functions/src/oauth.ts:21`, `:31-34`.
  - **Suggested fix:** In `ytagentConnectYouTube`, delete `oauth_state_*` docs older than `STATE_TTL_MS` (query by `createdAt <` and filter by doc id prefix, or move them to a `ytagent_oauth_states` collection so they're easy to query). Or set a Firestore TTL policy on an `expiresAt` field. Deploy: functions.

---

## Features

Priorities are for this channel: two editors at one short a day, one owner who posts, and one mentor partner who reviews and watches payments. The YouTube Data API's default quota is 10,000 units a day. One `videos.insert` costs 1,600 units, so at most about 6 uploads a day. Reads cost about 1 unit per 50 videos.

### P1

- [ ] FEAT-001 (priority: P1, effort: M) Revisions: let editors upload a fixed version of a cut, keeping history
  - **Why:** "Request changes" currently dead-ends (BUG-012). This is the daily loop between the owner, the partner, and the editors, so it pays off every day.
  - **Spec:**
    - **Data, on `ytagent_videos/{id}`:**
      - Add `revision: number`: 1 on create, +1 per resubmit.
      - Add `revisions: Array<{ n: number; storagePath: string; fileName: string; sizeBytes: number; contentType: string; submittedAt: string; review: ReviewMeta | null }>`, the history of previous versions. Top-level `storagePath`, `fileName`, `sizeBytes`, `contentType`, and `submittedAt` always describe the latest version.
    - **Editor flow:** On the editor's CutCard, when `review.state === "changes_requested"` and `youtube.uploadState` is `not_started` or `failed`, show the review note in a red callout and an **Upload fixed version** drop zone (reuse the SubmitCut drop logic, extracted to `src/components/FileDrop.tsx`). Upload the file to `ytagent/final-cuts/{uid}/{videoId}/r{n}-{safeName}`, then make one `updateDoc`:
      - push the current file and review onto `revisions`
      - set the new file fields and `submittedAt = now`
      - set `revision = n`
      - reset `review` to `{ state: "pending", note: "", reviewerEmail: null, reviewedAt: null }`
    - **Reviewer UI:** The CutCard shows "v2 · resubmitted <date>" plus a collapsible "Earlier versions" list. Each entry has an Open link and the old review note.
    - **Inline preview:** Add an inline `<video controls preload="metadata">` in the CutCard. Load the URL lazily on click; this also fixes BUG-007.
    - **Rules (`firestore.main.rules`, `ytagent_videos` update):** Add an editor branch: `ytIsEditor() && resource.data.editorEmail == email() && resource.data.review.state == 'changes_requested' && onlyChanges(['storagePath','fileName','sizeBytes','contentType','submittedAt','revision','revisions','review','updatedAt']) && request.resource.data.review.state == 'pending' && request.resource.data.revision == resource.data.get('revision', 1) + 1`.
  - **Files likely touched:** `src/types.ts`, `src/services/dashboardService.ts` (`submitRevision`, `normalizeVideo`), `src/components/Queue.tsx`, `src/components/SubmitCut.tsx`, new `src/components/FileDrop.tsx`, `src/lib/stats.ts`, `src/lib/sampleData.ts` (one sample with `revision: 2`), `firestore.main.rules`.
  - **Acceptance criteria:**
    - [ ] An editor can upload a fixed version only when changes were requested. The card returns to "Review pending · v2".
    - [ ] The previous file stays openable under "Earlier versions" along with its note.
    - [ ] The partner and owner see the version badge, and approve/reject works as before.
    - [ ] In Sample mode, the upload is blocked with the read-only toast.
    - [ ] Rules reject an editor update when the state isn't `changes_requested`, or when it changes `views` or `revenueCents`.
  - **Deploy needs:** Pages + rules.
  - **Open questions:** Should old revision files be deleted when the short goes live? (See FEAT-012.)
  - **Note:** BUG-012 (22d154d) already added `resubmitFinalCut` in `dashboardService.ts`, a `ResubmitCut` control in `Queue.tsx`, and an editor update branch in `firestore.main.rules`. Extend those (add `revision` and `revisions`) rather than adding a second path.

- [ ] FEAT-002 (priority: P1, effort: M) Auto posting slots: approved cuts post themselves at fixed times
  - **Why:** The owner is the bottleneck. Every short waits for someone to press Post. Fixed slots (for example 12:00 and 18:00 ET) keep a steady daily cadence, which matters for Shorts, and free the owner from daily posting.
  - **Spec:**
    - **Config, `ytagent_config/dashboard.posting`:**

      ```
      {
        enabled: boolean,
        timeZone: "America/New_York",
        slots: ["12:00", "18:00"],
        privacy: "public",
        requireApproval: true,
        order: "fifo" | "alternate_editors"
      }
      ```

    - **New scheduled function `ytagentAutoPost`** (every 10 minutes, `functions/src/autopost.ts`):
      1. If `posting.enabled` is true and YouTube is connected, find the next slot time `T` in `posting.timeZone` (use `Intl.DateTimeFormat`, no extra dependency) such that `now >= T` and `now < T + 30 min`.
      2. Skip if a video already has `youtube.slotAt == T.toISOString()`.
      3. Otherwise pick the next eligible cut: `review.state == "approved"` (when `requireApproval`), `status` in `submitted` or `ready`, `youtube.uploadState` in `not_started` or `failed`. Order by `submittedAt` (or alternate editors by whoever posted least recently).
      4. In a transaction, set `youtube.slotAt = T`, `youtube.scheduledBy = "auto"`, `youtube.privacyStatus = posting.privacy`, `youtube.title = youtube.title ?? title`, `youtube.description = youtube.description ?? DEFAULT_DESCRIPTION`, `youtube.publishAt = null`, `youtube.uploadState = "queued"`, `youtube.queuedAt = now`, and `status = "queued"`. The existing `ytagentPostQueuedShort` trigger uploads it.
      - This design uploads at slot time rather than pre-scheduling on YouTube. Changing an already-uploaded video's schedule would need `youtube.force-ssl` scope; this way nothing on YouTube needs editing, and unscheduling is just a Firestore change before the slot.
    - **Upcoming slots preview:** Computed client-side by the same ordering. In Queue (owner), show "Next up: <title> · Tue 12:00 PM" above the editor tabs, plus a **Hold** toggle per cut (`youtube.hold: boolean`; the function skips held cuts).
    - **Settings:** Add a "Posting slots" card with an enabled toggle, time-zone select, a slot list (add/remove `HH:MM`), privacy, and a requireApproval checkbox. Warn when `slots.length > 6` (quota).
  - **Files likely touched:** `functions/src/autopost.ts` (new), `functions/src/index.ts`, `functions/src/upload.ts` (export `DEFAULT_DESCRIPTION`, or duplicate it in shared), `src/types.ts` (`PostingConfig`, `YouTubeMeta.slotAt`, `scheduledBy`, `hold`), `src/config/defaults.ts`, `src/services/dashboardService.ts` (normalize), `src/components/Settings.tsx`, `src/components/Queue.tsx`, `src/lib/sampleData.ts`.
  - **Acceptance criteria:**
    - [ ] With two slots and two approved cuts, each slot posts exactly one cut, even when the function runs several times within the window (idempotent on `slotAt`).
    - [ ] Held and unapproved cuts are skipped.
    - [ ] When no cut is eligible, the slot is skipped, and `ytagent_youtube/status.lastError` gets "No approved cut for the 12:00 slot" (also feeds FEAT-006).
    - [ ] Settings validates `HH:MM` and blocks saving in Sample mode.
    - [ ] Daylight-saving-time changes are handled because slot times are computed in `posting.timeZone`.
  - **Deploy needs:** Pages + functions (new scheduled function; Cloud Scheduler is already in use).
  - **Open questions:** Which slot times? One public slot per editor per day, or a pooled channel cadence? Should the partner's approval alone be enough?

- [ ] FEAT-003 (priority: P1, effort: M) View history: snapshots every sync, plus 1h / 24h / 7d views and growth charts
  - **Why:** "Views" today is just a lifetime number. The owner can't tell a breakout from a slow burner, or compare editors fairly (older shorts always win). This is the foundation for FEAT-004 milestones, FEAT-008, FEAT-009, and FEAT-010.
  - **Spec:**
    - **Snapshots:** Add subcollection `ytagent_videos/{videoDocId}/snapshots/{yyyyMMddHHmm}` with fields `{ at: string, views: number, likes: number, comments: number }`. Write it in `syncYouTube` for every video updated, but only while the video is under 30 days old. After that, write at most one snapshot a day: skip if the latest snapshot `at` is less than 20 hours old. Store `youtube.lastSnapshotAt` on the parent to decide without reading.
    - **Fresh-shorts sync:** New scheduled function `ytagentFreshSync` runs every 30 minutes. It syncs only videos where `youtube.publishedAt` is within the last 48 hours: `videos.list` at 1 unit per 50 ids, no revenue, no auto-link. That makes the 1h and 6h numbers meaningful. Factor the per-video update in `sync.ts` into `syncVideos(docs)` so both jobs share it.
    - **Checkpoints on the parent doc (cheap to list):** `stats: { views1h, views6h, views24h, views7d, views28d }`, each `number | null`. Fill each once, in the first sync after `publishedAt + window` (use the snapshot closest to the boundary, interpolating linearly between the two snapshots around it).
    - **UI:**
      - VideoLog rows get a "24h / 7d" line and a sparkline (inline SVG, no chart library) loaded lazily when a row expands.
      - A new "Growth" panel on Overview shows views per day for the channel over the last 30 days: sum the daily deltas of snapshots via a `collectionGroup("snapshots")` query where `at >= now - 30d`, owner and partner only.
    - **Rules:** Add `match /ytagent_videos/{videoId}/snapshots/{snap} { allow read: if ytCanOversee() || (ytIsEditor() && get(/databases/$(database)/documents/ytagent_videos/$(videoId)).data.editorEmail == email()); allow write: if false; }`. Add a collection-group rule `match /{path=**}/snapshots/{snap} { allow read: if ytCanOversee(); }`.
    - **Index:** Add `firestore.indexes.json` for `collectionGroup snapshots` ordered by `at`, and register it in `firebase.json`.
  - **Files likely touched:** `functions/src/sync.ts`, `functions/src/index.ts`, `src/types.ts` (`VideoStats`), `src/services/dashboardService.ts` (`subscribeSnapshots(videoId)`, `normalizeVideo`), `src/components/VideoLog.tsx`, `src/components/Overview.tsx`, new `src/components/Sparkline.tsx`, `firestore.main.rules`, `firebase.json`, new `firestore.indexes.json`, `src/lib/sampleData.ts` (fake snapshots).
  - **Acceptance criteria:**
    - [ ] After two syncs, a live short has two snapshot docs. A short older than 30 days gets at most one a day.
    - [ ] `stats.views24h` is filled once and never overwritten.
    - [ ] The extra quota from `ytagentFreshSync` is under 200 units a day at current volume.
    - [ ] Editors can read only their own shorts' snapshots (check with the rules emulator, or by reasoning documented in the PR).
    - [ ] Sample mode shows plausible sparklines.
  - **Deploy needs:** Pages + functions + rules + indexes (`firebase deploy --only functions:ytagent,firestore`).
  - **Open questions:** Is a 30-minute fresh sync acceptable, or does the owner want exact "first hour" numbers? (That needs a 15-minute cadence, still cheap.)

- [ ] FEAT-004 (priority: P1, effort: L) Editor pay ledger: rates, milestone bonuses, revenue share, owed vs paid, monthly statements, CSV
  - **Why:** The partner role is described as "oversees payments" and the Settings copy says partners see "every … payment", but no payment data exists. Paying two editors per short with bonuses is the main bookkeeping chore and a trust point with them.
  - **Spec:**
    - **Pay terms per editor in config:** `editors[].pay = { perShortCents: number, milestones: Array<{ views: number, bonusCents: number, window: "lifetime" | "7d" }>, revSharePct: number }`. Default `{ perShortCents: 0, milestones: [], revSharePct: 0 }`.
    - **Earnings, `ytagent_ledger/{entryId}`:** Fields `{ editorId, editorEmail, editorName, videoId: string | null, kind: "per_short" | "milestone" | "rev_share" | "adjustment", amountCents: number, earnedAt: string, month: "YYYY-MM", note: string, createdBy: string, createdAt: string }`. Deterministic ids make generation idempotent:
      - `${videoId}_per_short`: earned when the short first becomes `live`, `earnedAt = uploadDate`
      - `${videoId}_ms_${views}`: when `views` (or `stats.views7d` for the `7d` window, which needs FEAT-003) crosses the threshold
      - `${editorId}_${month}_revshare`: `revSharePct` × sum of that editor's shorts' revenue earned in the month. Because revenue is lifetime-cumulative, use the delta since the previous month's stored `revenueBaseCents` on each video, kept in `pay.revenueBaseCents` and `pay.revenueBaseMonth` on the video doc.
      - `adjustment_${uuid}`: manual entries
    - **Payments, `ytagent_payments/{id}`:** Fields `{ editorId, editorEmail, amountCents, paidAt, method: "paypal" | "wise" | "bank" | "other", reference: string, month: "YYYY-MM" | null, note, createdBy, createdAt }`.
    - **Generation:** A new scheduled function `ytagentAccruePay` runs daily at 06:00 ET (and as a callable for "Recalculate now", owner only). It creates any missing deterministic entries. Doing this on the server keeps money math in one place and makes the ledger write-protected.
    - **UI:** A new nav item **Payments**, visible to owner, partner, and editors (editors see only their own):
      - Per editor: owed = sum(ledger) − sum(payments), this month's earned, and last paid.
      - Month selector with a statement table (date, short title, kind, amount) and a total.
      - **Record payment** (owner only), **Add adjustment** (owner only), and **Download CSV** (`date,editor,short,kind,amount_usd,note`, built client-side).
    - **Rules:** For `ytagent_ledger` and `ytagent_payments`, allow read if `ytCanOversee() || (ytIsEditor() && resource.data.editorEmail == email())`. On `ytagent_ledger`, allow create if `isOwner() && request.resource.data.kind == 'adjustment'` (functions write the rest). On `ytagent_payments`, allow create, update, delete if `isOwner()`.
    - **Settings:** In each editor row, add an expandable "Pay" section with rate, milestones (views → bonus), and rev-share %.
  - **Files likely touched:** `src/types.ts`, `src/config/defaults.ts`, `src/services/dashboardService.ts` (normalize pay, subscribe ledger and payments), new `src/components/Payments.tsx`, `src/components/NavBar.tsx`, `src/App.tsx`, `src/components/Settings.tsx`, `src/lib/sampleData.ts`, new `functions/src/pay.ts`, `functions/src/index.ts`, `firestore.main.rules`.
  - **Acceptance criteria:**
    - [ ] Setting $5 per short makes each live short produce exactly one `per_short` entry, even after many runs.
    - [ ] A 100k-views milestone fires once.
    - [ ] Recording a payment reduces owed. CSV totals match the on-screen total.
    - [ ] An editor sees only their own statement. The partner sees everything but can't record payments, unless the open question below changes that.
    - [ ] Removing an editor keeps their ledger visible under "Former editors".
    - [ ] Sample data shows a realistic month.
  - **Deploy needs:** Pages + functions + rules.
  - **Open questions:**
    - What are the actual pay terms? (Per short, milestones, rev share?)
    - Can the partner mark payments as paid, or only view?
    - Should editors see channel revenue at all? Today they see "Money earned" for their shorts on Overview.
    - Which currency do editors get paid in?

- [ ] FEAT-005 (priority: P1, effort: S) Pace tracker: who's behind quota, and which queues are running dry
  - **Why:** The Settings promise is "1 short/day per editor", but nothing shows whether that's happening, or whether the owner has sent enough inspiration links to keep editors busy.
  - **Spec:**
    - **Config:** `cadence.weekStartsOn: 1` (Monday) and `cadence.timeZone: "America/New_York"`. There's no new collection; everything is computed from existing `videos` and `inspirations`.
    - **Per active editor:**
      - `expected = shortsPerEditorPerDay × days elapsed this week` (including today after 18:00 local, otherwise through yesterday)
      - `submitted` = cuts with `createdAt` this week (count every revision once, using `revision === 1` creation)
      - `behind = max(0, expected - submitted)`
      - `streak` = consecutive days with at least `shortsPerEditorPerDay` submissions
      - `runway` = open links (assigned or in_progress) ÷ `shortsPerEditorPerDay`, in days
    - **UI:**
      - Overview editor cards get a "This week 4/5 · behind 1" chip (amber when behind ≥ 1, red when ≥ 3) and "Runway 2 days" (amber when < 3).
      - Queue tabs get a red dot when behind.
      - The owner's Queue shows "Send Editor 2 more links: only 1 day of runway" above AddInspiration.
    - **Logic:** Put it in a pure function `paceFor(editor, videos, inspirations, cadence, now)` in `src/lib/stats.ts`, with unit tests.
  - **Files likely touched:** `src/lib/stats.ts`, `src/lib/stats.test.ts` (new), `src/components/Overview.tsx`, `src/components/Queue.tsx`, `src/types.ts`, `src/config/defaults.ts`, `src/components/Settings.tsx` (time-zone select).
  - **Acceptance criteria:**
    - [ ] The numbers match by hand for the Sample data.
    - [ ] Time-zone boundaries are tested (a submission at 23:30 ET counts for that day).
    - [ ] Editors see their own pace. Owner and partner see everyone's.
  - **Deploy needs:** Pages only.
  - **Open questions:** Should weekends count toward the quota?

- [ ] FEAT-006 (priority: P1, effort: M) Notifications through a Discord webhook, plus a daily partner digest
  - **Why:** Today everyone has to open the dashboard to learn that a cut was submitted, reviewed, or failed to upload. Upload failures (quota, revoked token) are time-sensitive. A shared Discord channel reaches all four people with one secret and no per-user setup. Email (SendGrid or Resend) and Telegram can come later.
  - **Spec:**
    - **Secret:** `YTAGENT_DISCORD_WEBHOOK_URL`, set with `firebase functions:secrets:set`.
    - **Settings:** `config.notifications = { cutSubmitted: true, reviewDone: true, uploadResult: true, behindPace: true, dailyDigest: true, digestHour: 9 }`, with toggles in Settings.
    - **New functions in `functions/src/notify.ts`, sharing a `postDiscord(content, embeds?)` helper:**
      - `ytagentNotifyOnVideoCreated`: `onDocumentCreated("ytagent_videos/{id}")` posts "🎬 Editor 1 submitted *Title* (v1)", with a dashboard link (`DASHBOARD_URL?section=queue&editor=<id>`, which needs POL-005).
      - `ytagentNotifyOnVideoUpdated`: `onDocumentUpdated`. On `review.state` change, post "✅ Approved by partner" or "✏️ Changes requested: <note>". On `youtube.uploadState` → `uploaded`, post "📤 Posted: <shorts url>". On → `failed`, post "⚠️ Upload failed: <error>".
      - `ytagentDailyDigest`: `onSchedule` at `digestHour` ET. Post yesterday's posts with views at 24h (FEAT-003), cuts waiting for review, editors behind pace (FEAT-005 logic duplicated in functions or shared through a tiny `functions/src/pace.ts`), runway warnings, and the last sync error.
    - Never include file URLs or emails in messages; use names only.
  - **Files likely touched:** new `functions/src/notify.ts`, `functions/src/index.ts`, `functions/src/shared.ts` (secret), `src/types.ts`, `src/components/Settings.tsx`, `src/config/defaults.ts`, `FIREBASE_SETUP.md` (webhook setup steps).
  - **Acceptance criteria:**
    - [ ] Each event posts exactly once (the update trigger compares before and after).
    - [ ] A disabled toggle suppresses the post.
    - [ ] A missing secret logs a warning and doesn't throw.
    - [ ] The digest skips empty sections and posts "Quiet day" if there's nothing.
  - **Deploy needs:** functions + new secret `YTAGENT_DISCORD_WEBHOOK_URL`.
  - **Open questions:** Discord, Telegram, or email? Do editors get pinged individually (needs per-user Discord ids or emails)?

### P2

- [ ] FEAT-007 (priority: P2, effort: M) Inspiration inbox: title and thumbnail preview, duplicate warning, bulk paste, auto-assign
  - **Why:** The owner sends links to copy every day. A bare URL list gives editors no context, and nothing stops the same viral short being sent twice (or to both editors).
  - **Spec:**
    - **oEmbed:** YouTube (`https://www.youtube.com/oembed?url=<url>&format=json`) and TikTok (`https://www.tiktok.com/oembed?url=<url>`) both return CORS headers for this origin (verified 2026-12-02), so fetch client-side on paste. Store `title: string | null`, `authorName: string | null`, `thumbnailUrl: string | null`, `platform: "youtube" | "tiktok" | "instagram" | "other"`, and `canonicalUrl: string` on `ytagent_inspirations/{id}`. Instagram has no public oEmbed, so store `platform` only.
    - **Duplicate check:** Compute `canonicalUrl` (YouTube becomes `https://www.youtube.com/shorts/{id}`; strip query params). Before adding, warn "Already sent to Editor 1 on Nov 30 (submitted)" if any inspiration or `video.inspirationUrl` has the same `canonicalUrl`. Offer "Send anyway".
    - **Bulk paste:** Add a textarea mode where each line is a URL with optional ` | note`. A preview table shows per-line status (ok / duplicate / invalid). Add all at once with `writeBatch`.
    - **Assign:** An "Assign to" select with each editor plus **Auto (balance runway)**, which picks the editor with the fewest open links.
    - **Cards:** InspirationCard shows the thumbnail (16:9 crop with `object-cover`, `loading="lazy"`), title, and author. Keep the URL as a small secondary link.
    - **Rules:** None needed (owner create already allowed). Existing editor update rule is unchanged.
  - **Files likely touched:** `src/components/Queue.tsx` (split `AddInspiration` into `src/components/InspirationComposer.tsx`), new `src/lib/links.ts` (`canonicalizeUrl`, `detectPlatform`, `fetchOEmbed`), `src/services/dashboardService.ts` (`createInspirations(batch)`), `src/types.ts`, `src/lib/sampleData.ts`.
  - **Acceptance criteria:**
    - [ ] Pasting a YouTube Shorts link shows its title and thumbnail within 1 s. An oEmbed failure still allows adding.
    - [ ] The same short with `?si=` or `?feature=share` is flagged as a duplicate.
    - [ ] Bulk-pasting 10 lines creates 10 docs in one batch.
    - [ ] Sample mode is blocked.
  - **Deploy needs:** Pages only.

- [ ] FEAT-008 (priority: P2, effort: M) Deeper analytics: average view %, watch time, subscribers gained, shares
  - **Why:** For Shorts, retention (average percentage viewed) and shares predict reach better than raw views, and they show editors what to fix. The connected token already has `yt-analytics.readonly`.
  - **Spec:**
    - In `syncYouTube`, after revenue, query YouTube Analytics `reports.query` with `ids: channel==MINE`, `dimensions: video`, `metrics: averageViewPercentage,averageViewDuration,estimatedMinutesWatched,subscribersGained,shares,likes`, filtered to the linked video ids in batches of 200, from each video's publish date to today.
    - Store on the video doc: `analytics: { avgViewPct: number, avgViewSec: number, minutesWatched: number, subsGained: number, shares: number, syncedAt: string }`.
    - These calls don't use Data API quota; Analytics has its own generous quota.
    - **UI:** VideoLog rows show "Avg viewed 87% · +12 subs · 34 shares". Overview editor cards show the median avg-viewed % over the last 30 days. The CutCard for the same editor shows "Your last 5 averaged 81% viewed" as a coaching nudge.
  - **Files likely touched:** `functions/src/sync.ts`, `src/types.ts`, `src/services/dashboardService.ts`, `src/components/VideoLog.tsx`, `src/components/Overview.tsx`, `src/lib/sampleData.ts`.
  - **Acceptance criteria:**
    - [ ] Metrics fill after sync for a channel with Analytics access.
    - [ ] When Analytics returns 403 or empty, existing behavior is unchanged and the note is shown once.
    - [ ] Values never regress to 0 when a row is missing.
  - **Deploy needs:** Pages + functions.

- [ ] FEAT-009 (priority: P2, effort: S) Editor leaderboard and monthly recap (depends on FEAT-003)
  - **Why:** It gives two editors a light, fair comparison. Using 7-day views removes the bias toward older shorts. The partner gets a one-glance monthly view.
  - **Spec:**
    - Add an Overview panel "This month", owner and partner only. Editors see only their own row plus rank.
    - Per editor, show: shorts posted, median `stats.views7d`, best short (title + views7d, linked), avg viewed % (FEAT-008, if present), and on-time rate (FEAT-005).
    - Month picker (last 6 months). Computed client-side; no new data.
  - **Files likely touched:** `src/components/Overview.tsx` (or new `src/components/Leaderboard.tsx`), `src/lib/stats.ts`.
  - **Acceptance criteria:**
    - [ ] Shorts posted under 7 days ago show "pending" instead of being ranked.
    - [ ] Ties are broken by shorts posted.
    - [ ] Inactive editors appear for past months.
  - **Deploy needs:** Pages only.

- [ ] FEAT-010 (priority: P2, effort: S) Format tags and inspiration-source performance
  - **Why:** RPM Trivia runs repeatable formats ("Guess the redline", "Engine sound", "Name that badge"). Knowing which formats and which inspiration sources produce the best 7-day views tells the owner what to send next. This is more actionable here than generic "best posting time".
  - **Spec:**
    - Add `format: string | null` on `ytagent_videos` and `ytagent_inspirations`, chosen from `config.formats: string[]` (managed in Settings).
    - The owner tags a link when sending it, and the cut inherits it on submit (`inspiration.format`).
    - Add `sourceChannel: string | null` from oEmbed `author_name` (FEAT-007).
    - A new VideoLog view "By format" groups by `format`, showing count, median views7d, and best short. A "By source" view groups by `sourceChannel`.
    - Rules: allow editors to set `format` on create (it's already within their create permission).
  - **Files likely touched:** `src/types.ts`, `src/components/Queue.tsx`, `src/components/SubmitCut.tsx`, `src/components/VideoLog.tsx`, `src/components/Settings.tsx`, `src/services/dashboardService.ts`.
  - **Acceptance criteria:**
    - [ ] Tags persist through submit.
    - [ ] Grouped stats match the per-video rows.
    - [ ] Untagged shorts appear under "Untagged".
  - **Deploy needs:** Pages only.

- [ ] FEAT-011 (priority: P2, effort: S) File checks on submit: 9:16, 3 minutes or less, resolution, size
  - **Why:** It catches wrong exports (16:9, 720p, or over 3 minutes, which YouTube won't classify as a Short) before review, saving a round trip.
  - **Spec:**
    - Before upload, load the file into a hidden `<video>` with `URL.createObjectURL`, then read `videoWidth`, `videoHeight`, and `duration` on `loadedmetadata`.
    - **Block:** duration over 180 s, or size of 2 GB or more.
    - **Warn (allow with confirm):** aspect ratio not within 2% of 9:16; height under 1920 (or width under 1080); duration under 5 s.
    - Store `media: { width, height, durationSec }` on the video record and show "1080×1920 · 0:42" on the CutCard. If metadata can't load (some codecs), allow the upload with a note.
  - **Files likely touched:** `src/components/SubmitCut.tsx` (or the FEAT-001 `FileDrop.tsx`), new `src/lib/media.ts`, `src/types.ts`, `src/services/dashboardService.ts` (`buildVideoRecord`), `src/components/Queue.tsx`.
  - **Acceptance criteria:**
    - [ ] A 16:9 file shows a warning.
    - [ ] A 4-minute file is blocked.
    - [ ] Metadata is shown to reviewers.
    - [ ] Works for mp4 and mov in Chrome and Safari.
  - **Deploy needs:** Pages only.

- [ ] FEAT-012 (priority: P2, effort: S) Storage cleanup after posting
  - **Why:** Final cuts (10-200 MB each, 2 a day) pile up in the shared personal-site bucket forever, and Storage costs grow linearly. Once a short has been live for a while, the file is redundant.
  - **Spec:**
    - New scheduled function `ytagentCleanupStorage`, daily at 04:00 ET.
    - For videos with `status == "live"`, `youtube.videoId` set, `youtube.syncedAt` within the last 7 days (proves it still exists), and `uploadDate` older than `config.storage.keepDays` (default 30): delete the `storagePath` file and every `revisions[].storagePath`.
    - Set `storageDeletedAt: string` and keep `storagePath` for history.
    - In the UI, "Open final cut" becomes "File removed after posting · Watch on YouTube".
    - Add a Settings field "Delete final cuts N days after they go live (0 = never)".
  - **Files likely touched:** new `functions/src/cleanup.ts`, `functions/src/index.ts`, `src/types.ts`, `src/components/Queue.tsx`, `src/components/VideoLog.tsx`, `src/components/Settings.tsx`.
  - **Acceptance criteria:**
    - [ ] Nothing is deleted when `keepDays` is 0, when the video is unlisted or private, or when the last sync reported "Not found on YouTube".
    - [ ] Running it twice is a no-op.
  - **Deploy needs:** functions.
  - **Open questions:** Should the owner keep masters elsewhere (Drive) before deletion?

- [ ] FEAT-013 (priority: P2, effort: M) Activity log
  - **Why:** With four people touching the same records, "who approved this?", "who changed the revenue?", and "when did Editor 2 get removed?" come up quickly, especially once money is tracked (FEAT-004).
  - **Spec:**
    - Collection `ytagent_activity/{autoId}` with fields `{ at, actorEmail, actorRole, action: "video.created" | "video.reviewed" | "video.queued" | "video.posted" | "video.edited" | "video.deleted" | "inspiration.created" | "inspiration.status" | "config.saved" | "payment.recorded" | ..., targetType: "video" | "inspiration" | "config" | "payment", targetId, summary: string, diff: Record<string, { from: unknown, to: unknown }> | null }`.
    - Written server-side by `onDocumentWritten` triggers on `ytagent_videos`, `ytagent_inspirations`, `ytagent_config`, and `ytagent_payments`. The actor comes from a client-written `lastActorEmail` field added to every client write in `dashboardService.ts`; functions write as `"system"`.
    - **Rules:** read by `ytCanOversee()`; write `false`.
    - **UI:** New section "Activity" (owner and partner). Shows the latest 100, filterable by person and type. VideoLog rows get a "History" disclosure filtered by `targetId`.
  - **Files likely touched:** new `functions/src/activity.ts`, `functions/src/index.ts`, `src/services/dashboardService.ts`, new `src/components/Activity.tsx`, `src/components/NavBar.tsx`, `src/App.tsx`, `firestore.main.rules`.
  - **Acceptance criteria:**
    - [ ] Every review, post, edit, and settings save produces one entry with the right actor.
    - [ ] Sync-only field changes (views, likes, syncedAt) are not logged.
  - **Deploy needs:** Pages + functions + rules.

### P3

- [ ] FEAT-014 (priority: P3, effort: M) Best posting time (needs about 60 posted shorts and FEAT-003)
  - **Why:** It's useful later, but with two posts a day and a small sample the signal is mostly noise. Revisit after FEAT-002 has run for 1-2 months.
  - **Spec:**
    - Group live shorts by posting hour and weekday in `posting.timeZone`. Show median `stats.views24h` per bucket on a heatmap (7×24 grid, inline SVG) in a new Overview panel. Grey out buckets with fewer than 3 shorts.
    - Optionally pull the YouTube Analytics `day` dimension for channel-level views-by-day.
  - **Files likely touched:** `src/components/Overview.tsx`, `src/lib/stats.ts`.
  - **Acceptance criteria:**
    - [ ] Buckets with fewer than 3 shorts are visually marked "not enough data".
    - [ ] Shows "Suggest slots" only when 2 buckets are clearly better (more than 1.5× the median).
  - **Deploy needs:** Pages only.

- [ ] FEAT-015 (priority: P3, effort: M) AI title and hashtag suggestions
  - **Why:** It might save a minute per post and A/B ideas, but trivia titles are short and formulaic, it needs a paid LLM key, and bad suggestions add review friction. Low value for the effort right now.
  - **Spec:**
    - Callable `ytagentSuggestTitles({ videoId })`, owner only, with secret `YTAGENT_OPENAI_API_KEY` (or another provider). Input: the cut's title, format tag, the inspiration's oEmbed title, and the 10 best-performing past titles by views7d.
    - Return 5 titles of 60 characters or fewer and a hashtag line.
    - UI: a "Suggest" button next to "YouTube title" in UploadControls. Clicking a suggestion fills the field.
  - **Files likely touched:** new `functions/src/suggest.ts`, `src/components/Queue.tsx`, `src/services/youtubeUpload.ts`.
  - **Acceptance criteria:**
    - [ ] Suggestions are 100 characters or fewer and contain no `<` or `>` (`cleanTitle` rules).
    - [ ] The button is hidden when the secret is missing.
  - **Deploy needs:** functions + new secret.
  - **Open questions:** Which provider and budget?

- [ ] FEAT-016 (priority: P3, effort: S) Cross-posting checklist for TikTok and Instagram Reels (manual)
  - **Why:** Full API cross-posting means TikTok Content Posting API app review and audit, and Instagram Graph API with a Business account plus a public video URL. That's high effort for a 2-editor channel. A manual checklist gets most of the value.
  - **Spec:**
    - Add `crossPosts: { tiktok: { url: string | null, postedAt: string | null }, instagram: { url: string | null, postedAt: string | null } }` on `ytagent_videos`.
    - VideoLog rows get a **Download file** button (`getDownloadURL` with the `download` attribute) and two "Paste TikTok/Reels link" inputs (owner only).
    - Overview shows "Not cross-posted yet: 4".
  - **Files likely touched:** `src/types.ts`, `src/services/dashboardService.ts`, `src/components/VideoLog.tsx`, `src/components/Overview.tsx`.
  - **Acceptance criteria:**
    - [ ] Links are validated per platform host.
    - [ ] Sample mode is blocked.
  - **Deploy needs:** Pages only.
  - **Open questions:** Does the owner cross-post at all today? If the answer becomes "yes, daily", a follow-up could add the TikTok API.

- [ ] FEAT-017 (priority: P3, effort: S) Editor invite links
  - **Why:** It's minor with two editors, since the owner already types the email in Settings. An invite flow mainly helps with turnover.
  - **Spec:**
    - Owner clicks "Invite editor", which creates `ytagent_invites/{token}` with fields `{ role: "editor" | "management_partner", personId, createdAt, expiresAt, usedBy: string | null }`.
    - The link is `…/?invite=<token>`. After Google sign-in, callable `ytagentAcceptInvite({ token })` writes the signed-in verified email into the matching person in config (function, admin SDK) and marks the invite used.
    - Rules: `ytagent_invites` read and write `false` (callable only).
  - **Files likely touched:** new `functions/src/invite.ts`, `functions/src/index.ts`, `src/components/Settings.tsx`, `src/App.tsx`, `firestore.main.rules`.
  - **Acceptance criteria:**
    - [ ] An invite works once and expires after 7 days.
    - [ ] The owner email can't accept.
    - [ ] Duplicate emails are rejected.
  - **Deploy needs:** Pages + functions + rules.

---

## Polish / UX notes

- [ ] POL-001 Add a favicon and app icons. `public/` has no `favicon.ico` or `logo192.png`, so every load logs a 404, and `manifest.json` has no `icons`. Add `og:title`, `og:description`, and `og:image` meta for link previews in Discord and iMessage.
- [ ] POL-002 The upload form puts privacy "Public" next to a Publish-at time, but the server forces `private` until the publish time (`functions/src/upload.ts:72`). When `publishAt` is set, disable the privacy select and show "Private until <time>, then public". Also show the time zone next to the datetime-local input (`Queue.tsx:338`).
- [ ] POL-003 On mobile the CutCard is one very long column (review form, post form, and manual link). Collapse "Post to RPM Trivia" and "Posted it yourself?" behind disclosure buttons, and keep Approve and Request changes visible.
- [ ] POL-004 Label the unlabeled inputs: the Settings person name and email inputs (`Settings.tsx:205-212`, add `aria-label="Editor name"` / `"Google email"`) and the Queue manual-link URL and date (`Queue.tsx:363-369`).
- [ ] POL-005 Put the current section in the URL (`?section=queue&editor=<id>` or `#/queue`), so reloads, the Back button, and notification links (FEAT-006) land on the right screen. Today `AppContext` always starts on `overview`.
- [ ] POL-006 Tab counts run into the label for screen readers ("Editor 13"). Wrap the count in `<span aria-label="3 open">` and use a pill style. `text-gray-400` counts (`ui.tsx:94`) fail WCAG contrast; use `text-gray-500`.
- [ ] POL-007 Mobile header shows only the hamburger, with no channel name or current page. Show `config.channel.name` and the section title in a slim top bar under `lg`.
- [ ] POL-008 Signed-out view has two "Sign in" buttons (nav and hero). Hide the nav one when `SignInGate` is shown.
- [ ] POL-009 Settings: warn under Pace when `active editors × shorts per day > 6`: "YouTube's default API quota allows about 6 uploads a day. Request more quota or post some by hand."
- [ ] POL-010 Settings: validate Channel id (`/^UC[A-Za-z0-9_-]{22}$/`) and Channel URL. A typo breaks Connect with a confusing channel-mismatch error.
- [ ] POL-011 Settings draft is replaced whenever the config snapshot changes (`Settings.tsx:16-18`), which can wipe unsaved edits. Track a `dirty` flag and only resync when not dirty, or show "Settings changed elsewhere, reload?".
- [ ] POL-012 The management partner description says "Sees every queue, video, and payment", but there are no payments until FEAT-004. Reword it until then.
- [ ] POL-013 After a failed upload, `fail()` sets `status: "ready"` even if the cut was never reviewed (`upload.ts:55`). Keep the previous status, or at least don't mark it ready.
- [ ] POL-014 VideoLog orders by `uploadDate || submittedAt`, so unposted cuts float to the top among posted shorts. Add a filter (All / Posted / Not posted) and sort unposted separately.
- [ ] POL-015 Show "Last synced 2 h ago" relative time and a warning chip when `lastSyncAt` is more than 6 h old (the scheduled sync may be failing silently).
- [ ] POL-016 `Queue` "Remove" link, `VideoLog` "Remove", and Settings "Remove" use `window.confirm`. Replace them with an inline confirm or an undo toast for consistency and mobile friendliness.
- [ ] POL-017 Add `Content-Security-Policy` via a `<meta http-equiv>` in `public/index.html`, allowing self, Firebase, googleapis, the Google Fonts and YouTube/TikTok oEmbed domains, and `*.firebasestorage.app` (GitHub Pages can't set headers).

---

## Done

- [x] BUG-001 (severity: high) Editor email with stray whitespace locks the editor out of their queue and Submit (done in 17d92a1). Emails are trimmed and lowercased in `withDerivedEmails` (on save and on read), and `currentEditor` compares normalized emails.
- [x] BUG-002 (severity: high) A short stuck in `uploading` can't be recovered, and sync never links it (done in 7523990). `youtube.uploadStartedAt` added to the type and normalizer. The card shows "This upload looks stuck" with Reset after 15 min (queued or uploading). Sync links `uploading` records more than 20 min old. Deploy: functions.
- [x] BUG-003 (severity: high) Money and views typed with symbols are silently saved as 0 (done in cd18ddc). `parseMoneyInput` / `parseCountInput` in `lib/format.ts` accept `$1,200.50` / `12,000`, and save is refused with a toast otherwise. Inputs get `aria-invalid`.
- [x] BUG-004 (severity: medium) A scheduled post whose time has slipped goes public immediately instead of failing (done in cce5ed7). A requested but invalid or too-soon `publishAt` now fails with the "less than 15 minutes away" message. Deploy: functions.
- [x] BUG-005 (severity: medium) The video edit form overwrites the whole `youtube` map with a stale copy (done in cd18ddc). New `updateVideoFields` writes `youtube.x` field paths. The edit form sends only changed fields, queue/link writes use field paths, and the link field is disabled while posting.
- [x] BUG-006 (severity: medium) Cuts and links from deactivated or removed editors disappear from Queues and Overview (done in a6ae429). `editorRoster` / `editorLabel` in `lib/stats.ts`. Queue tabs include inactive or removed editors with open work (labeled, no Add link form), Videos tabs come from the videos, and Overview has a collapsed "Former editors" section.
- [x] BUG-007 (severity: medium) "Open final cut" is blocked as a popup on iOS Safari and in strict browsers (done in e9c0982). `openFinalCut` opens the tab synchronously, then sets its URL. It closes the tab on error and toasts if pop-ups are blocked. The inline preview stays with FEAT-001.
- [x] BUG-008 (severity: medium, security) Firestore and Storage rules trust `token.email` without `email_verified` (done in 3a3e403). `signedIn()` in `firestore.main.rules` and a new `ytVerified()` in `storage.rules` require `email_verified == true`. Personal-site collections otherwise unchanged. Deploy: rules.
- [x] BUG-009 (severity: medium, temporary) HTTPS isn't live, but the OAuth callback and all links send users to `https://` (done in 4c409cb). `ytagentConnectYouTube` stores the caller's origin (Origin header or `returnTo`, checked against an allowlist of https/http ytagent and http://localhost:3000) in the state doc, and the callback redirects there. Unknown or invalid state still falls back to `DASHBOARD_URL` (https). Deploy: functions.
- [x] BUG-010 (severity: medium, accessibility) Main navigation isn't keyboard or screen-reader accessible (done in 598ea81). Nav buttons and `aria-current` had already landed in 25d55ab. This adds `aria-controls` and closes the menu on Escape.
- [x] BUG-011 (severity: medium) Revenue sync overwrites hand-entered revenue, including with 0 during the Analytics lag (done in a056323). Only rows present in the report are written. Manual revenue over 0 is replaced only by a positive YouTube value (old value kept in `revenueManualCents`). A positive value is never replaced by 0 within 3 days of publish. Only real changes are counted. Deploy: functions.
- [x] BUG-012 (severity: medium) A "Changes requested" cut has no next step and inflates "Waiting to post" (done in 22d154d). Changes-requested cuts are excluded from "Waiting to post" and tab counts and shown as "N need changes". The editor's card shows a red note and "Upload a fixed version", which replaces the file on the same record and resets review to pending. New editor update rule is limited to those fields. Deploy: rules.
- [x] BUG-013 (severity: low) The same YouTube video can be linked to two records, double counting views and revenue (done in 3f4f7dc). Linking (queue and edit form) refuses a video id already on another record. Sync marks the duplicate record with an error. Deploy: functions.
- [x] BUG-014 (severity: low) The YouTube link parser misses Studio links, `youtu.be/ID/`, uppercase schemes, and nocookie embeds (done in 0325407). Parser handles Studio, nocookie embed, `youtu.be/ID/`, and uppercase schemes. Table test in `src/services/youtubeUpload.test.ts`, and test files are excluded from `tsc -p .` (no `@types/jest`).
- [x] BUG-015 (severity: low) The inspiration link form accepts `https://` alone and any non-URL text after the scheme (done in 481e488). `parseLinkInput` requires a real http(s) URL with a dotted host and strips `si`, `feature`, `igsh`, and `utm_*`.
- [x] BUG-019 (severity: low) The Pace input shows negative or decimal results, then save fails silently (done in 04d6e03). Pace is clamped to whole numbers of 0 or more as you type, with `step=1` and helper text.
- [x] BUG-020 (severity: low) A person without an `id` gets a new random id on every snapshot (done in d09e4f8). A missing id falls back to `editor-<index>-<email or name slug>` (or `partner-…`).
- [x] BUG-021 (severity: low) A blocked sign-in popup shows a raw Firebase error and has no fallback (done in 10982f8). `auth/popup-blocked` and unsupported-environment errors fall back to `signInWithRedirect`. Other auth codes get friendly text. Both buttons already shared `signInWithGoogle`.
- [x] BUG-023 (severity: low, security) Anyone can craft a dashboard link that shows an arbitrary error toast (done in 523109c). `connectYouTube` sets `sessionStorage["ytagent:oauthPending"]`. Result params are honored only when it's set, and are always stripped.
- [x] BUG-025 (severity: low) Submit rejects `.mov` files with an empty MIME type and has no client-side limits (done in c4288dd). Shared `lib/videoFile.ts` accepts mp4/m4v/mov/webm by extension when the MIME type is empty, blocks files of 2 GB or more before upload, and caps the title at 100 characters with a counter.

---

## New ideas (2026-12-02 pass)

Implementing agent: this section is your queue. Pick the top unchecked IDEA, implement only that item, then change `- [ ]` to `- [x]` and append `(done in <short commit hash>)`.
Where an IDEA names a FEAT, ship the IDEA and leave the FEAT unchecked. FEAT-001 through FEAT-017 are the larger designs (full ledger, auto-posting, snapshot charts, Discord) and are not this pass.
Follow "How to use this file" for style, type checks, and Sample-data writes through `guardWrite()`. Do not deploy Firebase yourself; put the IDEA's deploy line in the commit message.
Skip an IDEA that depends on an unchecked IDEA. Do not re-open a bug that is already in Done.
Node 22 for the type checks is `export PATH="$HOME/.nvm/versions/node/v22.21.1/bin:$PATH"`.

The Money page already shows monthly YouTube earnings, the editor split, unclaimed cents, the gap, and CSV. The video log is already a vertical Shorts grid. Do not rebuild either.

- [x] IDEA-001 (priority: P1, effort: M) Editor pay: a rate per short, what is owed, and what was paid (done in 4ad1cb8).
  - **Why:** Settings tells the partner they can see payments, and the Money page never answers "what do we owe Editor 2?". Channel earnings, the editor split, and CSV are already there. Rates, owed, and paid are not. This is the manual board for two editors. It is not FEAT-004: no milestones, no revenue share, no scheduled accrual function, no `ytagent_ledger`.
  - **Spec:**
    - **Rate, on each editor in `ytagent_config/dashboard`:** `editors[].pay = { perShortCents: number }`, default `0`. Dollars in the input, integer cents stored. Reuse `parseMoneyInput`. Partners have no rate. A rate of 0 is allowed and means "not set".
    - **Lock the rate onto the short so a later rate change does not rewrite history.** Add `editorPayCents: number | null` on `ytagent_videos/{id}` (null until locked). The Pay page shows "N posted shorts have no rate locked" and an owner-only **Lock current rate** button. It writes `editorPayCents` only where it is null, the short has `youtube.videoId`, and `status` is `uploaded` or `live`, using that editor's current `perShortCents`. One short, one lock. The owner can change a single short's `editorPayCents` from its row. Reassigning the editor moves the locked cents with the short.
    - **Payments, `ytagent_payments/{id}`:** `{ editorId, editorEmail, editorName, amountCents, paidAt, method: "paypal" | "wise" | "bank" | "other", note, createdBy, createdAt }`. Amount must be a positive integer of cents.
    - **Adjustments, `ytagent_adjustments/{id}`:** `{ editorId, editorEmail, editorName, amountCents, note, createdBy, createdAt }`. `amountCents` may be negative. Note is required.
    - **Owed is computed, never stored:** earned = sum of locked `editorPayCents` for that editor + sum of that editor's adjustments. Paid = sum of payments. Owed = earned − paid. A cut that is not posted does not count. Deleting a payment or adjustment updates owed immediately.
    - **UI:** Nav item **Pay**, after Money, for owner, partner, and editors. Editors see only their own card. Each card shows the rate, posted shorts that count, earned, paid, and owed. Below that, a month select (America/New_York, labeled "Eastern Time, when it was posted") lists that month's locked shorts (by `uploadDate`), adjustments, and payments (by `paidAt`). Shorts with a lock but no `uploadDate` sit under "No post date" and still count toward owed. **Record payment** and **Add adjustment** are owner-only. **Download CSV** is client-side: `month,editor,kind,title,amount_usd,note` with kinds `per_short`, `adjustment`, `payment`.
    - **Settings:** On each editor row, a "Per short" dollar field saved with the rest of the config.
    - **Rules:** `ytagent_payments` and `ytagent_adjustments`: read if `ytCanOversee()` or `resource.data.editorEmail == email()`; create and delete if `isOwner()`; update false. Editors do not write pay fields on videos (owner update already covers `editorPayCents`).
    - **Sample data:** Editor 1 at $5, two locked shorts, one $10 payment, one $2 adjustment. Pay renders it. Sample mode blocks the button clicks with the read-only toast.
  - **Acceptance criteria:**
    - [ ] Three posted shorts locked at $5 show earned $15. A $10 payment makes owed $5. A −$2 adjustment makes owed $3.
    - [ ] Raising the Settings rate does not change shorts that are already locked. Lock current rate fills only the nulls.
    - [ ] A submitted cut with no YouTube id does not count. An editor sees only their own card and cannot record a payment. The partner sees both cards and cannot record a payment.
    - [ ] A removed editor stays on Pay, labeled the same way Overview labels former editors, for as long as they have locks, payments, or adjustments.
    - [ ] The CSV dollars for one editor match that editor's earned, paid, and owed.
    - [ ] Sample mode writes nothing.
  - **Deploy needs:** Pages + rules (`firebase deploy --only firestore`).

- [ ] IDEA-002 (priority: P1, effort: S) Keep the previous cut when an editor uploads a fix
  - **Why:** `resubmitFinalCut` already replaces the file and clears the review note (`dashboardService.ts`). The previous file path and the note the partner wrote are gone. FEAT-001 also asks for an inline player and a new drop zone. This IDEA only keeps the history the current button throws away.
  - **Spec:**
    - **Data, on `ytagent_videos/{id}`:** `revision: number` (1 on create) and `revisions: Array<{ n: number; storagePath: string; fileName: string; sizeBytes: number; contentType: string; submittedAt: string; reviewNote: string; reviewState: string }>`. The top-level file fields stay "the latest file". Do not delete old Storage objects (that is FEAT-012).
    - **Write:** In `resubmitFinalCut`, before replacing the file, push `{ n: current revision, storagePath, fileName, sizeBytes, contentType, submittedAt, reviewNote: review.note, reviewState: review.state }` and set `revision` to the previous value plus 1. `normalizeVideo` defaults missing `revision` to 1 and `revisions` to `[]`.
    - **Rules:** Extend the editor resubmit branch so the allowed keys also include `revision` and `revisions`, and require `request.resource.data.revision == resource.data.get('revision', 1) + 1`. Reject the write if `review.state` is not `changes_requested`.
    - **UI:** On the CutCard, show `v{revision}` next to the title. When `revisions.length > 0`, a collapsed "Earlier versions" list shows `v1 · <file name> · <date>` and the saved note, with **Open** calling the existing `openFinalCut`. No inline `<video>` player.
    - **Sample:** One sample cut at revision 2 with one earlier entry.
  - **Acceptance criteria:**
    - [ ] Uploading a fix on a changes-requested cut leaves the previous file openable and shows the old note. The card returns to review pending at v2.
    - [ ] A second fix keeps both earlier versions, in order.
    - [ ] An editor cannot write `revision` when the review state is `pending` or `approved`, and cannot change `views` or `editorPayCents` on that write.
    - [ ] Sample mode shows the sample history and blocks a real upload.
  - **Deploy needs:** Pages + rules.

- [ ] IDEA-003 (priority: P1, effort: M) Partner comments on a short
  - **Why:** The review box is one note, and the next approve or resubmit replaces it. A mentor watching two editors needs a thread ("the badge is cropped at 0:04") that stays after the cut is approved and after it is live. This is not the activity log (FEAT-013) and it does not write the inbox from IDEA-004.
  - **Spec:**
    - **Data, subcollection `ytagent_videos/{videoId}/comments/{id}`:** `{ authorEmail, authorName, authorRole: "owner" | "management_partner" | "editor", body, createdAt }`. Body is 1–500 characters, trimmed. No edit.
    - **Who:** Owner and partner can comment on any short. An editor can comment only on a short whose `editorEmail` is theirs, including unclaimed shorts they do not own (they cannot). Comments show on the Queue CutCard (under the review form) and on the Video log detail (under the title), oldest at the bottom.
    - **Composer:** A textarea and a **Comment** button. Each row shows name, role, and time. The author or the owner can delete. Nobody else can.
    - **Rules:** Read if `ytCanOversee()` or the parent video's `editorEmail` is the caller. Create if the caller is owner, partner, or that editor, `authorEmail` equals the caller's verified email, and body length is within 1–500. Update false. Delete if `isOwner()` or `resource.data.authorEmail == email()`.
    - **Leave `review.note` as the official approve / changes message.** Commenting does not change `review.state`.
    - **Sample:** Two comments on one sample short, one from the partner and one from the editor. Sample mode blocks new comments.
  - **Acceptance criteria:**
    - [ ] A partner comment is still there after Approve and after the editor resubmits.
    - [ ] Editor 1 cannot read or write comments on Editor 2's short. Editor 1 can comment on their own posted short from the video log.
    - [ ] A 501-character body is refused in the client and by the rules. An empty body is refused.
    - [ ] Deleting is available to the author and the owner only.
    - [ ] Sample mode writes nothing.
  - **Deploy needs:** Pages + rules.

- [ ] IDEA-004 (priority: P1, effort: S) Warn before a repeated trivia title goes out
  - **Why:** Titles repeat ("Guess the redline"). The queue even tells the owner that a hand-posted short links on its own when the title matches. Nothing warns the editor or the owner while they are typing. This is the warning only. It does not change sync auto-link (still BUG-017) and it is not the inspiration-URL duplicate check (FEAT-007).
  - **Spec:**
    - **Normalize** in `src/lib/titles.ts`: trim, lowercase, drop every character that is not a letter, number, or space, collapse spaces. Empty after normalize means "no comparison".
    - **Compare** the draft to every other video's `title` and `youtube.title`. A hit lists editor name, date (`uploadDate` or `submittedAt`), and status, up to three lines, plus a count if there are more.
    - **Where:** Under the title on Submit, under "YouTube title" in the post form, and a one-line note on the CutCard when the saved title already collides. The first click on Submit or Post does not send. The button label becomes **Submit anyway** or **Post anyway** until the title changes. Linking a URL by hand is not blocked.
    - **Sample:** Two sample shorts that normalize to the same title, so the warning is visible in Sample mode.
  - **Acceptance criteria:**
    - [ ] "Guess the redline!" and "guess the redline" warn. "Guess the redline 2" does not.
    - [ ] The editor sees the collision with the other editor's name and date before the file uploads.
    - [ ] The second click submits or posts exactly once. Editing the title clears the anyway-state.
    - [ ] Sample mode shows the warning and still blocks the write.
  - **Deploy needs:** Pages only.

- [ ] IDEA-005 (priority: P1, effort: S) Late-sync banner, and a stale mark on each short
  - **Why:** Views and the Money page go quiet when the hourly sync dies, and the only clue is a sentence inside the YouTube panel. POL-015 asked for a relative time and a 6-hour chip. This is that warning, placed where the owner and the partner actually look, using the hourly job the panel already describes. Checking this off also checks off POL-015.
  - **Spec:**
    - **Banner** on Overview, above the stat cards, for owner and partner only, when YouTube is connected and any of these is true: `lastSyncAt` is null, `lastSyncAt` is older than 90 minutes, or `lastError` is non-empty. Copy: "YouTube hasn't synced since <absolute time>. Views and money may be old." When `lastError` is set, show it under the sentence. The banner is not shown when Sample data is on (sample sync time is fake). Editors do not see channel sync state.
    - **Per short:** On each Shorts-grid card that has `youtube.videoId`, if `youtube.syncedAt` is null or older than 26 hours, show a "Stale" pill next to the status badge. The detail line keeps the existing "synced <time>" text.
    - **Do not add a new sync function.** The existing Sync now button stays the recovery action; the banner does not have to duplicate it.
  - **Acceptance criteria:**
    - [ ] A `lastSyncAt` of 2 hours ago shows the banner for the owner and the partner and hides it for an editor.
    - [ ] A sync 20 minutes ago with an empty `lastError` hides the banner.
    - [ ] A public short whose `syncedAt` is 2 days ago shows Stale. A short with no YouTube id does not.
    - [ ] Sample mode does not show the banner.
  - **Deploy needs:** Pages only. Check POL-015 off in the same commit.

- [ ] IDEA-006 (priority: P1, effort: M) In-app inbox for submits, reviews, and payments
  - **Why:** Nobody is told that a cut arrived, that changes were requested, or that a payment was recorded unless they open the right screen. FEAT-006 is a Discord webhook and a daily digest. This IDEA is the bell inside the dashboard, for the four people who already have accounts. Upload failures stay on the cut card; they are not part of this inbox.
  - **Spec:**
    - **Data, `ytagent_inbox/{id}`:** `{ recipientEmail, kind: "cut_submitted" | "review_approved" | "changes_requested" | "payment_recorded", summary, videoId: string | null, createdAt, readAt: string | null }`. Summary is a name and a title only, 200 characters or fewer, with no email address and no Storage URL.
    - **Writers, in `dashboardService.ts`, after the main write succeeds:** `createVideo` notifies the owner and each active partner ("Editor 1 submitted <title>"). `reviewVideo` notifies that editor ("Approved" or "Changes requested: <note>", note truncated to 120 characters). Recording a payment (IDEA-001) notifies that editor ("$10 recorded"). If IDEA-001 is not shipped yet, skip the payment kind and leave a TODO on the payment writer. Do not notify someone about their own action.
    - **UI:** A bell on the right side of `NavBar`, with an unread count. Opening it lists the latest 20 for the signed-in email, newest first, and marks those 20 read. A row click goes to Queue for a `videoId` on a cut that is not posted, and to Videos for a posted short. Use the existing section state (POL-005's URL is not required). Empty inbox copy: "Nothing new."
    - **Rules:** Read if `resource.data.recipientEmail == email()` (owner included, only their own). Create if the caller is an editor, partner, or owner, `kind` is one of the four, `summary.size() <= 200`, and `recipientEmail` is the owner email or an email on the config doc. Update if the recipient changes only `readAt`. Delete false.
    - **Sample:** Two unread rows in Sample mode. The bell renders them. Creating a new one is blocked.
  - **Acceptance criteria:**
    - [ ] Submitting a cut creates one inbox row for the owner and one for each active partner, and none for the editor who submitted.
    - [ ] Requesting changes creates one row for that editor. Approving creates a different summary. A second review creates a second row.
    - [ ] Editor 1 cannot read Editor 2's rows. Marking read sets `readAt` and clears the count.
    - [ ] A missing or failed inbox write does not fail the submit, review, or payment.
    - [ ] Sample mode shows the sample rows and writes nothing.
  - **Deploy needs:** Pages + rules.
  - **Depends on:** Payment rows depend on IDEA-001. Ship the other three kinds without it.

- [ ] IDEA-007 (priority: P1, effort: S) Weekly scorecard of the work, not the money
  - **Why:** The partner's Monday question is "did both editors deliver, and what is still sitting in review?" Overview shows lifetime money and views. FEAT-009 is a monthly rank that waits on 7-day view snapshots. This is a week of counts the data already supports.
  - **Spec:**
    - **Week:** Monday 00:00 through now in `America/New_York`, computed with `Intl`, no date library. Put `weekCounts(videos, editorId, now)` in `src/lib/stats.ts`.
    - **Per active editor:** submitted (`submittedAt` in the week), approved (`review.state == "approved"` and `reviewedAt` in the week), needs changes (`review.state == "changes_requested"` and `reviewedAt` in the week), posted (`uploadDate` in the week). Caption on the review counts: "Current review only." Do not show dollars. One line under the table: "Earnings stay on Money. This is the work."
    - **UI:** An Overview panel "This week" under the stat cards. Owner and partner see both editors. An editor sees their own row and not the other. A posted-views column sums `views` for shorts with `uploadDate` in the week and is labeled "views so far".
    - **Sample:** The panel renders from sample videos without a special fixture beyond what those dates already produce. If sample dates make every count 0, shift two sample videos so the week is not blank.
  - **Acceptance criteria:**
    - [ ] A short submitted Sunday 11:30pm Eastern counts for that Monday's week. One submitted 12:30am Monday counts for the new week.
    - [ ] An approved short from last month does not appear in this week's approved count.
    - [ ] Editors cannot see the other editor's row. No dollar amount appears in the panel.
  - **Deploy needs:** Pages only.

- [ ] IDEA-008 (priority: P1, effort: M) Content calendar: who is making what, on which day
  - **Why:** Two editors at one short a day need a week they can look at together. The queue is a list of links and cuts. It does not show Thursday as empty. This is a plan, not a poster. FEAT-002 is the function that uploads at a clock time; this calendar never calls YouTube.
  - **Spec:**
    - **Plan date:** `planOn: "YYYY-MM-DD" | null` on `ytagent_inspirations/{id}`, Eastern Time, meaning "this is the day we want the cut". Owner sets it from a date input on the inspiration card. Null is "not planned".
    - **Nav:** **Calendar**, for owner, partner, and editors. A week pager, Monday through Sunday, labeled in Eastern Time. One row per active editor. Editors see only their row.
    - **What lands in a cell:** An inspiration on its `planOn` day (title from the note, else the URL's host). A video on the Eastern date of `uploadDate`, or if that is null, of `youtube.publishAt`. A video with neither date is listed in a side column "Not on a day", not dropped on today.
    - **Empty:** A past or present day with no video and no planned link, for an editor whose pace is at least 1, is an amber "Nothing posted". Future empty days stay plain. The cell does not have a Post button.
    - **Partner** can see every row and cannot change `planOn`.
    - **Sample:** Two planned links on different days this week, so the grid is not empty.
  - **Acceptance criteria:**
    - [ ] Setting a plan date moves the link to that weekday without changing its queue status.
    - [ ] A short posted on a date shows on that date even when the inspiration has a different `planOn`.
    - [ ] Editor 1 does not see Editor 2's row. The partner cannot change a date. Sample mode blocks the date change.
    - [ ] Nothing in this screen calls `queueYouTubeUpload`.
  - **Deploy needs:** Pages only.

- [ ] IDEA-009 (priority: P1, effort: M) A board of posting slots the owner fills by hand
  - **Why:** The channel wants a steady 12:00 and 18:00, and today each post is a datetime typed into one card. FEAT-002 adds a scheduled function that uploads by itself. This IDEA is the board: the slots are visible, one approved cut is attached to each, and the owner still presses Post.
  - **Spec:**
    - **Config:** `posting: { timeZone: "America/New_York", slots: string[] }` default `{ timeZone: "America/New_York", slots: ["12:00", "18:00"] }`. Settings card "Posting slots": add and remove `HH:MM` (24-hour, regex `^([01]\d|2[0-3]):[0-5]\d$`), maximum 6, with the existing quota sentence from POL-009 if they try to add a 7th. Time zone is shown and not editable.
    - **Assignment, on the video:** `youtube.slotDay: "YYYY-MM-DD" | null` and `youtube.slotTime: "HH:mm" | null`. Owner-only. A slot holds one cut: assigning a second cut clears the first cut's slot fields.
    - **UI, owner Queue, above the editor tabs:** The next 7 days of slots. Each row is "Tue 12:00 · <title> · Editor 1" or "Tue 12:00 · empty". **Assign** offers approved cuts that are not posted (`review.state == "approved"`, `youtube.uploadState` in `not_started` or `failed`), oldest `submittedAt` first. **Clear** unassigns. When the slot time is in the past or within 30 minutes and the cut is still unposted, show **Post now**, which calls the existing `queueYouTubeUpload` with `publishAt` null. A future slot's **Post now** is hidden. No Cloud Scheduler job.
    - **Partner** sees the same list without Assign, Clear, or Post. Editors do not see the board.
  - **Acceptance criteria:**
    - [ ] Two cuts cannot keep the same day and time. Assigning the second clears the first.
    - [ ] An unapproved cut cannot be assigned. A held-empty slot does not upload anything by itself.
    - [ ] Post now uses the existing queue path and does not run unless the owner clicks it.
    - [ ] A bad time such as `24:15` cannot be saved. Sample mode blocks assign and post.
  - **Deploy needs:** Pages only.

- [ ] IDEA-010 (priority: P2, effort: M) View readings on a short, from the syncs that already run
  - **Why:** The grid shows one lifetime view count, so a short that stalled yesterday looks the same as one that is still climbing. FEAT-003 adds a snapshot subcollection, a 30-minute fresh sync, and frozen 1h/24h/7d checkpoints. This IDEA stores a short trail of the readings the hourly sync already takes.
  - **Spec:**
    - **Data, on `youtube.viewReads`:** `Array<{ at: string; views: number }>`, newest last, capped at 48. In the existing sync, when a linked video's views are written: append if the list is empty, the view count changed, or the last `at` is older than 20 hours. Then keep the last 48. Do not add a collection, a collection-group index, or `ytagentFreshSync`. Do not write a reading when views are unchanged and the last reading is under 20 hours old.
    - **UI:** In the video-log detail, under the view line, an inline SVG sparkline (no chart library) of `viewReads`. Two or more points show "Up N" or "Down N" against the oldest point in the list. Fewer than two points shows "Views will plot after another sync." Editors see it on their own shorts because the array lives on the video they can already read.
    - **Sample:** One short with four readings so the line is visible.
  - **Acceptance criteria:**
    - [ ] Two syncs that see different view counts produce two readings. A third sync with the same count, an hour later, does not add a third.
    - [ ] The array never grows past 48.
    - [ ] A short with one reading shows the waiting copy, not a flat line pretending there is history.
    - [ ] No new scheduled function is deployed.
  - **Deploy needs:** Pages + functions.

- [ ] IDEA-011 (priority: P2, effort: S) RPM drop banner for the owner and the partner
  - **Why:** The Money month panel already prints dollars per 1,000 views for the selected month. Nobody is told when that rate falls off the last few months. Trivia RPM moves when the audience or the ad mix shifts, and the partner is the person who should notice.
  - **Spec:**
    - **Math, in `src/lib/money.ts`:** RPM cents per 1,000 views = `round(channelCents / views * 1000)` for a month that has `channelCents` and `views > 0`. Compare the current Pacific month to the average RPM of up to the three previous full months. Return an alert only when all of these hold: `config.alerts.rpmDropPct` is at least 1, the current month has at least 1,000 channel views, at least one full comparison month exists, and current RPM is at least `rpmDropPct` percent below that average. Editors never see channel RPM (the Money page already hides channel totals from them); the banner is owner and partner only.
    - **Config:** `alerts: { rpmDropPct: number }`, default 25. Settings number field "Warn when this month's RPM is down by (%)", whole numbers 0–90. 0 turns the banner off.
    - **UI:** One sentence on Overview and at the top of Money: "This month's RPM is $X per 1,000 views, down from $Y." Do not add a second chart. The existing per-month line on Money stays as it is.
    - **Sample:** `sampleFinance` already adds a bump on full months. Make the current sample month low enough that a 25% drop is visible in Sample mode, and document the made-up numbers in the sample helper rather than in the banner copy.
  - **Acceptance criteria:**
    - [ ] A month at $0.40 against a $0.70 average, with 1,000 or more views, shows the banner at the default 25%. The same month at $0.60 does not.
    - [ ] Under 1,000 views, the banner stays hidden. `rpmDropPct` of 0 keeps it hidden.
    - [ ] An editor never sees the banner. No new YouTube request is added.
  - **Deploy needs:** Pages only.

- [ ] IDEA-012 (priority: P2, effort: M) Thumbnail check before the partner approves
  - **Why:** Reviewers open the file to judge the cut, then approve with no record of whether the first frame can be read as a Short. The grid's poster only exists after YouTube has a video id, so unposted cuts are a gray box. FEAT-011 checks duration and 9:16. This checks the picture a scroller sees.
  - **Spec:**
    - **Capture:** On the CutCard, owner and partner get **Capture frame**. Load the final-cut file in a hidden `<video>`, seek to 0.5s (or 0 if the file is shorter), draw to a canvas, and upload a jpeg no wider than 360px to `ytagent/thumbs/{videoId}.jpg`. Store `thumbPath: string | null` on the video. If the metadata cannot be read, toast "Couldn't read a frame" and leave `thumbPath` null.
    - **Checks, stored on the review object so the partner's existing review write can carry them:** `review.thumbChecks: { titleReadable: boolean; vertical: boolean; subjectCentered: boolean } | null`. Three checkboxes on the review form. `reviewVideo` must keep existing checks when the reviewer only changes state and note, and must save checkbox edits. Approve is allowed when boxes are unchecked. The card then shows "Thumbnail not checked".
    - **Display:** The captured frame shows on the CutCard. On the Shorts grid, a card with no `youtube.videoId` and a `thumbPath` uses that image instead of the gray gradient.
    - **Storage rules:** `match /ytagent/thumbs/{videoId}/{fileName}` read if `ytVerified()` and role is owner, partner, or editor; write if owner or partner, content type `image/jpeg`, size under 500 KB.
    - **Sample:** One unposted sample cut with checks unset, so "Thumbnail not checked" is visible. Do not upload a real file in Sample mode.
  - **Acceptance criteria:**
    - [ ] Capturing a frame stores a jpeg and shows it on the queue card and on the unposted grid card.
    - [ ] Approve with zero boxes checked succeeds and leaves the "Thumbnail not checked" line. Checking a box and approving keeps the boxes.
    - [ ] An editor cannot capture or toggle the boxes. They can see the image and the check line on their own cut.
    - [ ] A file that fails to decode does not block review.
  - **Deploy needs:** Pages + Storage rules (`firebase deploy --only storage`).

- [ ] IDEA-013 (priority: P2, effort: S) Flag inspiration links that have been sitting
  - **Why:** A link sent on Monday and still open on Friday is the usual reason an editor misses a day. The queue shows "Sent <date>" and nothing else. FEAT-005's runway is a count of open links, not the age of each one.
  - **Spec:**
    - **Config:** `cadence.staleLinkDays: number`, default 4, whole number 1–30, edited on the Pace card.
    - **Rule:** A link is stale when `status` is `assigned` or `in_progress` and `createdAt` is older than that many days, using `America/New_York` midnights so a link sent late evening does not go stale the next morning.
    - **UI:** The inspiration card gets an amber "Sitting N days". Owner Overview, under the editor cards, lists "Editor 2 · 2 links older than 4 days" only when the count is at least 1. Editors see the chip on their own links and do not see the other editor's count.
    - **Sample:** One sample link with `createdAt` 6 days ago so the chip shows.
  - **Acceptance criteria:**
    - [ ] A link sent 3 days ago is not stale at the default of 4. A link sent 5 days ago is.
    - [ ] A submitted or skipped link is never stale.
    - [ ] Changing the setting to 7 clears a 5-day chip after save. Sample mode blocks the save.
  - **Deploy needs:** Pages only.

- [ ] IDEA-014 (priority: P2, effort: S) Call out unclaimed shorts that have been sitting for a week
  - **Why:** Sync imports the latest Shorts as unclaimed, and the Money page already totals their cents. Nothing says which of those shorts have been nobody's for a week, so the partner cannot nag the right editor. This is the age list, not another earnings split.
  - **Spec:**
    - **Who counts:** `editorEmail` empty, and the Eastern date of `uploadDate` or, if that is null, `createdAt`, is 7 or more days before today. Posted and unposted both count.
    - **UI:** Owner and partner Overview, a short list under the editor cards: "<title> · <editor label or Unclaimed> · N days", up to 8, oldest first, with "and K more" when needed. Hide the block at zero. Editors do not see it. The list is the destination; do not depend on a deep link into the Unclaimed tab.
    - **Sample:** One unclaimed sample short dated 10 days ago, so the block is visible in Sample mode.
  - **Acceptance criteria:**
    - [ ] An unclaimed short from 8 days ago appears. One from yesterday does not. A claimed short from 8 days ago does not.
    - [ ] The block is hidden for editors and hidden when the count is 0.
    - [ ] The titles match the video log. No money figure is added to this block.
  - **Deploy needs:** Pages only.

- [ ] IDEA-015 (priority: P1, effort: S) Dashboard start date, then mark everything older as untracked in one step
  - **Why:** Marking untracked one short at a time will not scale once the import is a few hundred shorts from before the dashboard. The owner already knows the day tracking started.
  - **Spec:** Settings gets a date, "Tracking started". A button on Videos, visible to the owner, marks every short whose upload day is before that date as untracked and leaves newer unclaimed shorts alone. Sample mode blocks the write. The button states how many shorts it will change before it runs.
  - **Acceptance criteria:**
    - [ ] A short posted the day before the date becomes untracked. A short posted that day stays as it was.
    - [ ] Shorts already assigned to an editor are skipped, and the confirmation says how many were skipped.
    - [ ] Sample mode does not write.
  - **Deploy needs:** Pages only.

- [ ] IDEA-016 (priority: P1, effort: M) Select several shorts and assign them together
  - **Why:** The grid is one short at a time. Cleaning up an import means the same assign or untracked click over and over.
  - **Spec:** Owner can tick shorts on the Videos grid, then Assign, Mark untracked, or Leave unclaimed for the whole selection. The bar shows the count and a clear button. Editors do not get the ticks.
  - **Acceptance criteria:**
    - [ ] Three selected shorts assigned to one editor all show that editor after one click.
    - [ ] Mark untracked on a selection clears each editor and leaves channel revenue in place.
    - [ ] Leaving the tab clears the selection.
  - **Deploy needs:** Pages only.

- [ ] IDEA-017 (priority: P2, effort: S) Open the same short in YouTube Studio
  - **Why:** The poster opens the public short. The owner often needs the Studio edit page for title, end screen, or comments.
  - **Spec:** The details panel gets "Open in Studio" next to Watch, using `https://studio.youtube.com/video/{id}/edit`. Hidden when there is no video id.
  - **Acceptance criteria:**
    - [ ] A linked short shows both Watch and Open in Studio, each in a new tab.
    - [ ] A cut that has not been posted shows neither.
  - **Deploy needs:** Pages only.

- [ ] IDEA-018 (priority: P2, effort: M) Mute-play a short when the pointer rests on its poster
  - **Why:** Titles are not enough to tell two trivia shorts apart. A still poster is what we have today.
  - **Spec:** On a fine pointer, resting on a poster for 400ms mounts a muted YouTube embed of that video id and removes it on leave. Touch devices keep the still image. No autoplay with sound.
  - **Acceptance criteria:**
    - [ ] Desktop hover plays muted. Leaving the card stops it.
    - [ ] A phone-width viewport never mounts an embed.
    - [ ] A short with no video id never tries to embed.
  - **Deploy needs:** Pages only.

- [ ] IDEA-019 (priority: P2, effort: S) One line on why a short is untracked or who used to own it
  - **Why:** "Before the dashboard" is the default reason. Some shorts are untracked because a former editor made them, or because they were a test. That reason disappears once the editor field is cleared.
  - **Spec:** `assignmentNote` string, max 140 characters, edited in the assignment card. Shown under the Untracked or Unclaimed label. Empty stays empty. Owner writes it. It does not change pace.
  - **Acceptance criteria:**
    - [ ] Saving a note shows it on the card and in the details panel.
    - [ ] Clearing the note removes the line.
    - [ ] Editors can read the note and cannot edit it.
  - **Deploy needs:** Pages only.

- [ ] IDEA-020 (priority: P1, effort: M) Split Money into before the dashboard and after
  - **Why:** Lifetime total mixes shorts nobody was tracking with the work the editors do now. The owner wants both numbers, not a blend.
  - **Spec:** Using the tracking-started date from IDEA-015, Money shows "Since tracking" and "Before tracking" next to Total earned. Before tracking is the untracked set. Since tracking is everything else. Months stay as they are.
  - **Depends on:** IDEA-015 for the date. Until that date exists, "Before tracking" is the untracked set only.
  - **Acceptance criteria:**
    - [ ] The two figures add up to Total earned.
    - [ ] Marking a short untracked moves its lifetime cents into Before tracking.
    - [ ] An editor viewing Money does not see other editors' before-tracking split, only their own since-tracking total.
  - **Deploy needs:** Pages only.

- [ ] IDEA-021 (priority: P2, effort: S) Arrow keys move through the video grid, Enter opens YouTube
  - **Why:** The month list already moves with the arrow keys. The video grid is click-only, which is slow when checking a page of shorts.
  - **Spec:** When the grid is focused, Left and Right move the details selection, Enter opens the YouTube link of the selected short in a new tab. The search box keeps normal typing.
  - **Acceptance criteria:**
    - [ ] Arrow keys do not move the selection while the search field is focused.
    - [ ] Enter on a short with no link does not navigate.
    - [ ] The selected ring follows the key.
  - **Deploy needs:** Pages only.

- [ ] IDEA-022 (priority: P2, effort: S) Saved views: live only, no revenue yet, untracked
  - **Why:** The editor tabs answer who. They do not answer "which live shorts still show $0" or "which are untracked and public".
  - **Spec:** A second chip row on Videos: All, Live, No revenue yet, Untracked. It combines with the editor tab and the search. The choice is remembered in localStorage for this browser.
  - **Acceptance criteria:**
    - [ ] No revenue yet shows live or uploaded shorts whose revenueCents is 0.
    - [ ] Refresh keeps the chip.
    - [ ] Combining Unclaimed and No revenue yet shows the intersection.
  - **Deploy needs:** Pages only.

- [ ] IDEA-023 (priority: P2, effort: M) Put two shorts next to each other
  - **Why:** The owner compares a new trivia short with an older one that did well, and today that means opening two YouTube tabs and guessing.
  - **Spec:** From details, "Compare" pins that short. Picking a second short opens a panel with views, revenue, per 1,000 views, likes, and posted date for both. Clearing the pin closes it.
  - **Acceptance criteria:**
    - [ ] The panel uses the same cents and view counts as the cards.
    - [ ] Compare is available to the owner and the partner, not to editors.
    - [ ] Closing it forgets the pin.
  - **Deploy needs:** Pages only.

- [ ] IDEA-024 (priority: P2, effort: S) Say when a sync imported shorts from before tracking
  - **Why:** The hourly sync can import an older short the next time YouTube lists it. It lands as unclaimed, which looks like new work.
  - **Spec:** After a sync, if any imported short's publish day is before the tracking-started date, the toast names the count and points at the Untracked tab. It does not mark them automatically.
  - **Depends on:** IDEA-015 for the date. Without a date, skip the toast.
  - **Acceptance criteria:**
    - [ ] An import dated after the start date does not add this sentence.
    - [ ] An import dated before it says how many, and does not change their assignment.
  - **Deploy needs:** Pages only. The sync already returns imported ids.

- [ ] IDEA-025 (priority: P2, effort: M) Posters in the queue, not only in Videos
  - **Why:** Review is still a text list. The same short is a poster two tabs away, so the partner approves from a title.
  - **Spec:** Each queue card shows the 9:16 poster when a YouTube id exists, and the file name when it does not. Approve, changes, and claim stay on the card. The poster click opens YouTube the same way Videos does.
  - **Acceptance criteria:**
    - [ ] A posted short in the queue shows its poster and opens YouTube.
    - [ ] A cut that is not posted yet shows the file name and does not pretend to have a link.
  - **Deploy needs:** Pages only.

- [ ] IDEA-026 (priority: P2, effort: S) A monthly revenue goal on Overview
  - **Why:** Total earned is a lifetime number. The owner is steering toward a dollar amount this month and has to do that math on the Money tab.
  - **Spec:** Settings gets an optional monthly goal in dollars. Overview shows this month's YouTube figure against that goal as a bar. Empty goal hides the bar. The goal is channel-wide, owner-edited, visible to the partner.
  - **Acceptance criteria:**
    - [ ] A $500 goal and $250 this month fills half the bar.
    - [ ] Clearing the goal removes the bar.
    - [ ] Editors do not see the goal.
  - **Deploy needs:** Pages only.
