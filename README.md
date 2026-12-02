# YTAgent

Dashboard for **RPM Trivia** (`youtube.com/channel/UCpy_5Tst1P6vEIe7d80gxYw`). Editors drop final cuts, and the channel owner posts them to YouTube and records views and revenue.

## Stack

Same application stack as [personalwebsite](https://github.com/harshalarakala/personalwebsite): Create React App, TypeScript, Tailwind, Firebase Auth (Google), Firestore database `main`, and Firebase Storage.

Subdomain hosting matches [TelepromptX](https://github.com/harshalarakala/TelepromptX): GitHub Pages serves the `/docs` folder on `main`, and `docs/CNAME` is `ytagent.harshalarakala.com`.

## Scripts

```bash
npm install --legacy-peer-deps
cp .env.example .env
npm start
npm run build
```

Set `REACT_APP_FIREBASE_API_KEY` in `.env`. That file is not committed. Create React App inlines it when you start or build.

`npm run build` writes the static site into `docs/`, including the CNAME file. Commit `docs/` and push `main`.

## DNS

At GoDaddy (nameservers `domaincontrol.com`), add the same kind of record used by `promptx.harshalarakala.com`:

| Type | Host | Value |
| --- | --- | --- |
| CNAME | `ytagent` | `harshalarakala.github.io` |

Until that record exists, `https://harshalarakala.github.io/YTAgent/` redirects to the custom domain and does not load.

## Access

- Owner: `harshal.arakala@gmail.com`. Sends inspiration links, reviews cuts, posts to YouTube, records views and revenue
- Management partner: sees every queue, video, and payment, and reviews cuts. Does not post or edit money
- Editors: see only their own queue, and submit final cuts against an inspiration link
- Everyone signs in with the Google email saved in Settings
- Counts are not hardcoded. Defaults are 2 editors, 1 management partner, and 1 short per editor per day

Each editor has their own queue: inspiration links to copy (`ytagent_inspirations`) and final cuts waiting to be posted (`ytagent_videos`).

YouTube uploading is a queued job (`youtube.uploadState = "queued"`). The browser does not call the YouTube Data API. See `src/services/youtubeUpload.ts`.
