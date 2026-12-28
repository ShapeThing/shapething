import { Localized } from "@fluent/react";
import type { CSSProperties } from "react";
import { HelpButton } from "./HelpButton.tsx";
import "./startHero.css";

// The same events in every view. Their days are in March 2027, which starts on a Monday; x and y are
// their place in the graph, in percentages.
const events = [
  { id: "pasta", from: 2, to: 4, guests: 44, x: 4, y: 8 },
  { id: "truffle", from: 12, to: 14, guests: 64, x: 60, y: 2 },
  { id: "cheese", from: 16, to: 18, guests: 92, x: 34, y: 42 },
  { id: "wine", from: 19, to: 21, guests: 52, x: 0, y: 80 },
  { id: "dinner", from: 25, to: 27, guests: 76, x: 64, y: 74 },
];

const views = ["graph", "table", "calendar", "chart"];

const days = Array.from({ length: 31 }, (_, index) => index + 1);

const placeOf = ({ from, to, guests, x, y }: (typeof events)[number], index: number) =>
  ({
    "--index": index,
    "--weekday": (from - 1) % 7,
    "--week": Math.floor((from - 1) / 7),
    "--days": to - from + 1,
    "--guests": guests,
    "--x": x,
    "--y": y,
  }) as CSSProperties;

// The top of the start screen: what it is all about, beside a picture that shows it. The events are
// one list that startHero.css places anew for the view that is picked: the app changes, the data stays.
export function StartHero() {
  return (
    <header className="start-hero">
      <div className="start-hero__text">
        <p className="start-hero__brand">
          <img src="/logo-on-dark.svg" alt="ShapeThing" /> Manager
        </p>
        <h1>
          <Localized id="why-title" />
        </h1>
        <p className="start-hero__intro">
          <Localized id="why-intro" />
        </p>
        <HelpButton className="app-link start-hero__help">
          <Localized id="start-help" />
        </HelpButton>
      </div>

      <fieldset className="start-demo">
        <legend>
          <Localized id="demo-legend" />
        </legend>
        <div className="start-demo__views">
          {views.map((view) => (
            <label key={view}>
              <input type="radio" name="demo-view" value={view} defaultChecked={view === "graph"} />
              <Localized id={`demo-${view}`} />
            </label>
          ))}
        </div>
        <div className="start-demo__stage">
          <svg
            className="start-demo__links"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path d="M20 15L77 9L51 49L20 15M51 49L16 87L81 81L51 49M77 9L81 81" />
          </svg>
          <div className="start-demo__days" aria-hidden="true">
            {days.map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <ul>
            {events.map((event, index) => (
              <li key={event.id} style={placeOf(event, index)}>
                <span className="start-demo__name">
                  <Localized id={`demo-event-${event.id}`} />
                </span>
                <span className="start-demo__date">
                  <Localized id="demo-date" vars={{ from: event.from, to: event.to }} />
                </span>
                <span className="start-demo__guests">
                  <Localized id="demo-guests" vars={{ guests: event.guests }} />
                </span>
              </li>
            ))}
          </ul>
        </div>
      </fieldset>
    </header>
  );
}
