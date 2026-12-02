# Python utilities — legacy/maintenance only

These Python files are **not used by the Next.js application**. They are
one-off maintenance scripts kept for reference.

## Layout

- `scripts/` — one-off fix/migration scripts written for the original static
  site (HTML/JS files that now live in `old-files/`). They operate on relative
  paths from the repository root and are not part of the build.
- `fruitingo_backend/` — incomplete legacy Django backend stub (migrations,
  templates, static helpers). Superseded by `src/app/api/` + Supabase. Kept
  for reference only; it is not runnable as-is (no `manage.py`).

## Dependencies

`scripts/` uses only the Python standard library (`os`, `re`).
`fruitingo_backend/` would require Django if ever revived (see its README).

No Python virtualenv is committed; create one locally if needed
(`python -m venv .venv`) — `.venv`/`venv` are git-ignored.

## Communication with the app

None required. The app does not call Python; Python does not call the app.
If a future Python tool needs app data, use the HTTP API (`/api/...`) or
Supabase directly — never import across the boundary.
