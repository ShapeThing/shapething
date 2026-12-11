// `@shapething/shacl-renderer/internal` - not public API: what shapething.com needs from this
// package to build itself: the ontology, which reads the package's own files (the widgets'
// score.ttl/meta.ttl) that only this package's build can collect, and the namespaces the package
// knows, for the glossary. May change without notice.
export { buildOntology } from "@/ontology/buildOntology.ts";
export { prefixes } from "@/helpers/namespaces.ts";
