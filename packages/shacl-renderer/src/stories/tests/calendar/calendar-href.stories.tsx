import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";

type Story = StoryObj<ShaclRendererProps>;

// st:href on the label property of a calendar's resources: an event shows the label, so it links
// the way the label would - to the href found on the resource, not to the resource itself. An
// event without that href links to its resource. Hovering a cut-off event shows it whole. Neither
// event has a classification color, so both show in the theme's own event color.
export default {
  title: "Tests/Calendar/st:href and hover",
  component: ShaclRenderer,
  parameters: { maxWidth: false },
};

const shapesGraph = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
  @prefix st: <http://shapething.com/> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:shape a sh:NodeShape ;
    sh:targetClass schema:Event ;
    sh:property [
      sh:path schema:name ; shui:propertyRole shui:LabelRole ; st:href schema:url
    ] , [
      sh:path schema:startDate ; sh:datatype xsd:date ; shui:propertyRole st:StartDateRole
    ] .
`;

const dataGraph = `
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:lecture a schema:Event ;
    schema:name "An unusually long lecture title about the history of the village windmill" ;
    schema:startDate "2026-03-12"^^xsd:date ; schema:url </events/lecture> .
  ex:quiz a schema:Event ; schema:name "Pub quiz" ; schema:startDate "2026-03-20"^^xsd:date .
`;

export const hrefAndHover: Story = {
  name: "Events link to their st:href, and show whole on hover",
  args: {
    shapesGraph,
    dataGraph,
    nodeShapes: [factory.namedNode("http://example.org/shape")],
    mode: "calendar",
    calendarDate: "2026-03-01",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const lecture = await canvas.findByRole(
      "link",
      { name: /village windmill/ },
      { timeout: 5000 },
    );
    expect(lecture.getAttribute("href")).toMatch(/\/events\/lecture$/);
    expect(canvas.getByRole("link", { name: "Pub quiz" })).toHaveAttribute(
      "href",
      "http://example.org/quiz",
    );

    // Without a classification color an event still has the theme's background - not a
    // transparent one, which left its white text invisible.
    // FullCalendar paints it on the event's outer element, the one it sets --fc-event-color on.
    for (const event of canvasElement.querySelectorAll(".st-calendar__event-tooltip")) {
      const outer = event.closest('[style*="--fc-event-color"]')!;
      const background = getComputedStyle(outer).backgroundColor;
      expect(background).not.toBe("rgba(0, 0, 0, 0)");
      expect(background).not.toBe("transparent");
    }

    await userEvent.hover(lecture);
    const tip = await within(canvasElement).findByText(
      (_, element) => element?.classList.contains("st-calendar__event-tip") ?? false,
    );
    expect(tip).toBeVisible();
  },
};
