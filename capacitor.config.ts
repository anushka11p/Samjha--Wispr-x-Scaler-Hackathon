import type { CapacitorConfig } from "@capacitor/cli"

// The Android app: the same web build, packed inside an APK. It talks to a Samjha server
// (for the natural voice and the lender's signature) at the address set on the officer screen.
const config: CapacitorConfig = {
  appId: "in.samjha.app",
  appName: "Samjha",
  webDir: "dist",
  android: {
    // served as http://localhost, which still counts as a secure page (so the microphone works),
    // and may call a Samjha server on the local network over plain http
    allowMixedContent: true,
  },
  server: { androidScheme: "http", cleartext: true },
}

export default config
