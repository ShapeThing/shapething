// shacl-engine publishes no types; only what the manager uses (see validation/validateData.ts).
declare module "shacl-engine" {
  import type { DataFactory, DatasetCore, Quad } from "@rdfjs/types";

  type ValidateReport = {
    conforms: boolean;
    // The report as RDF: a sh:ValidationReport with its sh:result's.
    dataset: DatasetCore<Quad>;
  };

  export class Engine {
    constructor(
      shapes: DatasetCore,
      options?: {
        factory?: DataFactory & { dataset(quads?: Quad[]): DatasetCore };
        details?: boolean;
      },
    );
    validate(data: { dataset: DatasetCore }): Promise<ValidateReport>;
  }
}
