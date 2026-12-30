# Forum

An unofficial mobile client for forum.ge, built with Expo and React Native. The site has no public API, so the app fetches its HTML pages and parses them on the device.

This project is not affiliated with, endorsed by, or supported by forum.ge.

## Screenshots

Member names, topics and posts in the pictures are placeholders.

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/home.png" width="160" alt="Home screen"><br>Home</td>
    <td align="center"><img src="docs/screenshots/menu.png" width="160" alt="Menu with subscriptions"><br>Menu and subscriptions</td>
    <td align="center"><img src="docs/screenshots/topic.png" width="160" alt="Topic with a poll"><br>Topic with a poll</td>
    <td align="center"><img src="docs/screenshots/profile.png" width="160" alt="Member profile"><br>Profile</td>
    <td align="center"><img src="docs/screenshots/messages.png" width="160" alt="Private messages"><br>Private messages</td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/new-topic.png" width="160" alt="New topic form"><br>New topic</td>
    <td align="center"><img src="docs/screenshots/search.png" width="160" alt="Search"><br>Search</td>
    <td align="center"><img src="docs/screenshots/advanced-search.png" width="160" alt="Advanced search"><br>Advanced search</td>
    <td align="center"><img src="docs/screenshots/sign-in.png" width="160" alt="Sign-in screen"><br>Sign in</td>
    <td align="center"><img src="docs/screenshots/settings.png" width="160" alt="Settings"><br>Settings</td>
  </tr>
</table>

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

The `Tests` workflow runs all three on every push to `main` and on pull requests.

Tests read saved HTML pages from `fixtures/`. Names, ids, texts, links and images of forum members in them are replaced with made-up ones.

### Adding a fixture

A newly saved page contains personal data of real people. Scrub it before you commit it:

1. Save the page as `fixtures/<home|forum|topic|profile|member>/<name>.html`. `member` holds the pages a signed-in account sees, and those of signing in and out.
2. Run `npm run scrub-fixtures`. It rewrites new pages in place and leaves pages that are already scrubbed alone.
3. Read the diff before you commit. The script only knows the markup it has seen, and it keeps dates, view counts and reply counts. On profile pages it replaces the dates and counts too.

## Release

The version lives in `package.json`, `package-lock.json` and `app.json`. `npm version` bumps all three, derives Android's version code from the version (`1.2.3` becomes `1002003`), commits and tags:

```bash
npm version patch
git push --follow-tags
```

Pushing the tag runs the `Release APKs` workflow. It builds one APK per CPU architecture and a universal one, and publishes them as a GitHub release. It first runs the tests, typecheck and lint on the tagged commit, and builds nothing when one of them fails. It also fails when the tag and the version in the repository disagree.

Running the workflow by hand runs the same checks, builds the same APKs and only attaches them to the run.

To sign with your own key, set the repository secrets `ANDROID_KEYSTORE_BASE64` (the keystore file, base64-encoded), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`. Without them the APKs are signed with the debug key from the Expo template, which is public. Android only updates an app with an APK signed by the same key, so changing the key later means uninstalling the app first.

To install with [Obtainium](https://github.com/ImranR98/Obtainium), add the repository's URL as an app. It asks which APK to use when a release has several.

## License

Copyright (C) 2026 Nikoloz Razmadze

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License as published by the Free Software Foundation, either version 3 of the License, or (at your option) any later version.

This program is distributed in the hope that it will be useful, but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See [LICENSE](LICENSE) for the full text.

The pages in `fixtures/` are forum.ge's markup, kept for testing, and are not covered by this licence.
