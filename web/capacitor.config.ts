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
  backgroundColor: '#F7F6F2',
  android: { allowMixedContent: false, adjustMarginsForEdgeToEdge: 'force', backgroundColor: '#F7F6F2' },
  plugins: {
    LocalNotifications: { iconColor: '#52734D' },
    SplashScreen: { launchAutoHide: true, launchShowDuration: 6000, backgroundColor: '#F7F6F2', showSpinner: false },
  },
}

export default config
