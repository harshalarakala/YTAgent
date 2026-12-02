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

- [ ] BUG-001 (severity: high) Editor email with stray whitespace locks the editor out of their queue and Submit
  - **Where:** `src/context/DashboardContext.tsx:177-178` (`currentEditor` lookup), `src/components/Settings.tsx:206-212` (email input stores the raw value), `src/config/defaults.ts:55-58` (derived list is trimmed).
  - **Repro:** In Settings, enter an editor email with a trailing space (mobile keyboards add one after autocomplete), for example `ed@example.com `, then save. Sign in as that editor.
  - **Expected vs actual:** The editor should see their queue. Instead, `editorEmails` (trimmed) grants the `editor` role, but `currentEditor` compares `editor.email.toLowerCase()` without trimming, so it's `null`. The Queue says "Your email is not attached to an active editor yet." and Submit toasts the same message. Firestore rules allow the editor, but the UI blocks them.
  - **Suggested fix:** Normalize when saving. In `Settings.save` (or `withDerivedEmails`), map every person to `email: person.email.trim().toLowerCase()`. Also compare `editor.email.trim().toLowerCase() === email` in `DashboardContext`, so configs saved before the fix work too.

- [ ] BUG-002 (severity: high) A short stuck in `uploading` can't be recovered, and sync never links it
  - **Where:** `functions/src/upload.ts:39-51` (claim sets `uploading`), `src/components/Queue.tsx:307-316` (renders only "Uploading to YouTube…"), `functions/src/sync.ts:60` (excludes `uploading` from auto-link).
  - **Repro:** Upload a large file, or have the function hit its 540 s timeout or crash after `videos.insert` succeeds but before the final `ref.update`. (`retry: false`, so nothing resumes.)
  - **Expected vs actual:** The owner should get a retry or reset option, and an upload that actually reached YouTube should get linked. Instead, the card shows "Uploading…" forever with no controls. If the video did reach YouTube, sync skips the record because of its `uploadState`, so views never sync.
  - **Suggested fix:**
    - (a) In `UploadControls`, if `uploadState === "uploading"` and `youtube.uploadStartedAt` is more than 15 minutes old (or missing), show "This upload looks stuck" with a **Reset** button. Reset calls `updateVideo(id, { status: "ready", youtube: { ...video.youtube, uploadState: "failed", uploadError: "Upload timed out. Check YouTube Studio before retrying." } })`.
    - (b) Add `uploadStartedAt: string | null` to `YouTubeMeta` and `normalizeYouTube`.
    - (c) In `linkManualPosts`, include `uploading` records whose `youtube.uploadStartedAt` is more than 20 minutes old.
    - Deploy: functions.

- [ ] BUG-003 (severity: high) Money and views typed with symbols are silently saved as 0
  - **Where:** `src/lib/format.ts:43-47` (`dollarsToCents`), `src/components/VideoLog.tsx:167-175`.
  - **Repro:** Videos, then Edit, set Revenue to `$12.50` (or `1,200.00`), and save. Or set Views to `12k`.
  - **Expected vs actual:** It should save $12.50, or refuse with an error. Instead, `Number("$12.50")` is `NaN`, so 0 cents is saved and the existing revenue is wiped. Views `abc` also become 0. Negative revenue becomes 0 silently too.
  - **Suggested fix:** Add `parseMoneyInput(value): number | null` that strips `$`, spaces, and thousands commas and returns `null` when the result isn't a finite number ≥ 0. Do the same with `parseCountInput` for views. In `EditForm.save`, toast "Revenue must be a dollar amount like 12.50" and return when either is `null`. Add `inputMode` hints (already present) and `aria-invalid`.

### Medium

- [ ] BUG-004 (severity: medium) A scheduled post whose time has slipped goes public immediately instead of failing
  - **Where:** `functions/src/upload.ts:17-22` (`schedule()` returns `null` for a past or too-soon time), `:71-72`.
  - **Repro:** Queue a short with Publish at = now + 16 min. If the trigger is delayed past the 15-minute lead, or `publishAt` is malformed, `schedule()` returns `null`.
  - **Expected vs actual:** It should fail with "Scheduled time is too soon" and leave the short unposted. Instead, it posts with `privacyStatus` from the doc (default `public`) and `notifySubscribers: true`, so the short goes live early.
  - **Suggested fix:** Distinguish "no schedule requested" (`!after.youtube?.publishAt`) from "schedule requested but invalid". In the second case, call `fail("The scheduled time is less than 15 minutes away. Pick a later time and post again.")`. Deploy: functions.

- [ ] BUG-005 (severity: medium) The video edit form overwrites the whole `youtube` map with a stale copy
  - **Where:** `src/components/VideoLog.tsx:171-186` (`youtube: { ...video.youtube, ... }`), `src/services/youtubeUpload.ts:47-60`, `63-78`, `80-95` (same pattern).
  - **Repro:** Open Edit on a short while it's `queued` or `uploading`. The upload function sets `youtube.videoId` / `uploadState: "uploaded"` while the form is open. Click Save.
  - **Expected vs actual:** The upload result should be kept. Instead, the client writes back its snapshot from before the upload (`videoId: null`, `uploadState: "uploading"`), so the link to the uploaded short is lost and the card sticks in "Uploading…". The same thing happens when sync writes likes/comments/`syncedAt` between open and save.
  - **Suggested fix:**
    - Write field paths instead of the whole map: `updateDoc(ref, { "youtube.videoId": …, "youtube.url": … })`. Add `updateVideoFields(id, fields: Record<string, unknown>)` in `dashboardService.ts` that adds `updatedAt` and calls `guardWrite()`.
    - Only send the youtube fields that actually changed.
    - Disable the YouTube link field and show "Posting in progress" while `uploadState` is `queued` or `uploading`.

- [ ] BUG-006 (severity: medium) Cuts and links from deactivated or removed editors disappear from Queues and Overview
  - **Where:** `src/components/Queue.tsx:21-24`, `src/components/Overview.tsx:12`, and `src/components/VideoLog.tsx:31` all use `activePeople(config.editors)`.
  - **Repro:** Editor 2 has a submitted cut and open links. In Settings, untick Active for Editor 2 (or Remove), then save.
  - **Expected vs actual:** The Settings copy promises "history kept". The pending cut should still be reviewable and postable. Instead, Editor 2's tab vanishes from Queues, so the cut can't be posted from the UI. Overview stats drop them, and the Videos tabs hide them (only "All editors" shows their rows).
  - **Suggested fix:**
    - Build the Queue tab list from active editors plus any `editorId` that still has open inspirations or cuts awaiting upload. Label them "Name (inactive)", or "Removed editor" when there's no config entry, using `editorName` from the records.
    - In VideoLog, build tabs from distinct `editorId`s in `videos`.
    - In Overview, show inactive editors in a collapsed "Former editors" row.

- [ ] BUG-007 (severity: medium) "Open final cut" is blocked as a popup on iOS Safari and in strict browsers
  - **Where:** `src/services/dashboardService.ts:161-165` (`window.open` after `await getDownloadURL`).
  - **Repro:** On an iPhone (owner or partner reviewing on mobile), tap Open final cut.
  - **Expected vs actual:** The cut should open. Safari drops `window.open` calls that happen after an `await` because the user gesture has expired, so nothing happens and there's no toast.
  - **Suggested fix:** Open a blank tab synchronously in the click handler (`const tab = window.open("", "_blank")`), then set `tab.location.href = url` after the URL resolves, and close the tab on error. Better still, show an inline `<video controls src={url}>` preview inside the CutCard so reviewers never leave the page (see FEAT-001).

- [ ] BUG-008 (severity: medium, security) Firestore and Storage rules trust `token.email` without `email_verified`
  - **Where:** `firestore.main.rules:5-13` (`signedIn()` / `isOwner()`), `storage.rules:8-10` (`ytIsOwner()`).
  - **Repro:** This is defense in depth and wasn't exploited. If any provider that allows unverified emails (email/password, or a custom-token flow) is ever enabled on the shared project `personalwebsite-85df2`, someone can create an account with email `harshal.arakala@gmail.com` and get owner write access to YTAgent and to the personal-site collections `experiences`, `projects`, `interviews`. The functions already check `email_verified`; the rules don't.
  - **Expected vs actual:** The rules should require `request.auth.token.email_verified == true`.
  - **Suggested fix:** Change `signedIn()` to `request.auth != null && request.auth.token.email != null && request.auth.token.email_verified == true`, and add the same condition to `ytIsOwner()` in `storage.rules`. Deploy: rules (`firebase deploy --only firestore,storage`). This also affects harshalarakala.com, which only uses Google sign-in, so behavior there doesn't change.

- [ ] BUG-009 (severity: medium, temporary) HTTPS isn't live, but the OAuth callback and all links send users to `https://`
  - **Where:** `functions/src/shared.ts:12` (`DASHBOARD_URL = "https://ytagent.harshalarakala.com/"`); GitHub Pages custom domain settings.
  - **Repro:** `curl -I https://ytagent.harshalarakala.com/` fails the TLS handshake. Connecting YouTube redirects to `https://…/?youtube=connected`, which shows a certificate error after the tokens were already saved. Chrome's HTTPS-Upgrades also tries https first for typed URLs, then falls back with an interstitial.
  - **Expected vs actual:** The owner should land back on the dashboard after connecting.
  - **Suggested fix:**
    - In GitHub repo Settings, then Pages, wait for the cert, then tick **Enforce HTTPS**. Until then, temporarily set `DASHBOARD_URL` to the `http://` origin, or derive it from a `returnTo` stored in the OAuth state doc (validate it against an allowlist of `http(s)://ytagent.harshalarakala.com` and `http://localhost:3000`).
    - Also add `http://localhost:3000` handling so local OAuth testing works.
    - Deploy: functions, once the URL changes.

- [ ] BUG-010 (severity: medium, accessibility) Main navigation isn't keyboard or screen-reader accessible
  - **Where:** `src/components/NavBar.tsx:66-72` (`<li onClick>`), `:43-51` (hamburger button has no `aria-expanded` or `aria-controls`).
  - **Repro:** Press Tab from the top of the page. Focus skips Overview / Queues / Videos / Settings (tabIndex −1, no role).
  - **Expected vs actual:** Each nav item should be a focusable `<button>` with `aria-current="page"` when active.
  - **Suggested fix:** Render `<li><button type="button" aria-current={active ? "page" : undefined} …>`. Add `aria-expanded={isOpen}` and `aria-controls="ytagent-nav"` to the hamburger, and close the menu on Escape.

- [ ] BUG-011 (severity: medium) Revenue sync overwrites hand-entered revenue, including with 0 during the Analytics lag
  - **Where:** `functions/src/sync.ts:116-124`.
  - **Repro:** Enter revenue by hand on a short. Once the channel is monetized and `canReadRevenue` is true, the next sync writes `revenueCents = round((revenue.get(id) ?? 0) * 100)` and `revenueSource: "youtube"` for every linked video. Videos missing from the report (published in the last 2-3 days, or with no revenue yet) get 0.
  - **Expected vs actual:** Hand-entered values shouldn't be wiped by a missing row. Missing rows should leave the value untouched.
  - **Suggested fix:**
    - Only write rows that are actually present in `report.data.rows`.
    - For a doc with `revenueSource === "manual"` and `revenueCents > 0`, only overwrite when YouTube's value is greater than 0, and keep the old value in `revenueManualCents` for audit.
    - Count only real updates in `revenueUpdated`.
    - Deploy: functions.

- [ ] BUG-012 (severity: medium) A "Changes requested" cut has no next step and inflates "Waiting to post"
  - **Where:** `src/lib/stats.ts:52-54` (`isAwaitingUpload` ignores review state), `src/components/Overview.tsx:14-15`, `src/components/Queue.tsx:81-83`; editors have no update permission in `firestore.main.rules:69-70`.
  - **Repro:** In Sample data, view as Editor 1. Their only cut is "Changes requested · Trim the intro…". Overview says "Waiting to post 1 · 0 still need review". The editor has no button to upload a fix, and the old cut sits in every queue count until the owner deletes it.
  - **Expected vs actual:** Counts should separate "Needs changes" from "Waiting to post", and the editor needs a resubmit action.
  - **Suggested fix:** Short term, exclude `review.state === "changes_requested"` from "Waiting to post" and add a "Needs changes" stat. Show an "Upload a fixed version" hint on the editor's CutCard linking to Submit with the same inspiration preselected. The full fix is FEAT-001 (revisions).

### Low

- [ ] BUG-013 (severity: low) The same YouTube video can be linked to two records, double counting views and revenue
  - **Where:** `src/services/youtubeUpload.ts:63-78` (`linkPostedVideo`), `src/components/VideoLog.tsx:161-186`, `functions/src/sync.ts:142-146` (the `byVideoId` map keeps only the last doc).
  - **Repro:** Paste the same Shorts link on two cards.
  - **Expected vs actual:** The second link should be refused. Instead, both records keep their views and revenue, Overview totals double count, and only one record keeps syncing.
  - **Suggested fix:** Before linking, check `videos.some(v => v.id !== video.id && v.youtube.videoId === videoId)`, then toast "Already linked to <title>" and return. In sync, when two docs share a videoId, set `youtube.uploadError: "Linked to another record too"` on the duplicate.

- [ ] BUG-014 (severity: low) The YouTube link parser misses Studio links, `youtu.be/ID/`, uppercase schemes, and nocookie embeds
  - **Where:** `src/services/youtubeUpload.ts:11-27`.
  - **Repro / actual:** These all return `null`: `https://studio.youtube.com/video/dQw4w9WgXcQ/edit` (the link the owner is most likely to copy), `https://youtu.be/dQw4w9WgXcQ/`, `HTTPS://YOUTU.BE/dQw4w9WgXcQ`, and `https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ`.
  - **Suggested fix:**
    - Lowercase the scheme check (`/^https?:\/\//i`).
    - For youtu.be, take `pathname.split("/")[1]`.
    - Accept host `studio.youtube.com` with path `/video/{id}`.
    - Accept `youtube-nocookie.com` `/embed/{id}`.
    - Add a small table-driven unit test (`src/services/youtubeUpload.test.ts`, run with `CI=true npx react-scripts test --watchAll=false`) covering every case in the Test report.

- [ ] BUG-015 (severity: low) The inspiration link form accepts `https://` alone and any non-URL text after the scheme
  - **Where:** `src/components/Queue.tsx:131`.
  - **Suggested fix:** Validate with `new URL(value)` and require `url.hostname.includes(".")`. Normalize by trimming and dropping tracking params like `si` and `feature`. The duplicate warning is part of FEAT-007.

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

- [ ] BUG-019 (severity: low) The Pace input shows negative or decimal results, then save fails silently
  - **Where:** `src/components/Settings.tsx:110-129`.
  - **Repro:** Type `-3`. The summary says "2 active editors × -3 = -6 shorts a day". Type `1.5`, click Save, and nothing happens visibly (native `step` validation bubble only).
  - **Suggested fix:** Clamp in `onChange` (`Math.max(0, Math.floor(n))`), add `step={1}`, and show inline helper text instead of relying on the native bubble.

- [ ] BUG-020 (severity: low) A person without an `id` gets a new random id on every snapshot
  - **Where:** `src/services/dashboardService.ts:294-301` (`normalizePerson` uses `crypto.randomUUID()`).
  - **Impact:** If the config doc is ever hand-edited without ids, editor filtering, Queue tabs, and testing-bar "view as" break on every snapshot.
  - **Suggested fix:** Fall back to a deterministic id, `email || name` slugified with the array index.

- [ ] BUG-021 (severity: low) A blocked sign-in popup shows a raw Firebase error and has no fallback
  - **Where:** `src/services/authService.ts:18-26`, `src/components/SignInGate.tsx:21-28`, `src/components/NavBar.tsx:110-118`.
  - **Repro:** Use a popup blocker or an in-app browser (Instagram, Discord, Gmail app). The toast reads `Firebase: Error (auth/popup-blocked).`
  - **Suggested fix:** On `auth/popup-blocked` or `auth/operation-not-supported-in-this-environment`, call `signInWithRedirect(auth, googleProvider)`. Show friendly text for other codes. Deduplicate the two copies of the error handling into `authService`.

- [ ] BUG-022 (severity: low, security) Any signed-in Google account can read the team roster
  - **Where:** `firestore.main.rules:57-60` (`ytagent_config` read: `signedIn()`).
  - **Impact:** A stranger who signs in can read `ytagent_config/dashboard`, including every editor and partner email. The app needs this read to work out the role, so restrict it instead of removing it.
  - **Suggested fix:**
    - Allow read if `isOwner() || email() in resource.data.editorEmails || email() in resource.data.managementPartnerEmails`.
    - For "not on the allowlist" users, the existing `permission-denied` path in `App.tsx` already shows a message. Adjust it to say "not on the allowlist" when the read is denied.
    - Deploy: rules.

- [ ] BUG-023 (severity: low, security) Anyone can craft a dashboard link that shows an arbitrary error toast
  - **Where:** `src/components/YouTubeConnection.tsx:9-21`.
  - **Repro:** `http://ytagent.harshalarakala.com/?youtube=error&detail=Your%20account%20is%20suspended%2C%20email%20…` shows that text on the trusted domain.
  - **Suggested fix:** Only honor the params if `sessionStorage.getItem("ytagent:oauthPending") === "1"`. Set that flag in `connectYouTube()` before redirecting and clear it after reading. Show `detail` only for the owner.

- [ ] BUG-024 (severity: low) Abandoned OAuth state docs pile up in `ytagent_private`
  - **Where:** `functions/src/oauth.ts:21`, `:31-34`.
  - **Suggested fix:** In `ytagentConnectYouTube`, delete `oauth_state_*` docs older than `STATE_TTL_MS` (query by `createdAt <` and filter by doc id prefix, or move them to a `ytagent_oauth_states` collection so they're easy to query). Or set a Firestore TTL policy on an `expiresAt` field. Deploy: functions.

- [ ] BUG-025 (severity: low) Submit rejects `.mov` files with an empty MIME type and has no client-side limits
  - **Where:** `src/components/SubmitCut.tsx:32-38`, `:109`; `storage.rules:20-21`.
  - **Repro:** Drop `clip.mov` where `file.type === ""` (common on Windows). The toast says "Drop a video file". A file of 2 GB or more fails in Storage with a cryptic `storage/unauthorized`. There's no title `maxLength`, though YouTube allows 100 characters.
  - **Suggested fix:**
    - Accept by extension (`/\.(mp4|mov|m4v|webm)$/i`) when the type is empty, and send `contentType` `video/quicktime` or `video/mp4` accordingly.
    - Check `file.size < 2 * 1024 ** 3` before uploading.
    - Add `maxLength={100}` and a character counter on Title.
    - Format checks are FEAT-011.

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

_Nothing yet._
