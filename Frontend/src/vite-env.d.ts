/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string;
  readonly VITE_APP_NAME: string;
  readonly VITE_DEFAULT_VOICE_LANG: string;
  readonly VITE_AUTO_ORDER_DELAY_SECONDS: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
