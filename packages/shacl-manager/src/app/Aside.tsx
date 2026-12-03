import { Localized } from "@fluent/react";
import { Suspense } from "react";
import { termKey } from "../data-model/rdf.ts";
import { RelatedShapes } from "../shacl/RelatedShapes.tsx";
import { useSubject } from "../shacl/useSubject.ts";
import { useOrigin } from "./paths.ts";
import { createResizer } from "./Resizer.tsx";

// The minimum and maximum match the clamp() in layout.css (12rem and 40rem at the default font size).
const AsideResizer = createResizer({
  property: "--st-aside-width",
  storageKey: "st-aside-width",
  min: () => 192,
  max: 640,
  label: "resize-aside",
  edge: "start",
});

// The right-hand column of a class or shape page; the layout's grid only makes room for it then.
export function Aside() {
  const subject = useSubject();
  const origin = useOrigin();
  if (!subject || subject.kind === "group") return null;

  return (
    <aside className="st-manager__aside">
      <section className="st-manager__aside-content">
        <h3>
          <Localized id="related-shapes" />
        </h3>
        <Suspense
          key={`${origin} ${subject.kind} ${termKey(subject.term)}`}
          fallback={<Localized id="related-shapes-loading" />}
        >
          <RelatedShapes subject={subject} origin={origin} />
        </Suspense>
      </section>
      <AsideResizer />
    </aside>
  );
}
