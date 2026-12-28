// The apps built with ShapeThing, shown on /examples and with each package on /documentation. Their
// screenshots are taken by scripts/screenshots, see shots.ts there.

import type { ImageMetadata } from "astro";
import addressbook from "../assets/screenshots/app-addressbook.png";
import addressbookBirthdays from "../assets/screenshots/app-addressbook-birthdays.png";
import addressbookContact from "../assets/screenshots/app-addressbook-contact.png";
import addressbookEdit from "../assets/screenshots/app-addressbook-edit.png";
import addressbookSearch from "../assets/screenshots/app-addressbook-search.png";
import influence from "../assets/screenshots/app-influence.png";
import influenceIdeas from "../assets/screenshots/app-influence-ideas.png";
import influencePerson from "../assets/screenshots/app-influence-person.png";
import influenceSearch from "../assets/screenshots/app-influence-search.png";
import influenceTimeline from "../assets/screenshots/app-influence-timeline.png";
import manager from "../assets/screenshots/app-manager.png";
import managerEdit from "../assets/screenshots/app-manager-edit.png";
import managerGraph from "../assets/screenshots/app-manager-graph.png";
import managerChart from "../assets/screenshots/app-manager-chart.png";
import managerOverview from "../assets/screenshots/app-manager-overview.png";
import managerResources from "../assets/screenshots/app-manager-resources.png";
import { packages } from "./packages";

type PackageDirectory = (typeof packages)[number]["directory"];

export type App = {
  title: string;
  url: string;
  // The app's directory in apps/ of the repository.
  directory: string;
  summary: string;
  description: string;
  screenshot: ImageMetadata;
  // More screenshots, of the interesting parts of the app, at most five.
  gallery: { image: ImageMetadata; caption: string }[];
  // The packages it uses, by their directory, in the order of packages.ts.
  packages: PackageDirectory[];
};

export const apps: App[] = [
  {
    title: "Manager",
    url: "https://manager.shapething.com",
    directory: "manager.shapething.com",
    summary: "Edit SHACL shapes and OWL ontologies.",
    description:
      "Works on a folder of Turtle files on your computer or on the named graphs of a SPARQL endpoint. A folder that is a git repository can be committed and pushed from the browser. Its forms are themselves made from shapes.",
    screenshot: manager,
    gallery: [
      {
        image: managerOverview,
        caption:
          "The page of a dataset: what it is about, and its graphs, each with whether it holds knowledge, shapes, data or visualisations.",
      },
      {
        image: managerResources,
        caption:
          "A recipe shown through its shape, next to the other recipes and the filters, which are made from the same shapes.",
      },
      {
        image: managerGraph,
        caption: "The Graph view: classes and shapes with their properties, and how they relate.",
      },
      {
        image: managerEdit,
        caption:
          "Editing a property shape, in a form that is itself made from SHACL shapes by @shapething/shacl-renderer.",
      },
      {
        image: managerChart,
        caption:
          "The guests of each restaurant through the year, a chart made from a saved SPARQL query. Queries can also become tables, calendars, timelines, maps, galleries and networks.",
      },
    ],
    packages: ["shacl-renderer", "typed-sparql", "sparql-editor", "text-store", "local-store"],
  },
  {
    title: "Influence",
    url: "https://influence.shapething.com",
    directory: "influence.shapething.com",
    summary: "Explore who influenced whom, with data from Wikidata.",
    description:
      "Start with a person, open the people they influenced, and follow the chain. Every query is a SPARQL file with generated types, and every column, card and modal is a shape rendered in view mode.",
    screenshot: influence,
    gallery: [
      {
        image: influenceSearch,
        caption:
          "Search Wikidata for a philosopher to start with; the results are rendered by shacl-renderer from a teaser shape.",
      },
      {
        image: influencePerson,
        caption:
          "Everything about a person in one modal, laid out by a shacl-renderer shape with the app's own widgets, such as the influence bar.",
      },
      {
        image: influenceIdeas,
        caption:
          "A person's works, ideas and interests sit in tabs, each one a property group of the shape.",
      },
      {
        image: influenceTimeline,
        caption: "A timeline of the lifespans of everyone in the chain you have followed.",
      },
    ],
    packages: ["shacl-renderer", "typed-sparql"],
  },
  {
    title: "Address book",
    url: "https://addressbook.shapething.com",
    directory: "addressbook.shapething.com",
    summary: "Your contacts in a folder on your computer.",
    description:
      "One Turtle file per person, nothing sent anywhere. What a contact holds is a SHACL shape in the same folder, so you can change the form yourself. Search looks through everything in the contact files.",
    screenshot: addressbook,
    gallery: [
      {
        image: addressbookContact,
        caption:
          "Open a person and their details appear below their row, laid out by the contact shape with shacl-renderer.",
      },
      {
        image: addressbookEdit,
        caption:
          "The edit form is made from the contact shape in the folder: change the shape and the form changes with it.",
      },
      {
        image: addressbookBirthdays,
        caption:
          "A birthday calendar made from the birth dates in the contact files, with each person's age, by the calendar mode of shacl-renderer.",
      },
      {
        image: addressbookSearch,
        caption:
          "Search looks through everything in the contact files: part of a company name finds the people who work there, with textstore.",
      },
    ],
    packages: ["shacl-renderer", "typed-sparql", "text-store", "local-store"],
  },
];
