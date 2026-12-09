export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000/api'
).replace(/\/$/, '');

export const ENV_CONFIG = {
  apiBaseUrl: API_BASE_URL,
  appName: import.meta.env.VITE_APP_NAME || 'Zestoo',
  defaultVoiceLang: (import.meta.env.VITE_DEFAULT_VOICE_LANG || 'en-IN') as 'en-IN' | 'hi-IN',
  autoOrderDelaySeconds: Math.max(
    2,
    Number(import.meta.env.VITE_AUTO_ORDER_DELAY_SECONDS || 4)
  ),
};
