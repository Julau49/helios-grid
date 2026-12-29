/**
 * Moteur audio 100 % procédural Web Audio API (aucun fichier externe).
 * Déverrouillé proprement au premier pointerdown iOS Safari.
 */
class ProceduralSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientOsc: OscillatorNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private muted = false;
  private unlocked = false;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.28;
      this.masterGain.connect(this.ctx.destination);

      // Nappe spatiale douce sine + triangle (propre sur haut-parleur iPhone sans grésillement)
      this.ambientOsc = this.ctx.createOscillator();
      this.ambientOsc.type = 'sine';
      this.ambientOsc.frequency.value = 52;
      const harmonicOsc = this.ctx.createOscillator();
      harmonicOsc.type = 'triangle';
      harmonicOsc.frequency.value = 78;
      this.ambientFilter = this.ctx.createBiquadFilter();
      this.ambientFilter.type = 'lowpass';
      this.ambientFilter.frequency.value = 180;
      const ambGain = this.ctx.createGain();
      ambGain.gain.value = 0.06;
      this.ambientOsc.connect(this.ambientFilter);
      harmonicOsc.connect(this.ambientFilter);
      this.ambientFilter.connect(ambGain);
      ambGain.connect(this.masterGain);
      this.ambientOsc.start();
      harmonicOsc.start();
      this.unlocked = true;
    } catch {
      // Silencieux si bloqué
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.28, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateCameraDistance(dist: number): void {
    if (!this.ambientFilter || !this.ctx) return;
    const t = Math.max(0, Math.min(1, (dist - 8) / 16));
    this.ambientFilter.frequency.setTargetAtTime(190 - t * 90, this.ctx.currentTime, 0.15);
  }

  public playClick(): void {
    this.playTone(540, 260, 0.045, 'triangle', 0.18);
  }

  public playBuildLaser(): void {
    this.playTone(220, 880, 0.22, 'sawtooth', 0.12);
    setTimeout(() => this.playTone(523.25, 659.25, 0.18, 'sine', 0.14), 140);
  }

  public playSuccess(): void {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((f, idx) => {
      setTimeout(() => this.playTone(f, f * 1.01, 0.28, 'triangle', 0.12), idx * 75);
    });
  }

  public playError(): void {
    this.playTone(190, 125, 0.14, 'square', 0.12);
  }

  public playAlert(): void {
    this.playTone(680, 420, 0.12, 'sawtooth', 0.12);
    setTimeout(() => this.playTone(680, 420, 0.12, 'sawtooth', 0.1), 160);
  }

  public playRadioSquelch(): void {
    this.playTone(1450, 920, 0.04, 'triangle', 0.045);
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number
  ): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(volume, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }
}

export const soundEngine = new ProceduralSoundEngine();
