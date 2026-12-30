/**
 * Moteur audio cinématographique 100 % procédural Web Audio API :
 * - Réverbération spatiale stéréo générée en mémoire (ConvolverNode, IR 2.4 s filtrée)
 * - Musique générative évolutive (Dm9 / Bbmaj7 / Fsus2 / Asus4) adaptative à l'Ère et aux crises
 * - SFX organiques "matière & mécanique" (clic switch, ancrage + laser, cargo bruit rose, squelch radio)
 * - Contrôles séparés persistants : Volume Musique / Volume SFX / Mute 1 tap
 */

const CHORDS: number[][] = [
  [146.83, 174.61, 220.0, 261.63], // Dm9 (sans fondamentale haute redondante)
  [116.54, 174.61, 220.0, 293.66], // Bbmaj7
  [174.61, 196.0, 261.63, 349.23], // Fsus2
  [110.0, 146.83, 164.81, 220.0],  // Asus4
];

const ARP_POOL = [293.66, 329.63, 369.99, 440.0, 523.25, 587.33, 659.25, 783.99];

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

class ProceduralSoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private reverbNode: ConvolverNode | null = null;
  private padFilter: BiquadFilterNode | null = null;
  private padBus: GainNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private subGain: GainNode | null = null;
  private padOscs: OscillatorNode[] = [];
  private pinkBuffer: AudioBuffer | null = null;
  private whiteBuffer: AudioBuffer | null = null;

  private musicTimer: number | null = null;
  private arpTimer: number | null = null;
  private chordIdx = 0;

  private muted = false;
  private musicVolume = 0.48;
  private sfxVolume = 0.78;
  private unlocked = false;
  private currentEra = 1;
  private inCrisis = false;
  private inEclipse = false;
  private cameraDist = 14;

  public unlock(): void {
    if (this.unlocked) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      this.ctx = ctx;

      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.75;
      this.masterGain.connect(ctx.destination);

      this.musicGain = ctx.createGain();
      this.musicGain.gain.value = this.musicVolume * 0.42;
      this.musicGain.connect(this.masterGain);

      this.sfxGain = ctx.createGain();
      this.sfxGain.gain.value = this.sfxVolume * 0.55;
      this.sfxGain.connect(this.masterGain);

      // Réverbération spatiale stéréo 2.4 s générée en mémoire
      this.reverbNode = ctx.createConvolver();
      this.reverbNode.buffer = this.buildImpulseResponse(ctx, 2.4, 2.9);
      const revReturn = ctx.createGain();
      revReturn.gain.value = 0.52;
      this.reverbNode.connect(revReturn);
      revReturn.connect(this.masterGain);

      // Buffers de bruit réutilisables (blanc + rose)
      this.whiteBuffer = this.buildWhiteNoiseBuffer(ctx, 0.5);
      this.pinkBuffer = this.buildPinkNoiseBuffer(ctx, 2.0);

      // Nappe générative chaude (oscillateurs légèrement désaccordés + filtre passe-bas LFO lent)
      this.padFilter = ctx.createBiquadFilter();
      this.padFilter.type = 'lowpass';
      this.padFilter.frequency.value = 340;
      this.padFilter.Q.value = 1.4;

      this.padBus = ctx.createGain();
      this.padBus.gain.value = 0.22;

      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      lfo.type = 'sine';
      lfo.frequency.value = 0.07;
      lfoGain.gain.value = 95;
      lfo.connect(lfoGain);
      lfoGain.connect(this.padFilter.frequency);
      lfo.start();

      this.padFilter.connect(this.padBus);
      this.padBus.connect(this.musicGain);
      this.padBus.connect(this.reverbNode);

      const chord = CHORDS[0];
      for (let i = 0; i < chord.length; i++) {
        const o1 = ctx.createOscillator();
        const og = ctx.createGain();
        // Rhodes feutré chaleureux (sine + triangle doux, sans sawtooth agressif)
        o1.type = i % 2 === 0 ? 'triangle' : 'sine';
        o1.frequency.value = chord[i];
        o1.detune.value = (i - 1.5) * 4.5;
        og.gain.value = i % 2 === 0 ? 0.16 : 0.14;
        o1.connect(og);
        og.connect(this.padFilter);
        o1.start();
        this.padOscs.push(o1);
      }

      // Basse harmonique profonde activée dès l'Ère 3
      this.subOsc = ctx.createOscillator();
      this.subOsc.type = 'sine';
      this.subOsc.frequency.value = chord[0] * 0.5;
      this.subGain = ctx.createGain();
      this.subGain.gain.value = this.currentEra >= 3 ? 0.16 : 0.02;
      this.subOsc.connect(this.subGain);
      this.subGain.connect(this.musicGain);
      this.subOsc.start();

      // Progression d'accords lente toutes les 9.5 s
      this.musicTimer = window.setInterval(() => this.advanceChord(), 9500);
      // Arpèges cristallins très espacés
      this.arpTimer = window.setInterval(() => this.playAmbientNote(), 4200);

      this.unlocked = true;
    } catch {
      // Silencieux si bloqué par l'environnement
    }
  }

  private buildImpulseResponse(ctx: AudioContext, durationSec: number, decay: number): AudioBuffer {
    const rate = ctx.sampleRate;
    const len = Math.floor(rate * durationSec);
    const buf = ctx.createBuffer(2, len, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buf.getChannelData(ch);
      let prev = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        const env = Math.pow(1 - t, decay);
        const white = Math.random() * 2 - 1;
        // Passe-bas doux progressif pour simuler une réverb de grande salle chaude
        const lp = 0.35 + t * 0.52;
        prev = prev * lp + white * (1 - lp);
        data[i] = prev * env * 0.85;
      }
    }
    return buf;
  }

  private buildWhiteNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  private buildPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const len = Math.floor(ctx.sampleRate * durationSec);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.08;
      b6 = w * 0.115926;
    }
    return buf;
  }

  private advanceChord(): void {
    if (!this.ctx || this.padOscs.length === 0 || this.ctx.state !== 'running') return;
    this.chordIdx = (this.chordIdx + 1) % CHORDS.length;
    const chord = CHORDS[this.chordIdx];
    const now = this.ctx.currentTime;
    this.padOscs.forEach((osc, i) => {
      const f = chord[i] ?? chord[0];
      osc.frequency.setTargetAtTime(f, now, 1.8);
    });
    if (this.subOsc) {
      this.subOsc.frequency.setTargetAtTime(chord[0] * 0.5, now, 2.0);
    }
  }

  private playAmbientNote(): void {
    if (!this.ctx || !this.musicGain || !this.reverbNode || this.muted || this.ctx.state !== 'running') return;
    if (this.inCrisis || Math.random() < 0.32) return;
    const now = this.ctx.currentTime;
    const freq = ARP_POOL[Math.floor(Math.random() * ARP_POOL.length)];
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = this.currentEra >= 4 ? freq : freq * 0.5;
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.085, now + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 2.6);
    osc.connect(g);
    g.connect(this.musicGain);
    g.connect(this.reverbNode);
    osc.start(now);
    osc.stop(now + 2.8);
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.75, this.ctx.currentTime, 0.05);
    }
  }

  public setMusicVolume(v: number): void {
    this.musicVolume = clamp01(v);
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.42, this.ctx.currentTime, 0.06);
    }
  }

  public setSfxVolume(v: number): void {
    this.sfxVolume = clamp01(v);
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVolume * 0.55, this.ctx.currentTime, 0.04);
    }
  }

  public getMusicVolume(): number {
    return this.musicVolume;
  }

  public getSfxVolume(): number {
    return this.sfxVolume;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public updateCameraDistance(dist: number): void {
    this.cameraDist = dist;
    this.applyAtmosphere();
  }

  public updateMood(era: number, inCrisis: boolean, inEclipse = false): void {
    this.currentEra = era;
    this.inCrisis = inCrisis;
    this.inEclipse = inEclipse;
    this.applyAtmosphere();
  }

  private applyAtmosphere(): void {
    if (!this.padFilter || !this.subGain || !this.ctx) return;
    const t = Math.max(0, Math.min(1, (this.cameraDist - 8) / 16));
    const eraBoost = (this.currentEra - 1) * 45;
    const targetCutoff = this.inEclipse ? 145 : this.inCrisis ? 195 : 360 + eraBoost - t * 120;
    this.padFilter.frequency.setTargetAtTime(targetCutoff, this.ctx.currentTime, 0.45);
    this.subGain.gain.setTargetAtTime(
      this.inEclipse ? 0.30 : this.inCrisis ? 0.24 : this.currentEra >= 3 ? 0.16 : 0.025,
      this.ctx.currentTime,
      0.5
    );
  }

  /** Tap tuile doux façon kalimba / bois feutré (filtré passe-bas) */
  public playClick(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    this.playTone(392.0, 310.0, 0.055, 'sine', 0.11, true, 920);
    this.playTone(196.0, 156.0, 0.048, 'triangle', 0.05, false, 680);
  }

  /** Pose de bâtiment : petit accord arpégé chaud 2 notes + discret pouf feutré */
  public playBuildLaser(): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (this.pinkBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.pinkBuffer;
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, now);
      lp.frequency.exponentialRampToValueAtTime(160, now + 0.16);
      const pg = this.ctx.createGain();
      pg.gain.setValueAtTime(0.001, now);
      pg.gain.linearRampToValueAtTime(0.18, now + 0.015);
      pg.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      src.connect(lp);
      lp.connect(pg);
      pg.connect(this.sfxGain);
      src.start(now);
      src.stop(now + 0.2);
    }
    this.playTone(293.66, 294.2, 0.48, 'sine', 0.12, true, 1600);
    setTimeout(() => {
      this.playTone(440.0, 441.2, 0.62, 'triangle', 0.09, true, 1500);
    }, 90);
  }

  /** Décollage cargo : grondement de bruit rose filtré ascendant dans la réverb */
  public playCargoLaunch(): void {
    if (!this.ctx || !this.sfxGain || !this.pinkBuffer || !this.reverbNode || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.pinkBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'bandpass';
    lp.frequency.setValueAtTime(160, now);
    lp.frequency.exponentialRampToValueAtTime(920, now + 1.15);
    lp.Q.value = 1.1;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.32, now + 0.16);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.35);
    src.connect(lp);
    lp.connect(g);
    g.connect(this.sfxGain);
    g.connect(this.reverbNode);
    src.start(now);
    src.stop(now + 1.45);
  }

  /** Squelch radio analogique très doux (40 ms) */
  public playRadioSquelch(): void {
    if (!this.ctx || !this.sfxGain || !this.whiteBuffer || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.whiteBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2100, now);
    bp.frequency.exponentialRampToValueAtTime(1400, now + 0.042);
    bp.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.006);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.044);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxGain);
    src.start(now);
    src.stop(now + 0.05);
  }

  /** Carillon cristallin doux en gamme pentatonique majeure (boîte à musique / kalimba) */
  public playSuccess(): void {
    const notes = [523.25, 587.33, 659.25, 783.99, 1046.5];
    notes.forEach((f, idx) => {
      setTimeout(() => {
        this.playTone(f, f * 1.002, 0.68, 'sine', 0.085, true, 2400);
        this.playTone(f * 0.5, f * 0.5, 0.45, 'triangle', 0.032, true, 1200);
      }, idx * 78);
    });
  }

  /** Doux toc sourd grave (zéro buzzer strident) */
  public playError(): void {
    this.playTone(148, 92, 0.14, 'sine', 0.16, false, 320);
  }

  public playAlert(): void {
    this.playTone(510, 390, 0.16, 'triangle', 0.12, true, 1200);
    setTimeout(() => this.playTone(480, 360, 0.18, 'triangle', 0.11, true, 1200), 190);
  }

  /** Signature spectrale cristalline d'I.R.I.S. (accord bref + micro-glitch filtré) */
  public playIrisSignature(): void {
    if (!this.ctx || !this.sfxGain || !this.whiteBuffer || this.muted || this.ctx.state !== 'running') return;
    this.playTone(880, 876, 0.65, 'sine', 0.075, true);
    setTimeout(() => this.playTone(1318.5, 1322, 0.55, 'sine', 0.055, true), 55);
    setTimeout(() => this.playRadioSquelch(), 120);
  }

  /** Sonar orbital double impulsion pour anomalies et scans drones */
  public playAnomalySonar(): void {
    this.playTone(320, 318, 0.36, 'sine', 0.12, true);
    setTimeout(() => this.playTone(960, 956, 0.48, 'sine', 0.07, true), 180);
  }

  /** Carillon pentatonique chaleureux de mission / lever de jour */
  public playMissionComplete(): void {
    const chord = [523.25, 659.25, 783.99, 880.0];
    chord.forEach((f, i) => {
      setTimeout(() => {
        this.playTone(f, f * 1.002, 0.92, 'sine', 0.085, true, 2600);
        this.playTone(f * 0.5, f * 0.5, 0.60, 'triangle', 0.035, true, 1200);
      }, i * 95);
    });
  }

  /** Thème de fin subtil selon le choix final (A beacon / B vault / C equation) */
  public playEndingTheme(endingId: 'beacon' | 'vault' | 'equation'): void {
    const chords: Record<'beacon' | 'vault' | 'equation', number[]> = {
      beacon: [293.66, 369.99, 440.0, 587.33, 880.0],
      vault: [146.83, 220.0, 261.63, 329.63],
      equation: [220.0, 329.63, 440.0, 554.37, 659.25, 880.0],
    };
    chords[endingId].forEach((f, i) => {
      setTimeout(() => this.playTone(f, f * 1.003, 1.8, 'sine', 0.08, true), i * 180);
    });
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
    sendReverb = false,
    cutoffHz?: number
  ): void {
    if (!this.ctx || !this.sfxGain || this.muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(volume, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    let tail: AudioNode = osc;
    if (cutoffHz) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = cutoffHz;
      osc.connect(f);
      tail = f;
    }
    tail.connect(g);
    g.connect(this.sfxGain);
    if (sendReverb && this.reverbNode) {
      const rs = this.ctx.createGain();
      rs.gain.value = 0.42;
      g.connect(rs);
      rs.connect(this.reverbNode);
    }
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }

  public dispose(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    if (this.arpTimer !== null) window.clearInterval(this.arpTimer);
    this.musicTimer = null;
    this.arpTimer = null;
  }
}

export const soundEngine = new ProceduralSoundEngine();
