# Forum

An unofficial, read-only mobile client for forum.ge, built with Expo and React Native. The site has no public API, so the app fetches its HTML pages and parses them on the device.

This project is not affiliated with, endorsed by, or supported by forum.ge.

## Install

Requires Node.js and npm.

```bash
npm install
```

## Run

```bash
npx expo start
```

## Browser check

forum.ge sometimes asks visitors to pass a Cloudflare browser check, which a plain HTTP request cannot do. The app then shows a "Verify" button that opens the forum in the system WebView, where you complete the check yourself. The window closes when a forum page appears, and the app repeats the requests that failed.

This relies on the system WebView: the app sends the WebView's User-Agent and shares its cookies. When the WebView updates or its data is cleared, the check has to be passed again. Built for Android; not verified on iOS.

## Test, typecheck, lint

```bash
npm test
npm run typecheck
npm run lint
```

Tests read saved HTML pages from `fixtures/`. Names, ids, texts, links and images of forum members in them are replaced with made-up ones.

### Adding a fixture

A newly saved page contains personal data of real people. Scrub it before you commit it:

1. Save the page as `fixtures/<home|forum|topic>/<name>.html`.
2. Run `npm run scrub-fixtures`. It rewrites new pages in place and leaves pages that are already scrubbed alone.
3. Read the diff before you commit. The script only knows the markup it has seen, and it keeps dates, view counts and reply counts.
