// The folder and the open person (their graph) are kept in the query string, to come back to.
export const readParam = (name: string) =>
  new URLSearchParams(location.search).get(name) ?? undefined;
// Which view of the book is shown: the list of people, or their birthdays in a calendar.
export type BookView = "people" | "birthdays";
export function writeParams(params: { folder?: string; contact?: string; view?: BookView }) {
  const search = new URLSearchParams();
  if (params.folder) search.set("folder", params.folder);
  if (params.contact) search.set("contact", params.contact);
  if (params.view === "birthdays") search.set("view", params.view);
  history.replaceState(null, "", `${location.pathname}${search.size ? `?${search}` : ""}`);
}
