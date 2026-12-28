# ShapeThing Manager

An app to edit ontologies, SHACL shapes and data in the browser. Try it with the example at [manager.shapething.com](https://manager.shapething.com/?dataset=example).

![The Manager with a recipe collection open](public/social-preview.png)

A dataset is one of these:

- **A folder** of Turtle files on your computer. In a git repository you can commit and push from the app. This needs a Chromium-based browser, such as Chrome or Edge.
- **A SPARQL endpoint**, with its named graphs. This works in any browser.
- **The example**, a recipe collection with its ontology and shapes. Changes are gone when you reload.

In a dataset you can:

- edit classes, properties, shapes and data in forms, which are made from SHACL shapes
- filter and search the data, in facets made from the same shapes
- write SPARQL queries, with completions from the dataset
- save queries, and make charts, tables, calendars, timelines, maps, galleries and networks of them
- see how the graphs depend on each other

The interface is in English and Dutch.

## Where your data goes

The files of a folder stay on your computer, unless you publish them. A browser can't reach a git host directly, so a push goes through the [CORS proxy](../cors.shapething.com), with your changes and access token. The token is forgotten when you close the tab.

The connection to a SPARQL endpoint, its headers included, is kept in your browser.

Something a graph refers to on the web can be fetched, through the same proxy when its host allows no direct request.

## Development

From the root of the repository, with [pnpm](https://pnpm.io):

```sh
pnpm install
pnpm exec turbo run build --filter='@shapething/manager^...'   # the packages it uses
pnpm --filter @shapething/manager dev                          # http://localhost:8006
pnpm --filter @shapething/manager test
```

- [How it is organised](docs/how-it-is-organised.md)
- [Contributing](docs/contributing.md)

## License

[GPL-3.0-only](LICENSE)
