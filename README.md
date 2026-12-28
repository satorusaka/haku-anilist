# AniList (unofficial) for Haku

A Haku extension that shows your [AniList](https://anilist.co): what airs next, what to watch tonight, and your anime and manga lists. AniList has no part in it.

![The widgets](docs/widgets-dark.png)

- **Next episode** (2×1 to 6×1, 2×2, 4×2): the next episode of what you are watching, counting down.
- **Airing this week** (2×2 to 2×8, 4×2, 4×3 to 4×8): the week's episodes by day, of your shows or of the 50 most popular ones on air.
- **Keep watching** (2×2 to 2×8, 4×2, 4×3 to 4×8): where you are in each title, and how far behind. **Keep reading** is the same for manga. With a token, a button marks the episode it names as watched.
- **My list** (2×2 to 2×8, 4×2, 4×3 to 4×8): anime or manga, from one or more lists, your own included, as rows or covers. Sort it, and filter by format, airing status and genre.
- **Pick for tonight** (2×2, 4×2, 4×4): something from Planning, another every day. With a token, a button starts it.
- **Discover** (2×2, 4×2, 4×4 to 4×8): trending, this season, next season, top rated, popular manga or your favourites.
- **Coming soon** (2×2 to 2×8, 4×2, 4×3 to 4×8): days until what you planned, and until sequels of what you finished.
- **My stats** (2×2, 4×2, 4×4), **Activity** (2×2, 4×2) and **Birthdays today** (2×2, 4×2, 4×3 to 4×8).
- **Friends** (2×2, 4×2, 4×3 to 4×8) and **Updates** (2×1, 4×2, 4×3 to 4×8) need a token.

It also has a calendar of episodes for Haku's calendar widgets, banners for backgrounds, and sensors for episodes behind, airing today, days and episodes watched, and unread updates. Titles are in the language you chose on AniList. Titles for adults are left out.

Full pages can show the next episode, and when it airs.

## Set it up

In Studio, install the extension from `satorusaka/haku-anilist`, add the integration and enter your AniList username. That is enough while your profile is public.

For a private profile, Friends, Updates and the buttons, add an access token on the integration's **Settings** tab. AniList's tokens last a year and can change everything on your account except its password; the extension only marks progress and starts titles, and only when someone taps. Anyone at the display can tap, so the buttons are off until you turn on **Allow changes** in the widget's settings.

The token goes only to `graphql.anilist.co`. Never commit one to this repository.

AniList answers 30 requests a minute. The extension keeps your lists for five minutes and finished titles for an hour, so a change made elsewhere takes that long to show.

Needs Haku 0.3.0.

## Develop

Needs Node 24. `npm install` brings [haku-sdk](https://github.com/satorusaka/Haku/blob/main/docs/sdk/getting-started.md), which has everything else.

| Command | What |
| --- | --- |
| `npm run preview` | The widgets with made-up data, at http://127.0.0.1:5181, following your edits |
| `npm run dev -- --settings settings.json` | The module in Haku's sandbox against AniList. Git ignores `settings.json`: `{ "username": "…" }` |
| `npm run build` | Rebuilds `release/` and `haku-extension.json` |
| `npm test` | The module in Haku's sandbox against a made-up AniList |
| `npm run verify` | Checks the release matches the source, Haku accepts it and every widget fits. Needs Chrome or Chromium |

| Path | What |
| --- | --- |
| `haku.config.ts` | The extension: its version, widgets, settings and what the module may reach |
| `src/anilist.ts` | AniList's API: what to ask, and how long to keep it |
| `src/module.ts` | The module Haku runs in its sandbox: AniList's answers to reports |
| `src/capabilities.ts`, `src/choices.ts` | What the module reports, and what widget settings offer |
| `src/airing.ts`, `src/lists.ts`, `src/discover.ts`, `src/profile.ts` | The widgets; `src/parts.ts` holds what they share |
| `src/complications.ts` | The small readings for full pages |
| `release/`, `haku-extension.json` | What Haku installs. Generated: run `npm run build` |

## Release

Bump `version` in `haku.config.ts` (and a widget's own version if it changed), run `npm run build`, `npm test` and `npm run verify`, commit, then publish a GitHub Release whose tag is `v<version>`.

The icon is AniList’s logo from [Simple Icons](https://github.com/simple-icons/simple-icons) (CC0 1.0). It belongs to its owner.
