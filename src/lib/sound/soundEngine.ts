/** Quiet, optional interaction cues synthesized with Web Audio. */
export type SoundCue =
  "press" | "toggle" | "chime" | "success" | "whoosh" | "lock" | "tick" | "miss" | "deal";

export interface PlaySoundOptions {
  volume?: number;
  variant?: "high" | "low" | "default";
}

const STORAGE_KEY_ENABLED = "chrondle_sound_enabled";
type Note = [
  hz: number,
  endHz: number,
  seconds: number,
  delay?: number,
  level?: number,
  wave?: OscillatorType,
];

// Tight attacks for contact. Resolutions share the D–A–D–F♯ overtones.
const CUES: Record<SoundCue, Note[]> = {
  press: [[325, 82, 0.055, 0, 0.65, "triangle"]],
  tick: [[1120, 480, 0.027, 0, 0.45, "triangle"]],
  toggle: [[588, 742, 0.09, 0, 0.64]],
  lock: [
    [280, 90, 0.08, 0, 0.82, "triangle"],
    [460, 185, 0.05, 0.055, 0.55],
  ],
  chime: [
    [587.33, 587.33, 0.34, 0, 0.6],
    [880, 880, 0.26, 0.065, 0.38],
  ],
  miss: [
    [246.94, 220, 0.18, 0, 0.58, "triangle"],
    [146.83, 146.83, 0.25, 0.072, 0.45],
  ],
  success: [
    [293.66, 293.66, 0.43, 0, 0.52],
    [440, 440, 0.48, 0.06, 0.43],
    [587.33, 587.33, 0.56, 0.14, 0.45],
    [739.99, 739.99, 0.62, 0.23, 0.29],
  ],
  whoosh: [[285, 150, 0.09, 0, 0.23, "triangle"]],
  deal: [[180, 100, 0.07, 0.078, 0.65, "triangle"]],
};

function readPreference(fallback = false): boolean {
  try {
    return (
      typeof window !== "undefined" && window.localStorage.getItem(STORAGE_KEY_ENABLED) === "true"
    );
  } catch {
    return fallback;
  }
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private interaction = 0;
  private enabled = readPreference();
  private listeners = new Set<() => void>();

  public isEnabled(): boolean {
    return this.enabled;
  }

  private updateEnabled(enabled: boolean) {
    if (this.enabled === enabled) return;
    this.interaction++;
    this.enabled = enabled;
    if (this.ctx && this.masterGain && this.ctx.state !== "closed") {
      this.masterGain.gain.setValueAtTime(enabled ? 0.14 : 0, this.ctx.currentTime);
    }
    this.listeners.forEach((listener) => listener());
  }

  public setEnabled(enabled: boolean) {
    try {
      window.localStorage.setItem(STORAGE_KEY_ENABLED, String(enabled));
    } catch {
      // The current page still remembers the choice when storage is unavailable.
    }
    this.updateEnabled(enabled);
  }

  public toggle(): boolean {
    this.setEnabled(!this.enabled);
    if (this.enabled) this.play("toggle", { variant: "high" });
    return this.enabled;
  }

  private handleStorage = (event: StorageEvent) => {
    if (event.key !== STORAGE_KEY_ENABLED && event.key !== null) return;
    try {
      if (event.storageArea !== window.localStorage) return;
    } catch {
      return;
    }
    this.updateEnabled(readPreference(this.enabled));
  };

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    if (this.listeners.size === 1 && typeof window !== "undefined") {
      window.addEventListener("storage", this.handleStorage);
      this.updateEnabled(readPreference(this.enabled));
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && typeof window !== "undefined") {
        window.removeEventListener("storage", this.handleStorage);
      }
    };
  }

  public async play(cue: SoundCue, options?: PlaySoundOptions) {
    if (!this.enabled || typeof window === "undefined") return;

    try {
      if (!this.ctx || this.ctx.state === "closed") {
        const AudioContextClass = window.AudioContext;
        if (!AudioContextClass) return;
        this.ctx = new AudioContextClass();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(0.14, this.ctx.currentTime);
        this.masterGain.connect(this.ctx.destination);
      }

      const ctx = this.ctx;
      const interaction = ++this.interaction;
      if (ctx.state !== "running") {
        // Resume inside the gesture. A delayed permission grant must not replay old taps.
        const tapped = performance.now();
        await ctx.resume();
        if (
          interaction !== this.interaction ||
          performance.now() - tapped > 250 ||
          this.ctx?.state !== "running"
        )
          return;
      }
      if (!this.masterGain) return;

      const pitch = options?.variant === "high" ? 1.15 : options?.variant === "low" ? 0.85 : 1;
      const volume = Math.max(0, Math.min(1, options?.volume ?? 1));
      if (!Number.isFinite(volume) || volume === 0) return;
      const now = ctx.currentTime;
      for (const [from, to, duration, delay = 0, level = 1, wave = "sine"] of CUES[cue]) {
        const start = now + delay;
        const oscillator = ctx.createOscillator();
        const envelope = ctx.createGain();
        oscillator.type = wave;
        oscillator.frequency.setValueAtTime(from * pitch, start);
        oscillator.frequency.exponentialRampToValueAtTime(to * pitch, start + duration);
        envelope.gain.setValueAtTime(0, start);
        envelope.gain.linearRampToValueAtTime(volume * level, start + 0.003);
        envelope.gain.exponentialRampToValueAtTime(0.001, start + duration);
        oscillator.connect(envelope);
        envelope.connect(this.masterGain);
        oscillator.onended = () => {
          oscillator.disconnect();
          envelope.disconnect();
        };
        oscillator.start(start);
        oscillator.stop(start + duration + 0.01);
      }
      if (cue === "whoosh" || cue === "deal") {
        // A brief sweep of band-limited noise gives paper a different
        // texture from the wooden controls. No samples or network fetches.
        const duration = cue === "deal" ? 0.14 : 0.105;
        const buffer = ctx.createBuffer(1, Math.ceil(duration * ctx.sampleRate), ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const source = ctx.createBufferSource();
        source.buffer = buffer;
        const band = ctx.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.setValueAtTime(2400, now);
        band.frequency.exponentialRampToValueAtTime(560, now + duration);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, now);
        gain.gain.linearRampToValueAtTime(volume * 0.42, now + 0.024);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
        source.connect(band).connect(gain).connect(this.masterGain);
        source.onended = () => {
          source.disconnect();
          band.disconnect();
          gain.disconnect();
        };
        source.start(now);
      }
    } catch {
      // Optional audio must never interrupt the interaction it accompanies.
    }
  }
}

export const sound = new SoundManager();

export function playSound(cue: SoundCue, options?: PlaySoundOptions) {
  sound.play(cue, options);
}
