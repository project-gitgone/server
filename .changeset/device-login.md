---
"@project-gitgone/server": minor
---

Device keys: `POST /api/auth/device/challenge` and `/api/auth/device/login` sign in with an Ed25519 signature over a single-use nonce (60 s). `GET|POST /api/devices`, `PATCH|DELETE /api/devices/:id` and `GET /api/devices/:id/identity` manage a user's machines; revoking one ends its sessions. Pairing: `POST /api/devices/pairings`, `/claim`, `GET /api/devices/pairings/:id`, `/approve`, `/collect`, with an 8-character code valid 10 minutes. Devices are removed on credentials reset, deactivation and access reset. New audit events `devices.add|rename|revoke` and `auth.device`.
