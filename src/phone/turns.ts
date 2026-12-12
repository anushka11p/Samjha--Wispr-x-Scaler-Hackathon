/*
  Her turn on a simulated call (the call simulators, /#/call and /#/callback). On a real phone she
  can talk over Samjha; here a tap on the mic, the keypad or the text box while Samjha is still
  talking stops the voice and skips the lines left, straight to her turn. Without this, a tap
  during a line did nothing, and it looked as if voice input were broken.
*/
export class Turns<E> {
  private waiting: ((e: E) => void) | null = null
  private skipping = false

  constructor(
    private stopVoice: () => void,
    private wait: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  /** whether the call is waiting for her */
  get open() {
    return this.waiting !== null
  }

  /** Say one line, unless she has cut in: then it's skipped (the screen still shows it). */
  async say(speak: () => Promise<unknown>) {
    if (!this.skipping) await speak()
  }

  /** The call waits for her. */
  listen(): Promise<E> {
    this.skipping = false
    return new Promise<E>((res) => (this.waiting = res))
  }

  /** Her answer; false if the call isn't waiting for her. */
  answer(e: E): boolean {
    const w = this.waiting
    if (!w) return false
    this.waiting = null
    w(e)
    return true
  }

  /**
    She taps while Samjha talks: stop the voice and skip to her turn. True once it's her turn. It
    waits up to 12 s, because a line still loading from Sarvam can take up to 10 s to give up.
  */
  async cutIn(maxMs = 12000): Promise<boolean> {
    if (this.waiting) return true
    this.skipping = true
    this.stopVoice()
    for (let t = 0; t < maxMs && !this.waiting; t += 50) await this.wait(50)
    if (!this.waiting) this.skipping = false // nothing was waiting for her: skip nothing later
    return this.waiting !== null
  }

  /** A new call, or the call ended. */
  reset() {
    this.waiting = null
    this.skipping = false
  }
}
