# Local Issue Tracker

Read the central cross-repo issue tracker conventions at [`../.agents/issue-tracker.md`](../../.agents/issue-tracker.md) (adjust relative path if needed).

- **Tracker root for this repo**: `.agents/tracks/` (flat layout: `<track-slug>/<NN>-<slug>.md`, `map.md`, `spec.md`; standalone tasks in `.agents/tracks/general/`).
  *(Note: If this is an unmigrated legacy repo with an existing `.scratch/` or `.agents/issues/` folder, follow that existing folder structure until migrated).*
- **List issues**: `list-issues --format md`
- **Next unique ticket ID**: `list-issues --next-id`
