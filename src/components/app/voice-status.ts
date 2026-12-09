import type { CloudState } from "@/voice/cloud"

/** What the officer's voice panel says, and whether Sakhi is using Sarvam's natural voice (the phone's voice takes over otherwise). */
export function voiceStatus(c: CloudState, natural: boolean, native: boolean): { ready: boolean; text: string } {
  const ready = natural && c.server && c.voice && !c.failed && !c.creditsOut
  const text = !natural
    ? "Using the phone's own voice."
    : !c.checked
      ? "Checking for the natural voice…"
      : !c.server
        ? native
          ? "Can't reach the Samjha server. Check the address below and that this phone is on the same Wi-Fi."
          : "No Samjha server here (static demo), so the phone's voice is used."
        : !c.voice
          ? "Natural voice: key not set. Add SARVAM_API_KEY to .env and restart."
          : c.creditsOut
            ? "Sarvam says this key has no credits left, so the phone's voice is used. Top up the Sarvam account, then check again."
            : c.failed
              ? "The natural voice didn't answer, so the phone's voice is used for now."
              : "Natural voice on: Sarvam AI, made for Indian languages."
  return { ready, text }
}
