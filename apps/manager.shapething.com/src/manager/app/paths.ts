import { useMatch } from "react-router";

// `label`: a message id, see l10n/ftl.
export const perspectives = [
  { path: "shapes", label: "perspective-shapes" },
  { path: "knowledge", label: "perspective-knowledge" },
] as const;

export const origins = [
  { path: "managed", label: "origin-managed" },
  { path: "imported", label: "origin-imported" },
] as const;

export type Perspective = (typeof perspectives)[number]["path"];
export type Origin = (typeof origins)[number]["path"];
export type SubjectKind = "shape" | "class";

export const subjectPath = (origin: Origin, kind: SubjectKind, segment: string) =>
  `/shapes/${origin}/${kind}/${segment}`;

export const classPath = (origin: Origin, segment: string) => `/knowledge/${origin}/${segment}`;

// The form for a class's instances: every shape that applies to it, merged (FormPage).
export const formPath = (segment: string) => `/shapes/form/${segment}`;

// A resource of a data graph, such as a concept, by its IRI (or blank node) as termToSegment
// writes it. Here rather than in ResourcePage so the search can build its paths without the page.
export const resourcePath = (resource: string) => `/data/${resource}`;
export const NEW_RESOURCE_PATH = "/data/new";

// The page that explains a class the manager knows, by its topic (about/topics.ts), and the list of them.
export const ABOUT_PATH = "/about";
export const aboutPath = (topic: string) => `${ABOUT_PATH}/${topic}`;

const isPerspective = (path?: string): path is Perspective =>
  perspectives.some((tab) => tab.path === path);
const isOrigin = (path?: string): path is Origin => origins.some((tab) => tab.path === path);

// The perspective and origin in the route, undefined outside of them, such as on the data model's page.
function usePlace(): { perspective: Perspective; origin: Origin } | undefined {
  const params = useMatch("/:perspective/:origin/*")?.params;
  if (!isPerspective(params?.perspective) || !isOrigin(params?.origin)) return undefined;
  return { perspective: params.perspective, origin: params.origin };
}

// Outside of an origin, the data model's own.
export const useOrigin = (): Origin => usePlace()?.origin ?? "managed";

// The perspective in the route, its own overview page included; undefined outside of both.
export function usePerspective(): Perspective | undefined {
  const path = useMatch("/:perspective/*")?.params.perspective;
  return isPerspective(path) ? path : undefined;
}
