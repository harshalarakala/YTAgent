# Firebase setup for YTAgent

YTAgent uses the existing Firebase project `personalwebsite-85df2` and the named database `main`. Do not replace the rules already used by harshalarakala.com. Add the blocks below beside them.

## Authorized domains

In Firebase Authentication → Settings → Authorized domains, add:

- `ytagent.harshalarakala.com`
- `harshalarakala.github.io`

`localhost` is already allowed.

## Firestore rules to merge

```
match /ytagent_config/{docId} {
  allow read: if signedIn();
  allow write: if isOwner();
}

match /ytagent_videos/{videoId} {
  allow read: if isOwner()
    || (isEditor() && resource.data.editorEmail == email())
    || (isPartner() && resource.data.partnerEmail == email());
  allow create: if isOwner()
    || (isEditor()
        && request.resource.data.editorEmail == email()
        && request.resource.data.status == 'submitted');
  allow update, delete: if isOwner();
}
```

Helpers, if the project does not already have them. `editorEmails` and `partnerEmails` are lowercase lists written by the dashboard when settings are saved.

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
function isPartner() {
  return signedIn() && email() in dash().partnerEmails;
}
```

Publish these rules on the named database `main`, not `(default)`.

## Storage rules to merge

```
match /ytagent/final-cuts/{uid}/{videoId}/{fileName} {
  allow read: if request.auth != null && (
    request.auth.uid == uid ||
    request.auth.token.email.lower() == 'harshal.arakala@gmail.com'
  );
  allow write: if request.auth != null
    && request.auth.uid == uid
    && request.resource.size < 2 * 1024 * 1024 * 1024
    && request.resource.contentType.matches('video/.*');
}
```

## First sign-in

Sign in as `harshal.arakala@gmail.com`. The app creates `ytagent_config/dashboard` with the RPM Trivia channel, two editor placeholders, one partner placeholder, and one short per editor per day. Replace the placeholder names and add each person's Google email in Settings. Those emails are the allowlist.
