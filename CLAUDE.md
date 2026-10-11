# Local Tune

A browser-based local audio player. Requirements: [`docs/srs/00-overview.md`](docs/srs/00-overview.md).

## SRS conventions for this project

- The SRS lives in `docs/srs/`, one file per module: `01-{module}.md`, `02-{module}.md`...
- Requirement ID: `REQ-{MODULE}-{NUMBER}` (e.g. `REQ-AUTH-003`), 3 digits, increasing.
- Statuses: `Draft → Approved → In Progress → Implemented → Tested`.
- **Before implementing a feature**: read the matching SRS module file in `docs/srs/`. If there is no requirement yet, write a Draft before coding (ask the user if information is missing).
- **After implementing**: update the `Status` / `Implementation` / `Tests` fields in the SRS module file AND the matching row in `docs/srs/traceability-matrix.md`. Never update only one of the two. Then tick the matching item in the Feature Tracker of `docs/srs/00-overview.md`.
- **Feature Tracker** (`docs/srs/00-overview.md`): each feature is one checklist item ending with its Req ID. Only tick it when the requirement is `Implemented` or `Tested`; an item without a Req ID is an idea — write the requirement first.
- Commit messages should include the Req ID: `feat({module}): implement REQ-{MODULE}-{NUMBER} <description>`.
- Annotate the code where a requirement is implemented:
  ```
  /**
   * @requirement REQ-{MODULE}-{NUMBER}
   * @see docs/srs/0X-{module}.md
   */
  ```
