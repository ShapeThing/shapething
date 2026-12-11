// What the form of a profile showcase is read from, counted from the profile itself when the page
// opens: the same files the renderer loads, so the numbers are those of the profile as it is today.
import type { Quad } from "@rdfjs/types";
import { Parser } from "n3";
import { useEffect, useState } from "react";

const sh = "http://www.w3.org/ns/shacl#";
const rdfType = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
// A rule is a constraint the data is checked against: each value of one of these on a shape.
const constraints = [
  "minCount",
  "maxCount",
  "datatype",
  "class",
  "nodeKind",
  "uniqueLang",
  "disjoint",
  "sparql",
  "pattern",
  "in",
];

type Facts = { lines: number; properties: number; groups: number; rules: number };

async function countFacts(urls: string[]): Promise<Facts> {
  const texts = await Promise.all(
    urls.map(async (url) => {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${url}: ${response.status}`);
      return response.text();
    }),
  );
  const quads: Quad[] = texts.flatMap((turtle) => new Parser().parse(turtle));
  const valuesOf = (predicate: string) =>
    quads.filter((quad) => quad.predicate.value === predicate);
  // A property is a path a shape describes: a profile may give one path several property shapes,
  // one per constraint, which are still one property.
  const propertyShapes = new Set(valuesOf(`${sh}property`).map((quad) => quad.object.value));
  return {
    lines: texts.reduce((sum, turtle) => sum + turtle.split("\n").length, 0),
    properties: new Set(
      valuesOf(`${sh}path`)
        .filter((quad) => propertyShapes.has(quad.subject.value))
        .map((quad) => quad.object.value),
    ).size,
    groups: new Set(
      valuesOf(rdfType)
        .filter((quad) => quad.object.value === `${sh}PropertyGroup`)
        .map((quad) => quad.subject.value),
    ).size,
    rules: quads.filter((quad) => constraints.some((name) => quad.predicate.value === sh + name))
      .length,
  };
}

export type ProfileFile = { url: string; page: string; name: string };

type Props = {
  // The Turtle files of the profile, each with the page that shows it, and who publishes them.
  files: ProfileFile[];
  publisher: string;
};

export default function ProfileFacts({ files, publisher }: Props) {
  const [facts, setFacts] = useState<Facts>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    countFacts(files.map(({ url }) => url)).then(setFacts, () => setFailed(true));
  }, [files]);

  const number = (value?: number) => (value === undefined ? "…" : value.toLocaleString("en"));

  return (
    <div className="profile-facts">
      <p className="profile-facts__source">
        Read just now from{" "}
        {files.map(({ page, name }, index) => (
          <span key={page}>
            {index > 0 && (index === files.length - 1 ? " and " : ", ")}
            <a href={page}>{name}</a>
          </span>
        ))}
        , published by {publisher}
      </p>
      {failed ? (
        <p>The profile could not be loaded, so it could not be counted.</p>
      ) : (
        <dl>
          <div>
            <dt>lines of SHACL</dt>
            <dd>{number(facts?.lines)}</dd>
          </div>
          <div>
            <dt>properties</dt>
            <dd>{number(facts?.properties)}</dd>
          </div>
          {/* A profile without groups of its own doesn't say so. */}
          {facts?.groups !== 0 && (
            <div>
              <dt>groups</dt>
              <dd>{number(facts?.groups)}</dd>
            </div>
          )}
          <div>
            <dt>rules checked</dt>
            <dd>{number(facts?.rules)}</dd>
          </div>
          <div className="profile-facts__zero">
            <dt>lines of form code</dt>
            <dd>0</dd>
          </div>
        </dl>
      )}
    </div>
  );
}
