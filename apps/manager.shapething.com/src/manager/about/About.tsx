import { Localized, useLocalization } from "@fluent/react";
import { bestByLanguage, closeDialog, isLeaving, sh, type BCP47 } from "@shapething/shacl-renderer";
import { use, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { ABOUT_PARAM, aboutLink } from "../app/paths.ts";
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
import "../app/overlay.css";
import "./about.css";

// What the classes are that the manager knows by itself, such as a node shape or a bar chart (topics.ts): over
// the page that is open, at its right, when that page's URL asks for it (aboutLink). A type in a heading
// links to it. Beside the text is a list of all of them.
export function AboutFlyOut() {
  const [params] = useSearchParams();
  const id = params.get(ABOUT_PARAM);
  return id === null ? null : <FlyOut topic={topicById(id)} />;
}

// In it one text follows another in the place of the one before (replace), so Back closes it.
function FlyOut({ topic }: { topic: Topic | undefined }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  // The one that is open in view, however far down the list it is. Once the dialog shows: before that there is
  // nothing to scroll. On a small screen the list closes when something in it is chosen.
  const { key } = useLocation();
  useEffect(() => {
    dialog.current?.querySelector<HTMLElement>(".st-about__nav")?.hidePopover();
    showCurrent(dialog.current?.querySelector(".st-about__nav") ?? null);
  }, [key]);
  return (
    <dialog
      ref={dialog}
      className={["st-about", topic && `st-about--${topic.group}`].filter(Boolean).join(" ")}
      aria-labelledby="st-about-title"
      // A click beside it closes it, as Escape does.
      closedby="any"
      onCancel={(event) => {
        event.preventDefault();
        void closeDialog(dialog.current);
      }}
      onClose={(event) => {
        if (!isLeaving(event.currentTarget)) navigate({ search: "" }, { replace: true });
      }}
    >
      <header className="st-about__header">
        <h2 id="st-about-title">
          <Localized id="about-title" />
        </h2>
        <Localized id="close" attrs={{ "aria-label": true }}>
          <button
            type="button"
            className="st-icon-button"
            onClick={() => void closeDialog(dialog.current)}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path d="M18 6l-12 12" />
              <path d="M6 6l12 12" />
            </svg>
          </button>
        </Localized>
      </header>
      <div className="st-about__body">
        <button type="button" className="st-button st-about__open-nav" popoverTarget="st-about-nav">
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
          <Localized id="about-all-open" />
        </button>
        <TopicNav current={topic} />
        {/* Another text is read from its start. */}
        <article key={topic?.id} className="st-about__text">
          {topic ? <AboutTopic topic={topic} /> : <AboutOverview />}
        </article>
      </div>
    </dialog>
  );
}

const showCurrent = (within: Element | null) =>
  within?.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });

// Beside the text, or where there is no room for that a popover that a button opens (about.css).
function TopicNav({ current }: { current: Topic | undefined }) {
  return (
    <Localized id="about-all" attrs={{ "aria-label": true }}>
      <nav
        id="st-about-nav"
        className="st-about__nav"
        popover="auto"
        onToggle={(event) => {
          if (event.newState === "open") showCurrent(event.currentTarget);
        }}
      >
        <Link to={aboutLink()} replace aria-current={current ? undefined : "page"}>
          <Localized id="about-overview" />
        </Link>
        {topicGroups.map((group) => (
          <section key={group}>
            <h3>
              <Localized id={`about-group-${group}`} />
            </h3>
            <ul>
              {topics
                .filter((topic) => topic.group === group)
                .map((topic) => (
                  <li key={topic.id}>
                    <TopicLink topic={topic} isCurrent={topic === current} />
                  </li>
                ))}
            </ul>
          </section>
        ))}
      </nav>
    </Localized>
  );
}

function AboutOverview() {
  return (
    <>
      <Prose id="about-intro" />
      {topicGroups.map((group) => (
        <section key={group}>
          <h3>
            <Localized id={`about-group-${group}`} />
          </h3>
          <Prose id={`about-group-${group}-intro`} />
          <TopicCards of={topics.filter((topic) => topic.group === group)} />
        </section>
      ))}
      <h3>
        <Localized id="about-stack-all" />
      </h3>
      <Stack />
    </>
  );
}

function AboutTopic({ topic }: { topic: Topic }) {
  const { id, types, layer, history, example, specs, related } = topic;
  return (
    <>
      <header className="st-heading">
        <h2>
          <TopicMark topic={topic} />
          <Localized id={topicTitle(topic)} />
        </h2>
        {types.length === 1 && <HeadingIri iri={types[0]!.value} />}
      </header>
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
      <h3>
        <Localized id="about-related" />
      </h3>
      <ul className="st-about__links">
        {related.map((other) => (
          <li key={other}>
            <TopicLink topic={topicById(other)!} />
          </li>
        ))}
      </ul>
      {specs && (
        <>
          <h3>
            <Localized id="about-specs" />
          </h3>
          <ul className="st-about__links">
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
    </>
  );
}

function TopicMark({ topic: { types, mark = types[0]! } }: { topic: Topic }) {
  return <TypeMark type={mark} metadata />;
}

function TopicLink({ topic, isCurrent = false }: { topic: Topic; isCurrent?: boolean }) {
  return (
    <Link
      to={aboutLink(topic.id)}
      replace
      aria-current={isCurrent ? "page" : undefined}
      className={`st-about__link st-about__link--${topic.group}`}
    >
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
            to={aboutLink(topic.id)}
            replace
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
  const inputs = topic.types
    .slice(0, 1)
    .flatMap((type) => shapes.getQuads(null, sh("targetClass"), type))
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
