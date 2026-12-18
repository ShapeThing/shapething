import { createContext } from "react";

// Where the host wants the search button (ShaclManager's searchContainer), e.g. in its own top bar;
// null keeps it in the sidebar's bar.
export const SearchContainerContext = createContext<Element | null>(null);
