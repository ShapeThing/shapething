---
title: Overview
---

A SHACL toolkit for React. Give it a SHACL shapes graph and an RDF data graph and it renders a
user interface for them:

- **edit** – a form for creating or updating a resource,
- **view** – a read-only presentation of a resource,
- **facet** – faceted search/filtering over the instances in a graph.

Validation runs live as you edit. The package implements the
[SHACL 1.2 Core](https://www.w3.org/TR/shacl12-core/) specification and the proposed SHACL-UI
(`shui:`, `http://www.w3.org/ns/shacl-ui/`) extension: widget selection through declarative
scoring, value-node labels via property roles, language resolution, and federated search.

Part of [ShapeThing](https://shapething.com).
