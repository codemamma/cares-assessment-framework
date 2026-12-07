/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string;
  readonly VITE_SUPABASE_ANON_KEY: string;
  readonly VITE_APP_URL?: string;
  /** Mapped from Vercel's VERCEL_ENV in vite.config.ts: 'production' | 'preview' | 'development' | '' */
  readonly VITE_VERCEL_ENV: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
