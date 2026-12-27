---
"@shapething/shacl-renderer": minor
---

Every modal has its buttons in the same bar at the bottom, in view however long the content is, with Cancel in each that edits something. The "Create new…" modal asks before throwing away what was filled in, and its button says Create instead of Done. Escape no longer closes a modal without asking when the last typed value was not written yet.

The buttons of a modal are in `.st-modal__actions`; the class each modal had for them, such as `.st-reifiers__actions`, is gone.
