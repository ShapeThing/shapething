---
"@shapething/shacl-renderer": minor
---

`st:MapViewer` shows a place by its property roles: in its `st:ColorRole` color (or that of its classification, as the calendar does), and a point with its `shui:IconRole` (an Iconify name or an image) or `shui:DepictionRole` in the marker. The popup also has its picture and `shui:DescriptionRole`. Clicking a place follows the link to it, or to the `st:href` of its label.

`st:mapCluster true` on its property shape shows points of the same `shui:ClassificationRole` value that are close together as one marker with their number, which zooms in on them. The corners of lines and areas are no longer drawn as points.
