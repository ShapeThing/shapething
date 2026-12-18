import { createHashRouter } from "react-router";
import { owlRoutes } from "../owl/routes.tsx";
import { newResourceRoute, resourceRoute } from "../hierarchy/ResourcePage.tsx";
import { shaclRoutes } from "../shacl/routes.tsx";
import { namedGraphRoute } from "./NamedGraphPage.tsx";
import { Layout } from "./Layout.tsx";

// In the hash, so the host page's own path and query stay untouched.
export function createShaclManagerRouter() {
  return createHashRouter([
    {
      path: "/",
      element: <Layout />,
      children: [namedGraphRoute, resourceRoute, newResourceRoute, shaclRoutes, owlRoutes],
    },
  ]);
}
