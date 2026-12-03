import { createHashRouter } from "react-router";
import { owlRoutes } from "../owl/routes.tsx";
import { shaclRoutes } from "../shacl/routes.tsx";
import { dataModelRoute } from "./DataModelPage.tsx";
import { Layout } from "./Layout.tsx";
import { validateRoute } from "./ValidatePage.tsx";
import { Home } from "./VocabularyRoute.tsx";

// In the hash, so the host page's own path and query stay untouched.
export function createShaclManagerRouter() {
  return createHashRouter([
    {
      path: "/",
      element: <Layout />,
      children: [
        { index: true, element: <Home /> },
        dataModelRoute,
        validateRoute,
        shaclRoutes,
        owlRoutes,
      ],
    },
  ]);
}
