import { Navigate, type RouteObject } from "react-router";
import { editRoute, newRoute } from "../app/edit/routes.ts";
import { MetaPage } from "../app/MetaView.tsx";
import { OriginIntro } from "../app/OriginIntro.tsx";
import { route } from "../app/route.tsx";
import { VocabularyOverview } from "../app/VocabularyOverview.tsx";
import { VocabularyRoute } from "../app/VocabularyRoute.tsx";
import { ClassIndividuals, ClassIndividualsCount } from "./ClassIndividuals.tsx";
import { ClassProperties, ClassPropertiesCount } from "./ClassProperties.tsx";
import { owlMeta } from "./metaShapes.ts";

const classRoute = (): RouteObject =>
  route(
    ":class",
    "kind-class",
    [
      { index: true, element: <Navigate to="meta" replace /> },
      {
        path: "meta",
        element: <MetaPage param="class" shapes={owlMeta.class} />,
        handle: { label: "tab-meta" },
        children: [editRoute],
      },
      {
        path: "properties",
        element: <ClassProperties />,
        handle: { label: "tab-properties", Count: ClassPropertiesCount },
        children: [
          {
            path: ":property",
            element: (
              <MetaPage
                param="property"
                shapes={owlMeta.property}
                heading
                actions={{ delete: true }}
              />
            ),
            children: [editRoute],
          },
          newRoute(),
        ],
      },
      {
        path: "individuals",
        element: <ClassIndividuals />,
        handle: { label: "tab-individuals", Count: ClassIndividualsCount },
        children: [
          {
            path: ":individual",
            element: (
              <MetaPage
                param="individual"
                shapes={owlMeta.individual}
                heading
                actions={{ delete: true }}
              />
            ),
            children: [editRoute],
          },
          newRoute(),
        ],
      },
    ],
    // The class's Edit button is in the section's heading; its dialog's route is below the Meta tab.
    {
      actions: {
        edit: { shapes: owlMeta.class.edit, at: "meta" },
        delete: true,
        preview: "class",
        createShape: true,
      },
    },
  );

export const owlRoutes: RouteObject = {
  path: "knowledge",
  element: <VocabularyRoute vocabulary="owl" />,
  children: [
    { index: true, element: <VocabularyOverview perspective="knowledge" /> },
    route("managed", "origin-managed", [
      { index: true, element: <OriginIntro perspective="knowledge" origin="managed" /> },
      classRoute(),
      newRoute(),
    ]),
    route("imported", "origin-imported", [
      { index: true, element: <OriginIntro perspective="knowledge" origin="imported" /> },
      classRoute(),
    ]),
  ],
};
