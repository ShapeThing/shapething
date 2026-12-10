---
title: Events
---

| Prop                       | Default | Description                                                                                                                                                                                                                                        |
| -------------------------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `onSubmit`                 | —       | Called with a `SubmitResult` when the form is submitted. In facet mode, called with the filter shape instead.                                                                                                                                      |
| `onDirtyChange`            | —       | Edit mode: called with `true` when the form has unsaved changes and `false` when it no longer does. <small><a href="https://storybook-shacl-renderer.shapething.com/?path=/story/environment-ondirtychange--change-and-back">Storybook</a></small> |
| `formActions`              | —       | Edit mode: your own buttons in the form's footer, before the submit button. <small><a href="https://storybook-shacl-renderer.shapething.com/?path=/story/environment-formactions--form-actions">Storybook</a></small>                              |
| `enableSaveWithViolations` | `false` | Edit mode: allow saving data that does not conform, through a "Save with validation failures" button.                                                                                                                                              |
