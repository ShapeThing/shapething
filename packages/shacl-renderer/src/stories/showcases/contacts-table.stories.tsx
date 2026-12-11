import type { StoryObj } from "@storybook/react-vite";
import { expect, userEvent, waitFor, within } from "storybook/test";
import ShaclRenderer, { type ShaclRendererProps } from "@/outputs/render/render.tsx";
import { factory } from "@/helpers/factory.ts";

type Story = StoryObj<ShaclRendererProps>;

export default {
  title: "Showcases/Contacts table",
  component: ShaclRenderer,
  parameters: { maxWidth: false },
};

// Table mode over an address book: every cell is rendered by the viewer its property shape scores
// for - the contact itself as a label linking to it (sh:values [ shnex:var "focusNode" ]), a
// date, e-mail links, the organisation as its label - so the table shows the same values view
// mode would, a row per contact. Click a header to sort.
const shapesGraph = `
  @prefix sh: <http://www.w3.org/ns/shacl#> .
  @prefix shui: <http://www.w3.org/ns/shacl-ui/> .
  @prefix shnex: <http://www.w3.org/ns/shacl-node-expr#> .
  @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .

  ex:ContactShape a sh:NodeShape ;
    sh:targetClass schema:Person ;
    sh:property ex:contact, ex:birthDate, ex:email, ex:worksFor .

  ex:contact sh:name "Contact"@en, "Contact"@nl ; sh:path ex:self ; sh:values [ shnex:var "focusNode" ] ;
    sh:class schema:Person ; sh:order 0 .
  ex:birthDate sh:name "Birthday"@en, "Verjaardag"@nl ; sh:path schema:birthDate ;
    sh:datatype xsd:date ; sh:order 1 .
  ex:email sh:name "E-mail"@en, "E-mail"@nl ; sh:path schema:email ; sh:nodeKind sh:IRI ;
    shui:viewer shui:HyperlinkViewer ; sh:order 2 .
  ex:worksFor sh:name "Organisation"@en, "Organisatie"@nl ; sh:path schema:worksFor ;
    sh:class schema:Organization ; sh:order 3 .

  ex:PersonLabel sh:targetClass schema:Person ;
    sh:property [ sh:path schema:name ; shui:propertyRole shui:LabelRole ] .
  ex:OrganizationLabel sh:targetClass schema:Organization ;
    sh:property [ sh:path schema:name ; shui:propertyRole shui:LabelRole ] .
`;

const dataGraph = `
  @prefix xsd: <http://www.w3.org/2001/XMLSchema#> .
  @prefix schema: <http://schema.org/> .
  @prefix ex: <http://example.org/> .
  ex:acme a schema:Organization ; schema:name "Acme Widgets" .
  ex:globex a schema:Organization ; schema:name "Globex Bakery" .
  ex:clara a schema:Person ; schema:name "Clara de Vries" ; schema:birthDate "1990-05-01"^^xsd:date ;
    schema:email <mailto:clara@example.org> ; schema:worksFor ex:acme .
  ex:bram a schema:Person ; schema:name "Bram Jansen" ; schema:birthDate "1985-11-20"^^xsd:date ;
    schema:email <mailto:bram@example.org>, <mailto:bram@work.example.org> ; schema:worksFor ex:globex .
  ex:cor a schema:Person ; schema:name "Cor Bakker" ; schema:email <mailto:cor@example.org> .
  ex:dewi a schema:Person ; schema:name "Dewi Visser" ; schema:birthDate "2001-02-14"^^xsd:date ;
    schema:worksFor ex:acme .
`;

export const contactsTable: Story = {
  name: "An address book as a table",
  args: {
    shapesGraph,
    dataGraph,
    nodeShapes: [factory.namedNode("http://example.org/ContactShape")],
    mode: "table",
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const table = await canvas.findByRole("table", {}, { timeout: 5000 });
    await within(table).findByRole("link", { name: "Clara de Vries" });
    const contacts = () =>
      within(table)
        .getAllByRole("row")
        .slice(1)
        .map((row) => within(within(row).getAllByRole("cell")[0]).getByRole("link").textContent);

    // A column of resources sorts by their labels; a contact without one comes last.
    await userEvent.click(within(table).getByRole("button", { name: "Organisation" }));
    await waitFor(() =>
      expect(contacts()).toEqual(["Clara de Vries", "Dewi Visser", "Bram Jansen", "Cor Bakker"]),
    );

    // The contact column itself (sh:values [ shnex:var "focusNode" ]) sorts by the contacts' own
    // labels.
    await userEvent.click(within(table).getByRole("button", { name: "Contact" }));
    await userEvent.click(within(table).getByRole("button", { name: "Contact" }));
    await waitFor(() =>
      expect(contacts()).toEqual(["Dewi Visser", "Cor Bakker", "Clara de Vries", "Bram Jansen"]),
    );
  },
};
