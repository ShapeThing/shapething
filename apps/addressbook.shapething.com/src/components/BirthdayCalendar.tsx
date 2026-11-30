import { ShaclRenderer } from "@shapething/shacl-renderer";
import { use } from "react";
import type { AllContacts, ContactShapes } from "../addressBook.ts";
import { MissingShape } from "./common.tsx";

export function BirthdayCalendar({
  shapesPromise,
  contactsPromise,
  onOpen,
}: {
  shapesPromise: Promise<ContactShapes>;
  contactsPromise: Promise<AllContacts>;
  onOpen: (graph: string) => void;
}) {
  const shapes = use(shapesPromise);
  const { dataGraph, graphOfPerson } = use(contactsPromise);
  if (shapes.nodeShapes.length === 0) return <MissingShape />;

  return (
    <div className="birthdays">
      <ShaclRenderer
        mode="calendar"
        shapesGraph={shapes.shapesGraph}
        nodeShapes={shapes.nodeShapes}
        dataGraph={dataGraph}
        enableInterfaceLanguageSwitcher={false}
        calendarViews={["month"]}
        // Photos are private: not sent through wsrv.nl to be resized.
        enableImageResizing={false}
        // As tall as its box, which fills the page below the header (see .book--calendar).
        calendarOptions={{ height: "100%" }}
        // A person in the calendar opens in the list, rather than at their IRI (their file).
        resolveLink={(href) => {
          const graph = graphOfPerson.get(href);
          return graph
            ? {
                onClick: (event) => {
                  event.preventDefault();
                  onOpen(graph.value);
                },
              }
            : undefined;
        }}
      />
    </div>
  );
}
