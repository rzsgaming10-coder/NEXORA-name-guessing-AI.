class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;

  private getContext(): AudioContext | null {
    if (!this.enabled || typeof window === "undefined") return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = "sine",
    volume = 0.06,
    delay = 0
  ) {
    const ctx = this.getContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  tap() {
    this.tone(520, 0.06, "triangle", 0.045);
  }

  newQuestion() {
    this.tone(440, 0.11, "sine", 0.05, 0);
    this.tone(660, 0.16, "sine", 0.045, 0.07);
  }

  guessPrompt() {
    this.tone(523.25, 0.14, "triangle", 0.06, 0);
    this.tone(659.25, 0.14, "triangle", 0.06, 0.09);
    this.tone(783.99, 0.22, "triangle", 0.065, 0.18);
  }

  wrongGuess() {
    this.tone(330, 0.14, "sine", 0.055, 0);
    this.tone(246.94, 0.24, "sine", 0.055, 0.11);
  }

  victory() {
    this.tone(523.25, 0.18, "triangle", 0.06, 0);
    this.tone(659.25, 0.18, "triangle", 0.06, 0.1);
    this.tone(783.99, 0.22, "triangle", 0.065, 0.2);
    this.tone(1046.5, 0.42, "sine", 0.07, 0.31);
  }

  tick() {
    this.tone(880, 0.035, "sine", 0.022);
  }

  timeUp() {
    this.tone(392, 0.2, "sawtooth", 0.035, 0);
    this.tone(293.66, 0.35, "sawtooth", 0.035, 0.18);
  }
}

export const soundEngine = new SoundEngine();
