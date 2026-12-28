---
title: Mode and widgets
---

| Prop            | Default                | Description                                                                                                                                                                                                                                                                    |
| --------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mode`          | `"edit"`               | `"edit"`, `"view"`, `"report"`, `"facet"`, `"table"`, `"calendar"`, `"list"` or `"triples"`, see [Modes](/documentation/shacl-renderer/modes). <small><a href="https://storybook-shacl-renderer.shapething.com/?path=/story/environment-mode--edit-mode">Storybook</a></small> |
| `preprocessors` | `defaultPreprocessors` | The steps that prepare the shapes and data before rendering.                                                                                                                                                                                                                   |
| `widgets`       | `defaultWidgets`       | The widgets to choose from. Give it something, even `defaultWidgets` with your own spread in, and the bundled widgets are not loaded.                                                                                                                                          |
