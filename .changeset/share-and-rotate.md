---
"@project-gitgone/server": minor
---

One-time share links: `POST /api/shares` stores an end-to-end encrypted payload (up to 64 KiB, 1 hour to 7 days), `POST /api/shares/:id/open` returns it once and deletes it, and `GET /s/:id` serves a page that decrypts it in the browser after a click, with a strict Content-Security-Policy. Exposures: when a user loses a project or environment key, the server records the environments and versions they could read; `GET /api/projects/:id/environments/:environment/exposures` lists them and `POST .../exposures/resolve` closes them. New audit events `shares.create|open` and `exposures.resolve`.
