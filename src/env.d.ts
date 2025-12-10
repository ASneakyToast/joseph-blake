/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly HOUSEGALLERY_API_URL: string;
  readonly HOUSEGALLERY_API_KEY: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
