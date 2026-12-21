---
paths:
  - "src/**/*.css"
  - "src/**/*.tsx"
---

# UI design rules

Read [`docs/design-system.md`](../../docs/design-system.md) before changing how anything looks, and follow it:

- Colors: only the theme tokens (`--bg`, `--surface`, `--border`, `--text`, `--muted`, `--accent`, `--on-accent`) and
  the state colors listed there. No new hex colors, no colored decoration.
- Type: only `--text-*` sizes and the four `--weight-*` weights, used for the roles in the table.
- Buttons: text buttons are pill-shaped, `--control-md` high, `--text-sm` / `--weight-medium`, icon (16px) before
  the label. Icon buttons use `--control-sm` / `--control-md` and always have an `aria-label` and a `title`.
  Buttons in one row share one height.
- After a visible change, screenshot the page in the light and the dark theme (Playwright) and go through the
  review checklist at the end of the design system before calling it done. For a broader review, use the
  `design:design-critique` and `design:accessibility-review` skills.
