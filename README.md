# YTAgent

Dashboard for **RPM Trivia** (`youtube.com/channel/UCpy_5Tst1P6vEIe7d80gxYw`). Editors drop final cuts, and the channel owner posts them to YouTube and records views and revenue.

## Stack

Same application stack as [personalwebsite](https://github.com/harshalarakala/personalwebsite): Create React App, TypeScript, Tailwind, Firebase Auth (Google), Firestore database `main`, and Firebase Storage.

Subdomain hosting matches [TelepromptX](https://github.com/harshalarakala/TelepromptX): GitHub Pages serves the `/docs` folder on `main`, and `docs/CNAME` is `ytagent.harshalarakala.com`.

## Scripts

```bash
npm install --legacy-peer-deps
npm start
npm run build
```

`npm run build` writes the static site into `docs/`, including the CNAME file. Commit `docs/` and push `main`.

## DNS

At GoDaddy (nameservers `domaincontrol.com`), add the same kind of record used by `promptx.harshalarakala.com`:

| Type | Host | Value |
| --- | --- | --- |
| CNAME | `ytagent` | `harshalarakala.github.io` |

GitHub Pages also serves the project at `https://harshalarakala.github.io/YTAgent/` before the custom domain certificate is ready.

## Access

- Owner: `harshal.arakala@gmail.com`
- Editors and the partner sign in with the Google emails saved in Settings
- Counts are not hardcoded. Defaults are 2 editors, 1 partner, and 1 short per editor per day

YouTube uploading is a queued job (`youtube.uploadState = "queued"`). The browser does not call the YouTube Data API. See `src/services/youtubeUpload.ts`.
