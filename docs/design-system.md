# Design system

The rules every screen follows (`REQ-UI-020`, `REQ-UI-024`). The values live as CSS custom properties at the top of
[`src/ui/styles.css`](../src/ui/styles.css): use them instead of new numbers. When a rule here doesn't fit a new
component, change this file first, then the code.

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
| `--text-lg` | 18px | Section headings (`h2`), dialog titles |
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
| `--control-lg` | 40px | Main actions: Shuffle play, the player's Play |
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
- Spacing steps: 4, 8, 12, 16, 24, 32px. Gaps between buttons in a row: 8px.
- Page side padding: 32px (`--page-x`), 16px on phones.

## Layout

- The top bar (`REQ-UI-021`) is sticky; everything else scrolls with the page (`REQ-UI-022`). The bar is translucent
  with a backdrop blur, so the content passing under it is blurred.
- Phones (≤ 640px, `REQ-UI-012`): bottom tab bar, compact player, no sidebar.

## Review checklist

Before a UI change is done, screenshot the changed pages in both themes and check:

1. Only the tokens above (grep the diff for raw `px` font sizes, weights and hex colors).
2. Buttons in the same row have the same height and shape; icons before labels are 16px.
3. One `h1` per page; weights follow the table.
4. Contrast: text ≥ 4.5:1, icons and control borders ≥ 3:1, in both themes.
5. Keyboard: every control reachable, visible focus ring.
