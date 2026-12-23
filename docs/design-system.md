# Design system

The rules every screen follows (`REQ-UI-020`, `REQ-UI-024`). The values live as CSS custom properties at the top of
[`src/ui/styles.css`](../src/ui/styles.css): use them instead of new numbers. When a rule here doesn't fit a new
component, change this file first, then the code.

## Principles

Local Tune is a simple music player. It does the basics well: browse the library, play, queue, favorites,
playlists. Every design decision starts from these rules (decided 2026-12-22, user):

1. **The music comes first.** Covers, titles and the song that is playing are the loudest things on screen; controls
   stay quiet (grey icons, no color of their own).
2. **One job per screen.** Each page, panel and dialog has one main purpose. A feature that doesn't serve it
   lives somewhere else, or not at all.
3. **Fewer buttons.** Show a control only if most listeners use it most of the time. Rarely used features are
   hidden by default and turned on in Settings (e.g. playback speed, sleep timer) instead of sitting in a bar.
4. **Fewer words.** Icons over labels where the icon is well known (with a tooltip and an `aria-label`). No
   descriptions, hints or helper text that repeat what the control already says; a short message only when
   something went wrong or the screen is empty.
5. **No duplicates.** One feature has one place. Two ways into it are fine (a button and a shortcut), two views of
   it are not.
6. **Quiet until asked.** Extras such as the visualizer and large lyrics open on demand, in the full-screen player,
   never on their own.

When a new feature is proposed, ask first: can the app do without it? Then: can it go in an existing place instead
of a new button?

## Color

Black, white and neutral greys only (`REQ-UI-020`). Color comes from the music: covers, the header tint of album and
playlist pages (`REQ-UI-019`) and, when the user turns it on, the cover accent (`REQ-UI-007`).

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#ffffff` | `#121212` | Page |
| `--surface` | `#f5f5f5` | `#1c1c1c` | Sidebar, player bar, inputs, panels |
| `--border` | `#e5e5e5` | `#2e2e2e` | Lines, hover background of nav items and icon buttons |
| `--text` | `#171717` | `#ededed` | Text, icons |
| `--muted` | `#6b6b6b` | `#a3a3a3` | Secondary text, idle icons |
| `--accent` | = `--text` | = `--text` | Primary buttons, on toggles, checked boxes, the playing song |
| `--on-accent` | `#ffffff` | `#121212` | Text and icons on the accent |

- The only other colors are states: red `#e03131` for errors and destructive actions, orange `#e67700` for
  warnings, green `#2f9e44` for "granted" badges. Never as decoration.
- Hover and selection use the neutral overlays `--row-hover` / `--row-selected` (`REQ-UI-014`), never the accent.
- A state never relies on color alone: the current nav item is a filled pill, an "on" toggle has a dot, the
  playing song is semibold with the equalizer.

## Type

One family: **Inter** (variable, bundled from `@fontsource-variable/inter` so it works offline and
every weight below renders as drawn; the system font is only the fallback — Windows' Segoe UI has no 500).
Sizes:

| Token | Size | Use |
|---|---|---|
| `--text-xs` | 12px | Times in the player, badges |
| `--text-sm` | 14px | Buttons, menus, secondary text (artist under a title, meta lines), labels, column headers |
| `--text-md` | 16px | Body, song titles, nav items |
| `--text-lg` | 18px | Section headings (`h2`), dialog titles, the count after a view title, in brackets (`--muted`, regular) |
| `--text-xl` | 28px | View titles (`h1`: Songs, Albums…) |
| — | `clamp(1.6rem, 4vw, 2.6rem)` | Album / playlist / artist name in a page header |

Weights — only these four:

| Token | Weight | Use |
|---|---|---|
| `--weight-regular` | 400 | Body text, secondary text (artist, album, durations) |
| `--weight-medium` | 500 | Song titles, nav items, buttons, field and option labels, column headers |
| `--weight-semibold` | 600 | Headings `h2`/`h3`, card titles, the playing song, the current item of a menu |
| `--weight-bold` | 700 | Page titles (`h1`) and the brand only |

Don't use bold for emphasis inside a line; don't write labels in all caps (the "Album" / "Playlist" kind above a
page title is the one exception).

## Controls

| Token | Height | Use |
|---|---|---|
| `--control-sm` | 32px | Icon buttons inside rows, panels and dialogs |
| `--control-md` | 36px | Text buttons, icon buttons in bars (top bar, player bar), the search field |
| `--control-lg` | 40px | Main actions: Shuffle play, the player's Play, the Play over an album card's cover |
| — | 56px | The round Play of an album or playlist header only |

- **Text button** (any `<button>` without a class, `.primary`, `.danger`): `--control-md` high, 14px side padding,
  `--text-sm`, `--weight-medium`, pill-shaped (`--radius-pill`). An icon goes before the label, 16px, 6px gap.
  Kinds: default (outlined), `.primary` (filled with the accent), `.danger` (filled red).
- **Icon button** (`.icon-button`): round, `--control-md` by default, `--control-sm` in rows and panels. The icon is
  20px (`--control-md`) or 16–18px (`--control-sm`). Always an `aria-label` and a `title`.
- Buttons in one row share one height. Disabled: 35–45% opacity, no hover change.
- Icons: 16px in text buttons, menus and inputs; 20px in icon buttons; 22px in the sidebar.

## Shape and spacing

- Radius: `--radius-sm` (6px) rows, inputs, small surfaces; `--radius-md` (10px) nav items, cards, panels, dialogs;
  `--radius-pill` buttons, chips and the search field. Covers: 4px in rows, 8px on cards, 10px in headers.
- Cards (albums, artists, playlists): on hover a `--row-hover` background with `--radius-md`, drawn 8px outside
  the card so the grid doesn't move. An album card's round Play (accent fill) sits 8px from the cover's bottom right.
- Song rows and the queue: the Play / Pause / lock button covers the song's cover, on a dark scrim with a white icon
  (the one place white is drawn on a fixed dark color, so it reads on any cover). One click on a row plays it.
- Settings: each group is its `h2` and a card (`--surface`, `--border`, `--radius-md`); rows inside have 16px side
  padding and a `--border` line under each but the last, across the card's full width.
- Spacing steps: 4, 8, 12, 16, 24, 32px. Gaps between buttons in a row: 8px.
- Page side padding: 32px (`--page-x`), 16px on phones.

## Layout

- The top bar (`REQ-UI-021`) is sticky; everything else scrolls with the page (`REQ-UI-022`). The bar is translucent
  with a backdrop blur, so the content passing under it is blurred.
- Phones (≤ 640px, `REQ-UI-012`): bottom tab bar, compact player, no sidebar.

## Review checklist

Before a UI change is done, screenshot the changed pages in both themes and check:

1. Principles: is there a button, label or line of text that could go? Does the feature already live somewhere else?
2. Only the tokens above (grep the diff for raw `px` font sizes, weights and hex colors).
3. Buttons in the same row have the same height and shape; icons before labels are 16px.
4. One `h1` per page; weights follow the table.
5. Contrast: text ≥ 4.5:1, icons and control borders ≥ 3:1, in both themes.
6. Keyboard: every control reachable, visible focus ring.
