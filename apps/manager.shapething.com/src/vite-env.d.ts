/// <reference types="vite-plus/client" />

interface ImportMetaEnv {
  readonly VITE_CORS_PROXY_URL?: string;
}

// The files of public/example, listed at build time (see vite.config.ts).
declare module "virtual:example" {
  export const baseIri: string;
  export const files: string[];
}
