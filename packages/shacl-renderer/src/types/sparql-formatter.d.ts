declare module "sparql-formatter" {
  export const spfmt: {
    // Throws on a query it can't parse.
    format(query: string, formattingMode?: string, indentDepth?: number): string;
  };
}
