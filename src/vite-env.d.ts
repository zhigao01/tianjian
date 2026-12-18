/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_OWM_KEY?: string
  readonly VITE_WEATHERAPI_KEY?: string
  readonly VITE_QWEATHER_KEY?: string
  readonly VITE_QWEATHER_HOST?: string
  readonly VITE_AMAP_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
