import { Localized } from "@fluent/react";
import { HelpButton } from "./HelpButton.tsx";
import { useAppLanguage } from "./language.tsx";
import "./startHero.css";

// The top of the start screen: what it is all about, beside a picture of the example dataset opened
// in the manager. There is a picture for each language of the interface, in public/start.
export function StartHero() {
  const { language } = useAppLanguage();
  return (
    <header className="start-hero">
      <div className="start-hero__text">
        <p className="start-hero__brand">
          <img src="/logo.svg" alt="ShapeThing" /> Manager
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
      <Localized id="start-picture" attrs={{ alt: true }}>
        <img
          className="start-hero__picture"
          src={`/start/${language}.webp`}
          width="1160"
          height="706"
          alt=""
        />
      </Localized>
    </header>
  );
}
