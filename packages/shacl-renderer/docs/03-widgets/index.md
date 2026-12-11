---
title: Widgets
---

A widget is what the renderer shows for one property: an editor in edit mode, a viewer in view mode and a facet in facet mode. A group widget shows a `sh:PropertyGroup` and the properties in it.

The renderer picks the editor, viewer or facet that fits the property best, by its datatype, its class and the other constraints of its shape. A property shape picks one itself with `shui:editor`, `shui:viewer` or `st:facet`, such as `shui:editor shui:TextAreaEditor`. A group gets the widget of its type, such as `a st:TabbedPropertyGroup`. With `enableWidgetSwitching` the user can switch between the widgets that fit.

The widgets come from three namespaces:

- [SHACL UI](/documentation/shacl-renderer/widgets/shacl-ui): the editors and viewers of the SHACL 1.2 UI specification, in `shui:`.
- [ShapeThing](/documentation/shacl-renderer/widgets/shapething): the editors, viewers, facets and groups of ShapeThing itself, in `st:`.
- [SHACL core](/documentation/shacl-renderer/widgets/shacl-core): `sh:PropertyGroup`, the group of SHACL itself.

Each widget has a page of its own, with a live example made from its first story in the [Storybook](/documentation/shacl-renderer/storybook) and a link to that story.
