import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.wpurge.cleaner',
  appName: 'Wpurge - Phone Cleaner',
  webDir: 'dist',
  plugins: {
    AdMob: {
      appId: 'ca-app-pub-5810818088164411~1736087528',
    },
  },
};

export default config;
