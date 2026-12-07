---
"@project-gitgone/server": patch
---

A project configured for memory-only injection no longer lets a past version be downloaded to disk: `GET /api/secrets/version/:id` now needs `mode=memory`, like the latest version. Both answer with the `MEMORY_ONLY` code.
