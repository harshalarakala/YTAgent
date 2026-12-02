# Firebase setup for YTAgent

YTAgent uses the existing Firebase project `personalwebsite-85df2` and the named database `main`. Do not replace the rules already used by harshalarakala.com. Add the blocks below beside them.

## Roles

| Role | Sees | Can change |
| --- | --- | --- |
| Owner (`harshal.arakala@gmail.com`) | Everything | Settings, inspiration links, reviews, upload status, views, revenue |
| Management partner | Every queue, video, view count, and payment | Reviews only (approve or request changes, with a note) |
| Editor | Their own queue and their own shorts | Submit final cuts, upload a fixed version when changes are requested, mark their inspiration links as editing or submitted |

## Authorized domains

In Firebase Authentication → Settings → Authorized domains, add:

- `ytagent.harshalarakala.com`
- `harshalarakala.github.io`

`localhost` is already allowed.

## Deploying rules

The full rules live in this repo and cover harshalarakala.com's collections too:

- `firestore.main.rules`: the named database `main` (personal site plus YTAgent)
- `storage.rules`: the bucket `personalwebsite-85df2.firebasestorage.app`

Deploy them with `firebase deploy --only firestore,storage` (Node 22). This replaces the published rules for `main` and Storage only; `(default)`, `personal-db`, and `processed` are untouched. Edit these files rather than the console, or the next deploy overwrites console edits.

## Firestore rules reference

The YTAgent part of `firestore.main.rules`, for reference:

```
function signedIn() {
  return request.auth != null
    && request.auth.token.email != null
    && request.auth.token.email_verified == true;
}
function email() {
  return request.auth.token.email.lower();
}
function isOwner() {
  return signedIn() && email() == 'harshal.arakala@gmail.com';
}
function dash() {
  return get(/databases/$(database)/documents/ytagent_config/dashboard).data;
}
function isEditor() {
  return signedIn() && email() in dash().editorEmails;
}
function isManagementPartner() {
  return signedIn() && email() in dash().managementPartnerEmails;
}
function canOversee() {
  return isOwner() || isManagementPartner();
}
function onlyChanges(keys) {
  return request.resource.data.diff(resource.data).affectedKeys().hasOnly(keys);
}

match /ytagent_config/{docId} {
  allow read: if signedIn();
  allow write: if isOwner();
}

match /ytagent_videos/{videoId} {
  allow read: if canOversee()
    || (isEditor() && resource.data.editorEmail == email());
  allow create: if isOwner()
    || (isEditor()
        && request.resource.data.editorEmail == email()
        && request.resource.data.status == 'submitted'
        && request.resource.data.review.state == 'pending');
  allow update: if isOwner()
    || (isManagementPartner() && onlyChanges(['review', 'updatedAt']))
    || (isEditor()
        && resource.data.editorEmail == email()
        && resource.data.review.state == 'changes_requested'
        && resource.data.youtube.uploadState in ['not_started', 'failed']
        && onlyChanges(['storagePath', 'fileName', 'sizeBytes', 'contentType', 'submittedAt', 'status', 'review', 'updatedAt'])
        && request.resource.data.storagePath.matches('ytagent/final-cuts/' + request.auth.uid + '/' + videoId + '/.+')
        && request.resource.data.status == 'submitted'
        && request.resource.data.review == {'state': 'pending', 'note': '', 'reviewerEmail': null, 'reviewedAt': null});
  allow delete: if isOwner();
}

match /ytagent_inspirations/{inspirationId} {
  allow read: if canOversee()
    || (isEditor() && resource.data.editorEmail == email());
  allow create, delete: if isOwner();
  allow update: if isOwner()
    || (isEditor()
        && resource.data.editorEmail == email()
        && onlyChanges(['status', 'videoId', 'updatedAt'])
        && request.resource.data.status in ['in_progress', 'submitted']);
}

match /ytagent_youtube/{docId} {
  allow read: if canOversee();
  allow write: if false;
}

match /ytagent_private/{docId} {
  allow read, write: if false;
}
```

`ytagent_youtube/status` is written only by the Cloud Functions. `ytagent_private` holds the YouTube refresh token and is closed to every browser.

`editorEmails` and `managementPartnerEmails` are lowercase lists the dashboard writes whenever Settings is saved.

## Storage rules to merge

Storage rules cannot read the `main` Firestore database. Instead, the `ytagentSyncAccessOnConfig` function copies each person's role from Settings onto their Google sign-in as the `ytagentRole` claim whenever Settings is saved. Adding or removing editors and partners in Settings is all that's needed; nothing here changes.

```
function ytVerified() {
  return request.auth != null
    && request.auth.token.email != null
    && request.auth.token.email_verified == true;
}
function ytRole() {
  return request.auth.token.get('ytagentRole', '');
}
function ytIsOwner() {
  return request.auth.token.email.lower() == 'harshal.arakala@gmail.com';
}

match /ytagent/final-cuts/{uid}/{videoId}/{fileName} {
  allow read: if ytVerified()
    && (ytIsOwner()
        || ytRole() == 'management_partner'
        || (request.auth.uid == uid && ytRole() == 'editor'));
  allow write: if ytVerified()
    && request.auth.uid == uid
    && (ytRole() == 'editor' || ytIsOwner())
    && request.resource.size < 2 * 1024 * 1024 * 1024
    && request.resource.contentType.matches('video/.*');
}
```

Someone added before they ever sign in gets their claim on first sign-in, since the dashboard calls `ytagentRefreshMyAccess`. Removing someone also signs them out of their existing sessions.

## YouTube automation (Cloud Functions)

The code in `functions/` deploys as its own codebase, `ytagent`, so it never touches other functions in this project.

| Function | What it does |
| --- | --- |
| `ytagentConnectYouTube` | Owner-only. Returns the Google consent link for the RPM Trivia channel. |
| `ytagentYouTubeOAuthCallback` | Google redirects here. Checks the channel id matches Settings, then stores the refresh token in `ytagent_private/youtube`. |
| `ytagentPostQueuedShort` | Runs when a video's `youtube.uploadState` becomes `queued`. Streams the final cut from Storage to YouTube, then saves the video id and Shorts link. |
| `ytagentScheduledYouTubeSync` | Every 3 hours. Links shorts posted by hand (same title), pulls views, likes, comments, and privacy, and pulls estimated revenue when the channel is monetized. |
| `ytagentSyncYouTubeNow` | The Sync now button. Owner or management partner. |
| `ytagentDisconnectYouTube` | Owner-only. Revokes and deletes the token. |

### One-time setup

1. The project must be on the Blaze plan (Cloud Functions and Cloud Scheduler need it).
2. In Google Cloud console for `personalwebsite-85df2`, enable **YouTube Data API v3** and **YouTube Analytics API**.
3. Google Auth Platform → Branding/Audience: user type External, publishing status **In production**. In Testing, refresh tokens expire after 7 days and posting stops weekly. An unverified app shows a warning screen to you once; that's fine for a single owner.
4. Data Access → add the scopes `youtube.upload`, `youtube.readonly`, `yt-analytics.readonly`, `yt-analytics-monetary.readonly`.
5. Clients → create an OAuth client of type **Web application** with this authorized redirect URI:
   `https://us-central1-personalwebsite-85df2.cloudfunctions.net/ytagentYouTubeOAuthCallback`
6. Store the client id and secret, then deploy:
   ```
   firebase login --reauth
   firebase functions:secrets:set YTAGENT_YOUTUBE_CLIENT_ID
   firebase functions:secrets:set YTAGENT_YOUTUBE_CLIENT_SECRET
   firebase deploy --only functions:ytagent
   ```
7. Open Settings in the dashboard, click **Connect RPM Trivia**, and choose the RPM Trivia brand account when Google asks which channel.

### Limits

- Uploads come from a separate YouTube quota bucket of 100 per day, far above 2 a day. Stat syncing costs a few units of the 10,000 daily units.
- Revenue needs the channel in the YouTube Partner Program. Until then the sync keeps manual revenue and says so in the YouTube panel. YouTube Analytics runs about 2 days behind, so new shorts show $0 at first.
- Scheduled posts upload right away as private with a publish time, and YouTube flips them public at that time.

## First sign-in

Sign in as `harshal.arakala@gmail.com`. The app creates `ytagent_config/dashboard` with the RPM Trivia channel, two editor placeholders, one management partner placeholder, and one short per editor per day. Replace the placeholder names and add each person's Google email in Settings. Those emails are the allowlist.
