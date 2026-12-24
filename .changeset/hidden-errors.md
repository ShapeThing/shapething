---
"@shapething/shacl-renderer": patch
---

A form no longer refuses a submit without showing why. An error in a field that isn't on screen now shows: a tab with one is marked, a collapsed group with one has its title in the error colour, and a required field in a drawer group (`st:DrawerPropertyGroup`) shows without a value too. When none of the errors is in sight, submitting opens the tab or group of the first one and focuses its field, and the previous/next error buttons go through all of them.

The title of a property group that can't be collapsed no longer has a pointer cursor.
