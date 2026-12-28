import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.streamgrid.player',
  appName: 'StreamGrid',
  webDir: 'dist',
  server: {
    // Run local assets on http://localhost inside Android WebView so HTTP media streams & logos never trigger Mixed Content
    androidScheme: 'http',
    cleartext: true,
    allowNavigation: ['*'],
  },
  plugins: {
    // Native Android HttpURLConnection bypasses browser CORS and raw-IP restrictions
    CapacitorHttp: {
      enabled: true,
    },
  },
  android: {
    allowMixedContent: true,
    backgroundColor: '#05070c',
  },
};

export default config;
