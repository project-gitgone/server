---
"@project-gitgone/server": minor
---

Only post-quantum keys are accepted: RSA public keys and RSA-wrapped project or environment keys are refused with `CLI_OUTDATED`. New `GET /api/keys/mine` and `POST /api/keys/migrate` replace a user's RSA key and all their RSA copies in one transaction, after checking a continuity signature made with the RSA key. Members still on RSA are left out of key recipients until they migrate. Breaking: CLIs older than this release can no longer create projects, share or rotate keys.
