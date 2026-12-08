let context: AudioContext | null = null

/** Plays a short, quiet tone for a new message. Browsers may block audio until the user has interacted with the page. */
export function playChime(): void {
  try {
    if (typeof AudioContext === 'undefined') {
      return
    }
    if (!context) {
      context = new AudioContext()
    }
    if (context.state === 'suspended') {
      void context.resume()
    }

    const now = context.currentTime
    const oscillator = context.createOscillator()
    const gain = context.createGain()

    oscillator.type = 'sine'
    oscillator.frequency.setValueAtTime(880, now)
    gain.gain.setValueAtTime(0.15, now)
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3)

    oscillator.connect(gain)
    gain.connect(context.destination)
    oscillator.start(now)
    oscillator.stop(now + 0.3)
  } catch {
    /* audio is optional */
  }
}

export function resetChimeForTests(): void {
  context = null
}
