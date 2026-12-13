# Live World sync

Phase 2A opens a read-only Modeller window from a saved private AI Workspace
World. It receives the latest World Model and applies subsequent saved
revisions through Redux while the Workspace window stays open. Model and view
selection remain local to the Modeller. Phase 1 file commands remain available
in the regular Modeller session.

AI Workspace opens the configured Modeller and reads one pinned World by its
browser or account record ID. The Modeller requests revisions about every
2.5 seconds while visible and on focus. The connection checks the configured
origin, paired window and session ID on every message. The Modeller ignores
older revisions and keeps the last loaded model during connection errors.
The companion window has no World write path.

Configure `NEXT_PUBLIC_MIMRIS_WORKSPACE_ORIGIN` for the Modeller and
`NEXT_PUBLIC_MIMRIS_BASE_URL` for AI Workspace when running across custom
origins. Test with a disposable draft by changing a model in AI Workspace and
observing the new revision and model in the open Modeller without a reload.
