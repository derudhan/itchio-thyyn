<h1 align="center">
  <img height="32" width="32" src="https://cdn.simpleicons.org/itchdotio/fff" alt="itch.io">
  <code>thyyn.itch.io</code>
</h1>

<div align="center">

Source code and build pipeline for my itch.io profile page.

Stylesheet: [`src/styles.css`](src/styles.css)
|
Template: [`src/content.html`](src/content.html)
|
Profile data: [`src/profile.json`](src/profile.json)

<br>

<img height="20" src="https://img.shields.io/github/actions/workflow/status/derudhan/itchio-thyyn/build.yml?branch=main&style=flat-square&label=build" alt="build status">
<img height="20" src="https://img.shields.io/github/size/derudhan/itchio-thyyn/dist%2Fstyles.css?branch=main&style=flat-square&logo=css" alt="dist/styles.css size">
<img height="20" src="https://img.shields.io/github/size/derudhan/itchio-thyyn/dist%2Fcontent.html?branch=main&style=flat-square&logo=html5&logoColor=white" alt="dist/content.html size">
<br><br>
<img src="screenshots/1.0.0.webp" alt="thyyn.itch.io profile preview">

</div>

<br>

## itch.io Theme Settings

Settings configured in the itch.io profile theme editor:

| Group | Setting | Value |
| --- | --- | --- |
| **Color** | BG | `#18191C` |
| **Color** | Text | `#FFFFFF` |
| **Color** | Link | `#0098DC` |
| **Text** | Font | `Noto Sans` (`Oswald` is self-hosted in `assets/fonts/`) |
| **Images** | Size | `Full width` |
| **My Projects** | Layout | `Grid` |
| **My Projects** | B. Radius | `0` |
| **Collections** | Layout | `List` |

## Requirements

- [git](https://git-scm.com/)
- GitHub account
- [Bun](https://bun.sh/)
- [ffmpeg](https://ffmpeg.org/) (only required for `bun run optimize:assets`)

## Local Development & Scripts

Install dependencies:

```sh
bun install
```

Start the local preview server:

```sh
bun run dev
```

This fetches the live `thyyn.itch.io` page shell and serves it at `http://localhost:3000/` with hot-reload:

- `/` — live `src/styles.css` + rendered `src/content.html`
- `/?built=1` — compiled `dist/test.css` + `dist/content.html`
- `/?refresh=1` — re-fetch the itch.io page shell

Profile content (nav links, assistant, studio toggle, tech chips, featured games, medals, Myrtle dossier, and footer copy) lives in [`src/profile.json`](src/profile.json). Display name, itch.io username, and version are read from [`package.json`](package.json).

Available scripts:

| Command | Purpose |
| --- | --- |
| `bun run dev` | Local hot-reload preview server |
| `bun run optimize:assets` | Convert `.png`/`.jpg`/`.jpeg` files in `assets/` to `.webp` via `ffmpeg` and update references in `src/` |
| `bun run lint:styles` | Run Stylelint on `src/styles.css` |
| `bun run lint:html` | Run ESLint on `src/content.html` |
| `bun run lint:scripts` | Run ESLint on TypeScript scripts |
| `bun run build` | Minify HTML/CSS, split CSS for itch.io's limit, and write `dist/` |
| `bun run validate:css` | Validate compiled CSS in `dist/` with `csstree-validator` |
| `bun run publish` | Validate, stage `dist/` and source edits, commit, tag `<version>`, and push |
| `bun run audit` | Run `bun audit` |

## Building & Publishing

1. Bump `version` in `package.json`.
2. Run `bun run build` and check `http://localhost:3000/?built=1` (or paste `dist/test.css` and `dist/content.html` into the itch.io editor to test).
3. Commit any new or updated files under `assets/` or `src/scripts/` first, then run:
   ```sh
   bun run publish
   ```
   This validates `dist/`, stages `dist/` plus `src/styles.css`, `src/content.html`, `src/profile.json`, `package.json`, and `bun.lock`, commits `<version>`, creates the git tag, and pushes both.
4. Paste `dist/styles.css` into the itch.io custom CSS field and `dist/content.html` into the profile content field, then save.

## Why This Build Pipeline Exists

itch.io limits profile custom CSS to **5,120 characters**. The build script splits the minified stylesheet into:

1. `dist/styles.css` — stays under 5,120 characters and is pasted directly into itch.io.
2. `dist/i.css` — holds the rest and is loaded via `@import` from [jsDelivr](https://www.jsdelivr.com/), pinned to the `package.json` version tag so cache invalidates cleanly on each release.

Note: loading CSS via `@import` can cause a brief [FOUC](https://en.wikipedia.org/wiki/Flash_of_unstyled_content) on initial page load.

## Credits & License

- **Code & build pipeline:** [MIT License](LICENSE) — forked from [`nndda/itchio-profile`](https://github.com/nndda/itchio-profile) by [nnda](https://nnda.dev).
- **Arknights assets:** Operator art, avatar, anniversary medals, and Rhodes Island emblems are © Hypergryph / Yostar, sourced via [myrtle.moe](https://myrtle.moe) and [`Tumi0321/arknights-ui`](https://github.com/Tumi0321/arknights-ui). This is an unofficial fan profile theme and is not affiliated with Hypergryph or Yostar.
- **Live profile card embed:** [myrtle.moe](https://myrtle.moe).
- **Icons (`arrows-rotate.svg`, `share.svg`):** [Font Awesome Free](https://fontawesome.com/) ([CC BY 4.0](https://fontawesome.com/license/free)).
- **Font:** [Oswald](https://fonts.google.com/specimen/Oswald) by Vernon Adams ([SIL OFL 1.1](https://openfontlicense.org/)).
