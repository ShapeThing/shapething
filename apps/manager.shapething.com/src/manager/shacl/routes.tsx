import { sh } from "@shapething/shacl-renderer";
import { Navigate, type RouteObject } from "react-router";
import { editRoute, newRoute } from "../app/edit/routes.ts";
import { Found } from "../app/Found.tsx";
import { MetaPage } from "../app/MetaView.tsx";
import { route } from "../app/route.tsx";
import { VocabularyRoute } from "../app/VocabularyRoute.tsx";
import { listTabs, type ListTab } from "./listTabs.ts";
import { shaclMeta } from "./metaShapes.ts";
import { FormPage } from "./FormPage.tsx";
import { RelatedProperties } from "./RelatedProperties.tsx";
import { ShapeUsage } from "./ShapeUsage.tsx";
import {
  PropertiesCount,
  QueriesCount,
  RulesCount,
  GROUP,
  NEW_GROUP,
  OpenFirstList,
  SubjectList,
  SubjectMeta,
} from "./subjectPages.tsx";

// A subject's Edit button is in its section's heading; its dialog's route is below the Meta tab.
const subjectEdit = { edit: { shapes: shaclMeta.shape.edit, at: "meta" } };

const metaRoute: RouteObject = {
  path: "meta",
  element: <SubjectMeta />,
  handle: { label: "tab-meta" },
  children: [editRoute],
};

const listRoute = (path: string, tab: ListTab, Count: () => React.ReactNode): RouteObject => ({
  path,
  element: <SubjectList tab={tab} />,
  handle: { label: tab.label, Count },
  children: [
    {
      path: `:${tab.param}`,
      element: (
        <MetaPage
          param={tab.param}
          shapes={tab.shapes}
          actions={{ deactivate: true, delete: true }}
          heading={{ type: tab.create.type, label: tab.fallbackLabel }}
          aside={tab === listTabs.properties && <RelatedProperties param={tab.param} />}
        >
          <ShapeUsage tab={tab} path={path} />
        </MetaPage>
      ),
      children: [editRoute],
    },
    newRoute(),
    // A shape's property groups open beside its properties, in the tree they head (see
    // ShapePropertyTree). The static segment keeps a group apart from a property.
    ...(tab === listTabs.properties
      ? [
          {
            path: `${GROUP}/:group`,
            element: (
              <MetaPage
                param="group"
                shapes={shaclMeta.shape}
                actions={{ delete: true }}
                heading={{ type: sh("PropertyGroup") }}
              />
            ),
            children: [editRoute],
          },
          newRoute(NEW_GROUP),
        ]
      : []),
  ],
});

const propertiesRoute = listRoute("properties", listTabs.properties, PropertiesCount);

// class/:class gathers what the origin's shapes say about a class; shape/:shape is one shape.
const subjectRoute = (kind: "class" | "shape", title: string): RouteObject =>
  route(
    `${kind}/:${kind}`,
    title,
    [
      // Meta first, but the first list with something in it opens, where the work is.
      { index: true, element: <OpenFirstList /> },
      metaRoute,
      propertiesRoute,
      listRoute("queries", listTabs.queries, QueriesCount),
      listRoute("rules", listTabs.rules, RulesCount),
    ],
    // A class page gathers what several shapes say: nothing of its own to edit or delete, but a
    // shape of the data model's own can be made for it.
    {
      actions:
        kind === "shape"
          ? { ...subjectEdit, delete: true, deactivate: true, specialise: true, preview: "shape" }
          : { createShape: true },
    },
  );

const originRoute = (origin: "managed" | "imported", title: string) =>
  route(origin, title, [
    // No page of its own: an old link lands on the start page.
    { index: true, element: <Navigate to="/" replace /> },
    subjectRoute("class", "kind-class"),
    subjectRoute("shape", "kind-shape"),
    ...(origin === "managed" ? [newRoute("new/shape")] : []),
  ]);

export const shaclRoutes: RouteObject = {
  path: "shapes",
  element: <VocabularyRoute vocabulary="shacl" />,
  children: [
    { index: true, element: <Navigate to="/" replace /> },
    originRoute("managed", "origin-managed"),
    originRoute("imported", "origin-imported"),
    // Across origins: a form merges the shapes of both.
    {
      path: "form/:class",
      element: (
        <Found param="class">
          <FormPage />
        </Found>
      ),
    },
  ],
};
