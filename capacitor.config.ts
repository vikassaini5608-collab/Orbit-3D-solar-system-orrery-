import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.helios.orrery',
  appName: 'Helios Orrery',
  webDir: 'dist',
  backgroundColor: '#060910',
  android: {
    allowMixedContent: true,
  },
};

export default config;
