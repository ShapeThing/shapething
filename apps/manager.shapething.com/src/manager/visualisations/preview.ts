import { createContext } from "react";
import type { Series } from "./series.ts";

// Around a visualisation that is drawn in its own form: the series as they are in there, not saved yet.
export const PreviewContext = createContext<Series[] | undefined>(undefined);
