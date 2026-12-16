import { createContext } from "react";

// The host's CORS proxy URL prefix (ShaclManagerProps.corsProxyUrl), handed to every renderer: it
// tries a fetch through it when a direct one fails.
export const CorsProxyContext = createContext<string | undefined>(undefined);
