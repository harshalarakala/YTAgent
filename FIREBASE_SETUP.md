# Firebase setup for YTAgent

YTAgent uses the existing Firebase project `personalwebsite-85df2` and the named database `main`. Do not replace the rules already used by harshalarakala.com. Add the blocks below beside them.

## Roles

| Role | Sees | Can change |
| --- | --- | --- |
| Owner (`harshal.arakala@gmail.com`) | Everything | Settings, inspiration links, reviews, upload status, views, revenue |
| Management partner | Every queue, video, view count, and payment | Reviews only (approve or request changes, with a note) |
| Editor | Their own queue and their own shorts | Submit final cuts, mark their inspiration links as editing or submitted |

## Authorized domains

In Firebase Authentication → Settings → Authorized domains, add:

- `ytagent.harshalarakala.com`
- `harshalarakala.github.io`

`localhost` is already allowed.

## Firestore rules to merge

Publish these on the named database `main`, not `(default)`.

```
function signedIn() {
  return request.auth != null;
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
    || (isManagementPartner() && onlyChanges(['review', 'updatedAt']));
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
```

`editorEmails` and `managementPartnerEmails` are lowercase lists the dashboard writes whenever Settings is saved.

## Storage rules to merge

Storage rules cannot read the `main` Firestore database, so the management partner's Google email is listed here. Replace `partner@example.com` with it.

```
function ytagentOverseer() {
  return request.auth.token.email.lower() in [
    'harshal.arakala@gmail.com',
    'partner@example.com'
  ];
}

match /ytagent/final-cuts/{uid}/{videoId}/{fileName} {
  allow read: if request.auth != null && (request.auth.uid == uid || ytagentOverseer());
  allow write: if request.auth != null
    && request.auth.uid == uid
    && request.resource.size < 2 * 1024 * 1024 * 1024
    && request.resource.contentType.matches('video/.*');
}
```

## First sign-in

Sign in as `harshal.arakala@gmail.com`. The app creates `ytagent_config/dashboard` with the RPM Trivia channel, two editor placeholders, one management partner placeholder, and one short per editor per day. Replace the placeholder names and add each person's Google email in Settings. Those emails are the allowlist.
