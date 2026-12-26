import { Localized, useLocalization } from "@fluent/react";
import { bestByLanguage, sh, type BCP47 } from "@shapething/shacl-renderer";
import { use } from "react";
import { Link, Navigate, useParams, type RouteObject } from "react-router";
import { ABOUT_PATH, aboutPath } from "../app/paths.ts";
import { HeadingIri, TypeMark } from "../app/SubjectHeading.tsx";
import { TurtleCode } from "../app/TurtleCode.tsx";
import type { Resource } from "../data-model/rdf.ts";
import { st } from "../hierarchy/roles.ts";
import { InterfaceLanguageContext } from "../l10n/L10nProvider.tsx";
import { inputsOf } from "../visualisations/inputs.ts";
import { visualisationShapes } from "../visualisations/shapes.ts";
import { Prose } from "./Prose.tsx";
import {
  layers,
  topicById,
  topicGroups,
  topics,
  topicTitle,
  type Layer,
  type Topic,
} from "./topics.ts";
import "./about.css";

// What the classes are that the manager knows by itself, such as a node shape or a bar chart: a page for
// each (topics.ts), which the type in a heading links to, and one that lists them.
export const aboutRoute: RouteObject = {
  path: "about",
  children: [
    { index: true, element: <AboutOverview /> },
    { path: ":topic", element: <AboutTopic /> },
  ],
};

// The pages share their scrollbar with every other page, and one that is kept is shown again (Activity
// attaches the ref anew): each is read from its start.
const fromTheTop = (page: HTMLElement | null) => page?.scrollIntoView();

function AboutOverview() {
  return (
    <div className="st-meta st-about" ref={fromTheTop}>
      <header className="st-heading">
        <h2>
          <Localized id="about-title" />
        </h2>
      </header>
      <div className="st-about__text">
        <Prose id="about-intro" />
      </div>
      {topicGroups.map((group) => (
        <section key={group}>
          <h3>
            <Localized id={`about-group-${group}`} />
          </h3>
          <TopicCards of={topics.filter((topic) => topic.group === group)} />
        </section>
      ))}
      <div className="st-about__text">
        <h3>
          <Localized id="about-stack-all" />
        </h3>
        <Stack />
      </div>
    </div>
  );
}

function AboutTopic() {
  const topic = topicById(useParams().topic);
  if (!topic) return <Navigate to={ABOUT_PATH} replace />;
  const { id, types, layer, history, example, specs, related } = topic;
  return (
    <div className="st-meta st-about" ref={fromTheTop}>
      <header className="st-heading">
        <h2>
          <TopicMark topic={topic} />
          <Localized id={topicTitle(topic)} />
        </h2>
        {types.length === 1 && <HeadingIri iri={types[0]!.value} />}
      </header>
      <div className="st-meta__body">
        <div className="st-about__text">
          <Prose id={`about-${id}-intro`} />
          <h3>
            <Localized id="about-uses" />
          </h3>
          <Prose id={`about-${id}-uses`} list />
          <Columns topic={topic} />
          {example && (
            <>
              <h3>
                <Localized id="about-example" />
              </h3>
              <pre className="st-turtle__code">
                <TurtleCode text={example} />
              </pre>
            </>
          )}
          {history && (
            <>
              <h3>
                <Localized id="about-history" />
              </h3>
              <Prose id={`about-history-${history}`} />
            </>
          )}
          {layer && (
            <>
              <h3>
                <Localized id="about-stack" />
              </h3>
              <Stack current={layer} />
            </>
          )}
        </div>
        <aside className="st-meta__aside st-about__aside">
          <h3>
            <Localized id="about-related" />
          </h3>
          <ul>
            {related.map((other) => (
              <li key={other}>
                <TopicLink topic={topicById(other)!} />
              </li>
            ))}
            <li>
              <Link to={ABOUT_PATH}>
                <Localized id="about-all" />
              </Link>
            </li>
          </ul>
          {specs && (
            <>
              <h3>
                <Localized id="about-specs" />
              </h3>
              <ul>
                {specs.map(([name, href]) => (
                  <li key={href}>
                    <a href={href} target="_blank" rel="noreferrer">
                      {name}
                    </a>
                  </li>
                ))}
              </ul>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}

function TopicMark({ topic: { types } }: { topic: Topic }) {
  return <TypeMark type={types[0]!} metadata />;
}

function TopicLink({ topic }: { topic: Topic }) {
  return (
    <Link to={aboutPath(topic.id)} className={`st-about__link st-about__link--${topic.group}`}>
      <TopicMark topic={topic} />
      <Localized id={topicTitle(topic)}>
        <span />
      </Localized>
    </Link>
  );
}

// Each with what it is in a few words, to find the one you need without opening them all.
function TopicCards({ of }: { of: Topic[] }) {
  return (
    <ul className="st-about__topics">
      {of.map((topic) => (
        <li key={topic.id}>
          <Link
            to={aboutPath(topic.id)}
            className={`st-about__card st-about__card--${topic.group}`}
          >
            <strong>
              <TopicMark topic={topic} />
              <Localized id={topicTitle(topic)}>
                <span />
              </Localized>
            </strong>
            <Localized id={`about-${topic.id}-short`}>
              <span className="st-about__short" />
            </Localized>
          </Link>
        </li>
      ))}
    </ul>
  );
}

// The standards on top of each other, with the one a class is from marked.
function Stack({ current }: { current?: Layer }) {
  return (
    <>
      <Prose id="about-stack-intro" />
      <ol className="st-about__stack">
        {layers.map((layer) => (
          <li key={layer} data-layer={layer} aria-current={layer === current ? "true" : undefined}>
            <strong>{layer === "rdfs" ? "RDF Schema" : layer.toUpperCase()}</strong>
            <Localized id={`about-layer-${layer}`}>
              <span />
            </Localized>
          </li>
        ))}
      </ol>
    </>
  );
}

// What a visualisation needs a column for, by the shape of its form (visualisations.ttl), so this says
// what the form asks. Nothing for what has no such shape.
function Columns({ topic }: { topic: Topic }) {
  const { l10n } = useLocalization();
  const language = use(InterfaceLanguageContext);
  const shapes = visualisationShapes();
  const inputs = shapes
    .getQuads(null, sh("targetClass"), topic.types[0])
    .flatMap(({ subject }) => shapes.getQuads(subject, sh("property")))
    .filter(({ object }) => shapes.countQuads(object as Resource, sh("path"), st("series")) > 0)
    .flatMap(({ object }) => shapes.getQuads(object as Resource, sh("node")))
    .flatMap(({ object }) => inputsOf(shapes, object as Resource));
  if (inputs.length === 0) return null;
  const text = (shape: Resource, path: string) =>
    bestByLanguage(
      shapes.getQuads(shape, sh(path)).map(({ object }) => object),
      [language, "en" as BCP47],
    )?.value;
  const kindOf = ({ value }: { value: string }) =>
    l10n.getString(`about-kind-${value.slice(st("").value.length).toLowerCase()}`);
  return (
    <>
      <h3>
        <Localized id="about-columns" />
      </h3>
      <div className="st-about__columns">
        <table>
          <thead>
            <tr>
              <th scope="col">
                <Localized id="about-column" />
              </th>
              <th scope="col">
                <Localized id="about-column-for" />
              </th>
              <th scope="col">
                <Localized id="about-column-values" />
              </th>
            </tr>
          </thead>
          <tbody>
            {inputs.map(({ shape, path, required, kinds }) => (
              <tr key={path.value}>
                <th scope="row">
                  {text(shape, "name")}
                  {!required && (
                    <Localized id="about-column-optional">
                      <span />
                    </Localized>
                  )}
                </th>
                <td>{text(shape, "description")}</td>
                <td>{kinds.map(kindOf).join(", ")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
