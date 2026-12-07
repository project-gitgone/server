---
"@project-gitgone/server": patch
---

Reading the key of a project that nobody holds yet answers `KEY_NOT_INITIALIZED`, so the CLI can create it. Setting up the key of a project is refused once a member holds it, so a second, different key can no longer be created.
