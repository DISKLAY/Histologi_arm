import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'ru.histologiarm.pdf',
  appName: 'PDF-инструменты',
  webDir: 'dist',
  server: {
    // https-схема: WASM и языковые данные грузятся через fetch, а file:// для этого не подходит.
    androidScheme: 'https',
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
