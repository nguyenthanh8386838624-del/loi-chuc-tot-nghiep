// Gentle ceremonial ambient music synthesized with Web Audio API (started strictly after user interaction)

class AmbientMusicPlayer {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private timerId: number | null = null;
  private isPlaying = false;
  private stepIndex = 0;

  // Warm F major / D minor nostalgic graduation chord progression (frequencies in Hz)
  private readonly progression: number[][] = [
    [174.61, 261.63, 349.23, 440.0], // Fmaj7
    [146.83, 220.0, 329.63, 440.0],  // Dm9
    [116.54, 233.08, 293.66, 392.0], // Bbmaj7
    [130.81, 261.63, 329.63, 392.0], // C
  ];

  private readonly melodyNotes: number[] = [
    523.25, 659.25, 587.33, 440.0,
    523.25, 587.33, 698.46, 659.25,
    587.33, 523.25, 440.0, 392.0,
    440.0, 523.25, 440.0, 349.23,
  ];

  public toggle(): boolean {
    if (this.isPlaying) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  public start(): void {
    if (this.isPlaying) return;
    if (typeof window === 'undefined') return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    if (!this.ctx) {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 0.0001;
      this.masterGain.connect(this.ctx.destination);
    }

    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }

    if (this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(0.14, this.ctx.currentTime + 1.2);
    }

    this.isPlaying = true;
    this.playBeat();
    this.timerId = window.setInterval(() => this.playBeat(), 900);
  }

  public stop(): void {
    this.isPlaying = false;
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    if (this.ctx && this.masterGain) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.masterGain.gain.linearRampToValueAtTime(0.0001, this.ctx.currentTime + 0.4);
    }
  }

  public getPlaying(): boolean {
    return this.isPlaying;
  }

  private playBeat(): void {
    if (!this.isPlaying || !this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;

    // Play warm pad chord on every 4th beat
    if (this.stepIndex % 4 === 0) {
      const chordIdx = Math.floor(this.stepIndex / 4) % this.progression.length;
      const chord = this.progression[chordIdx];
      for (const freq of chord) {
        this.triggerNote(freq, now, 3.4, 'sine', 0.06);
      }
    }

    // Play soft piano-like bell melody note
    const melFreq = this.melodyNotes[this.stepIndex % this.melodyNotes.length];
    this.triggerNote(melFreq, now, 1.4, 'triangle', 0.09);

    this.stepIndex += 1;
  }

  private triggerNote(
    freq: number,
    startTime: number,
    duration: number,
    type: OscillatorType,
    peakGain: number
  ): void {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1600, startTime);

    env.gain.setValueAtTime(0.0001, startTime);
    env.gain.linearRampToValueAtTime(peakGain, startTime + 0.06);
    env.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(startTime);
    osc.stop(startTime + duration + 0.05);
  }
}

export const musicPlayer = new AmbientMusicPlayer();
