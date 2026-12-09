# @project-gitgone/server

## 26.12.1

### Patch Changes

- [`9bfc802`](https://github.com/project-gitgone/server/commit/9bfc802f51458534e56e1d85aa7a73d306c37408) Thanks [@Asuniia](https://github.com/Asuniia)! - The page of a share link now uses the look of the rest of GitGone: light and dark themes, brand colours and logo, a compact button to reveal the secret, then the secret in a code block with a copy button. The welcome page and the share page share one stylesheet. The welcome page is now in English and reworked: the GitGone mark, the CLI commands on a self-hosted instance (hidden on an instance managed by GitGone Cloud once it is set up), then the address, the version and a link to the documentation in one quiet line. The pulsing dot is gone; an orange or red title only appears when the instance needs to be set up or something is wrong.

## 26.12.0

### Minor Changes

- [`74644f8`](https://github.com/project-gitgone/server/commit/74644f844dfa39386054fd2e69268e64454d03c9) Thanks [@Asuniia](https://github.com/Asuniia)! - Projects and environments can be archived, restored and deleted. An archived project or environment refuses reads, pushes and CI tokens with the `PROJECT_ARCHIVED` or `ENVIRONMENT_ARCHIVED` code, keeps its history and audit, and is hidden from `GET /api/projects` unless `archived=1` is given. Only an archived one can be deleted, by sending its name to confirm.

- [`bcd3021`](https://github.com/project-gitgone/server/commit/bcd3021a2eaad31e01cd7070a072356754960004) Thanks [@Asuniia](https://github.com/Asuniia)! - Device keys: `POST /api/auth/device/challenge` and `/api/auth/device/login` sign in with an Ed25519 signature over a single-use nonce (60 s). `GET|POST /api/devices`, `PATCH|DELETE /api/devices/:id` and `GET /api/devices/:id/identity` manage a user's machines; revoking one ends its sessions. Pairing: `POST /api/devices/pairings`, `/claim`, `GET /api/devices/pairings/:id`, `/approve`, `/collect`, with an 8-character code valid 10 minutes. Devices are removed on credentials reset, deactivation and access reset. New audit events `devices.add|rename|revoke` and `auth.device`.

- [`bcd3021`](https://github.com/project-gitgone/server/commit/bcd3021a2eaad31e01cd7070a072356754960004) Thanks [@Asuniia](https://github.com/Asuniia)! - Only post-quantum keys are accepted: RSA public keys and RSA-wrapped project or environment keys are refused with `CLI_OUTDATED`. New `GET /api/keys/mine` and `POST /api/keys/migrate` replace a user's RSA key and all their RSA copies in one transaction, after checking a continuity signature made with the RSA key. Members still on RSA are left out of key recipients until they migrate. Breaking: CLIs older than this release can no longer create projects, share or rotate keys.

- [`bcd3021`](https://github.com/project-gitgone/server/commit/bcd3021a2eaad31e01cd7070a072356754960004) Thanks [@Asuniia](https://github.com/Asuniia)! - One-time share links: `POST /api/shares` stores an end-to-end encrypted payload (up to 64 KiB, 1 hour to 7 days), `POST /api/shares/:id/open` returns it once and deletes it, and `GET /s/:id` serves a page that decrypts it in the browser after a click, with a strict Content-Security-Policy. Exposures: when a user loses a project or environment key, the server records the environments and versions they could read; `GET /api/projects/:id/environments/:environment/exposures` lists them and `POST .../exposures/resolve` closes them. New audit events `shares.create|open` and `exposures.resolve`.

- [`55eb29a`](https://github.com/project-gitgone/server/commit/55eb29a23faac57e0e8ab52d817c1a408bfdcec9) Thanks [@Asuniia](https://github.com/Asuniia)! - Accept signed versions (`cryptoVersion` 3) and refuse unsigned pushes from up-to-date clients (`cryptoVersion` 2) with `CLI_OUTDATED`.

## 26.11.2

### Patch Changes

- [`8d18b81`](https://github.com/project-gitgone/server/commit/8d18b81d2d3d588c9fdcadacead90d1489a2bf3a) Thanks [@Asuniia](https://github.com/Asuniia)! - A project configured for memory-only injection no longer lets a past version be downloaded to disk: `GET /api/secrets/version/:id` now needs `mode=memory`, like the latest version. Both answer with the `MEMORY_ONLY` code.

## 26.11.1

### Patch Changes

- [`3dd06c3`](https://github.com/project-gitgone/server/commit/3dd06c381b03e8d163ee2d96d895da04a73ab6ce) Thanks [@Asuniia](https://github.com/Asuniia)! - Reading the key of a project that nobody holds yet answers `KEY_NOT_INITIALIZED`, so the CLI can create it. Setting up the key of a project is refused once a member holds it, so a second, different key can no longer be created.

## 26.11.0

### Minor Changes

- [`c82698d`](https://github.com/project-gitgone/server/commit/c82698daef46bbe06d6cdd147bba5e289c050e5d) Thanks [@Asuniia](https://github.com/Asuniia)! - New `GET /api/projects/:id/timeline` endpoint: the versions of every environment of a project, newest first, with key rotations and environment creations, limited to the environments the user can read the history of. Rollback pushes now record the restored version (`rollbackOf`) on the new version.

### Patch Changes

- [`c82698d`](https://github.com/project-gitgone/server/commit/c82698daef46bbe06d6cdd147bba5e289c050e5d) Thanks [@Asuniia](https://github.com/Asuniia)! - GitGone Cloud can again reset an instance, reset its access (sessions, CI tokens, key rotation required) and revoke the sessions of a member whose authorization was removed: the management routes were missing from the released server. Cloud login errors are logged, and an unreachable cloud is reported as such to the CLI.

## 26.10.8

### Patch Changes

- [`a9e6a4a`](https://github.com/project-gitgone/server/commit/a9e6a4a42cf0a3928aba40c371be0742b6579f28) Thanks [@Asuniia](https://github.com/Asuniia)! - Error messages point to the new CLI command names: `gitgone key share` and `gitgone account password`.

- [`9361017`](https://github.com/project-gitgone/server/commit/9361017ced8a3563a6efba00d0527fa4c472b3fe) Thanks [@Asuniia](https://github.com/Asuniia)! - An instance is now initialized only once it has an active owner, so a member who signs in before the setup no longer blocks the creation of the administrator. On a GitGone Cloud instance, the owner of the organization becomes owner of the instance when signing in with the cloud (promotion only), and the password setup is closed. The welcome page always points to `gitgone login`.

- [`a59675b`](https://github.com/project-gitgone/server/commit/a59675bcd706a03d8652b16be9e67b20b1f8b14a) Thanks [@Asuniia](https://github.com/Asuniia)! - Remove the unused `DB_ALLOW_MIGRATIONS_IN_PRODUCTION` variable: migrations always run when the server starts.

## 26.10.7

### Patch Changes

- [#4](https://github.com/project-gitgone/server/pull/4) [`f9eba26`](https://github.com/project-gitgone/server/commit/f9eba2696f21137460f2c3a437ebd9d587ce0b4e) Thanks [@Asuniia](https://github.com/Asuniia)! - New status-style home page showing whether the instance is healthy, needs setup or has a problem, with the CLI commands to copy. It can be hidden with `STATUS_PAGE=false`. New endpoints for the cloud console: team listing, a user's permissions on a team and a project, and linking a cloud member. Development setup with Postgres on port 5433 and a dedicated test database on 5434.
