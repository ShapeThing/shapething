import { createHashRouter } from "react-router";
import { owlRoutes } from "../owl/routes.tsx";
import { newResourceRoute, resourceRoute } from "../hierarchy/ResourcePage.tsx";
import { shaclRoutes } from "../shacl/routes.tsx";
import { namedGraphRoute } from "./NamedGraphPage.tsx";
import { NotFound } from "./Found.tsx";
import { graphRoute } from "./GraphPage.tsx";
import { Layout } from "./Layout.tsx";

// In the hash, so the host page's own path and query stay untouched.
export function createShaclManagerRouter() {
  const router = createHashRouter([
    {
      path: "/",
      element: <Layout />,
      children: [
        namedGraphRoute,
        graphRoute,
        resourceRoute,
        newResourceRoute,
        shaclRoutes,
        owlRoutes,
        { path: "*", element: <NotFound /> },
      ],
    },
  ]);
  skipRepeatedEntries(router);
  return router;
}

// Back always leads to another page. A redirect can end on the page it was opened from: an edit form
// that closes, or a class clicked again, which opens its first property again. That would leave the
// same page twice in the history, and Back between them would seem to do nothing: go back to the
// first of the two instead.
function skipRepeatedEntries(router: ReturnType<typeof createHashRouter>) {
  // The page of each entry, by the index React Router keeps in the history's state.
  const pages = new Map<number, string>();
  let last = router.state.location.pathname + router.state.location.search;
  let goingBack = false;
  router.subscribe(({ location, historyAction, navigation }) => {
    if (navigation.state !== "idle") return;
    const page = location.pathname + location.search;
    const before = last;
    last = page;
    if (historyAction !== "REPLACE") goingBack = false;
    // None on an entry the host made.
    const index = (window.history.state as { idx?: number } | null)?.idx;
    if (index === undefined) return;
    if (historyAction === "PUSH" && pages.get(index) !== page) pages.set(index - 1, before);
    pages.set(index, page);
    if (historyAction !== "REPLACE") return;
    if (!goingBack && pages.get(index - 1) === page) {
      // Once: a redirect may be done twice before the browser is back.
      goingBack = true;
      void router.navigate(-1);
    }
  });
  pages.set((window.history.state as { idx?: number } | null)?.idx ?? 0, last);
}
