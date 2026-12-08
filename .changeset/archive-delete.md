---
"@project-gitgone/server": minor
---

Projects and environments can be archived, restored and deleted. An archived project or environment refuses reads, pushes and CI tokens with the `PROJECT_ARCHIVED` or `ENVIRONMENT_ARCHIVED` code, keeps its history and audit, and is hidden from `GET /api/projects` unless `archived=1` is given. Only an archived one can be deleted, by sending its name to confirm.
