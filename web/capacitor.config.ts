import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.carerelay.app',
  appName: 'CARE RELAY',
  webDir: 'dist',
  server: {
    url: process.env.CAP_SERVER_URL ?? 'https://carerelay-344920654513.asia-south1.run.app/app/',
    androidScheme: 'https',
    cleartext: false,
  },
  android: { allowMixedContent: false, adjustMarginsForEdgeToEdge: 'force' },
  plugins: {
    LocalNotifications: { iconColor: '#B43C6A' },
  },
}

export default config
