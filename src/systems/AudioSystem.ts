/**
 * All game audio is synthesized with WebAudio (no audio assets exist).
 * Modern, clean sound-design approach: smooth ADSR envelopes (not stepped/
 * chiptune), layered/detuned oscillators for thickness, filtered noise for
 * punch and whoosh, a procedural convolution reverb send for space, and a
 * gentle master compressor to glue everything together — no bitcrushing,
 * no bandwidth capping. One shared instance lives on the registry; M mutes.
 */
export class AudioSystem {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private musicGain!: GainNode;
  private sfxGain!: GainNode;
  private compressor!: DynamicsCompressorNode;
  private reverbBus!: GainNode;
  private reverbReturn!: GainNode;
  private convolver!: ConvolverNode;
  private musicTimer: number | null = null;
  muted = false;

  private ensure(): AudioContext | null {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();

        this.master = this.ctx.createGain();
        this.master.gain.value = 0.55;
        this.compressor = this.ctx.createDynamicsCompressor();
        this.compressor.threshold.value = -16;
        this.compressor.knee.value = 18;
        this.compressor.ratio.value = 3;
        this.compressor.attack.value = 0.004;
        this.compressor.release.value = 0.18;
        this.master.connect(this.compressor).connect(this.ctx.destination);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = 0.75;
        this.sfxGain.connect(this.master);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.3;
        this.musicGain.connect(this.master);

        // procedural convolution reverb send (shared by sfx + music)
        this.convolver = this.ctx.createConvolver();
        this.convolver.buffer = makeImpulseResponse(this.ctx, 2.4, 2.8);
        this.reverbBus = this.ctx.createGain();
        this.reverbBus.gain.value = 1;
        this.reverbReturn = this.ctx.createGain();
        this.reverbReturn.gain.value = 0.6;
        this.reverbBus.connect(this.convolver).connect(this.reverbReturn).connect(this.master);
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.ctx) this.master.gain.value = this.muted ? 0 : 0.55;
    return this.muted;
  }

  // ------------------------------------------------------------- primitives

  /** Fast-attack, natural exponential-decay envelope (no stepping). */
  private envelope(gain: GainNode, t0: number, attack: number, decay: number, peak: number) {
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + Math.max(0.02, decay));
  }

  private sendToReverb(source: AudioNode, amount: number) {
    if (amount <= 0) return;
    const ctx = this.ctx!;
    const send = ctx.createGain();
    send.gain.value = amount;
    source.connect(send).connect(this.reverbBus);
  }

  private tone(
    freq: number,
    durMs: number,
    type: OscillatorType = 'sine',
    vol = 0.3,
    slideTo?: number,
    delayMs = 0,
    opts: { detune?: number; reverbSend?: number; attack?: number } = {}
  ) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delayMs / 1000;
    const dur = durMs / 1000;
    const attack = opts.attack ?? Math.min(0.015, dur * 0.2);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.detune) osc.detune.value = opts.detune;
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    this.envelope(gain, t0, attack, dur - attack, vol);
    osc.connect(gain).connect(this.sfxGain);
    this.sendToReverb(gain, opts.reverbSend ?? 0.15);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  /** Filtered noise burst — used for punch, whoosh, growl and impact texture. */
  private noise(
    durMs: number,
    vol = 0.3,
    filterFreq = 2000,
    q = 1,
    delayMs = 0,
    opts: { type?: BiquadFilterType; sweepTo?: number; reverbSend?: number } = {}
  ) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delayMs / 1000;
    const dur = durMs / 1000;
    const len = Math.max(1, Math.floor(dur * ctx.sampleRate));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = opts.type ?? 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    if (opts.sweepTo) filter.frequency.exponentialRampToValueAtTime(Math.max(40, opts.sweepTo), t0 + dur);
    filter.Q.value = q;
    const gain = ctx.createGain();
    this.envelope(gain, t0, Math.min(0.01, dur * 0.15), dur, vol);
    src.connect(filter).connect(gain).connect(this.sfxGain);
    this.sendToReverb(gain, opts.reverbSend ?? 0.15);
    src.start(t0);
  }

  /** Layered/detuned chord for pads, arpeggios and cinematic swells. */
  private chord(freqs: number[], durMs: number, type: OscillatorType, vol: number, delayMs = 0, reverbSend = 0.3) {
    for (const f of freqs) {
      this.tone(f, durMs, type, vol, undefined, delayMs, { detune: -4, reverbSend });
      this.tone(f, durMs, type, vol * 0.85, undefined, delayMs, { detune: 4, reverbSend });
    }
  }

  // ------------------------------------------------------------------- sfx

  /**
   * Real gunshots are a stack of layers, not one sound: a near-instant
   * broadband "crack" transient, a resonant body/blast underneath it, and
   * a short sub-bass thump for weight. Reverb is kept low on the crack
   * (transients should stay dry and punchy) and higher on the body/tail.
   */
  shoot(weapon: string) {
    switch (weapon) {
      case 'handgun': // crisp 9mm-style snap
        this.noise(7, 0.6, 5200, 1.6, 0, { type: 'highpass', reverbSend: 0.04 });
        this.noise(50, 0.42, 1900, 1.0, 0, { reverbSend: 0.14 });
        this.tone(95, 90, 'sine', 0.22, 42, 0, { reverbSend: 0.1 });
        break;
      case 'shotgun': // deep 12-gauge boom, wide and roomy
        this.noise(9, 0.6, 3000, 1.4, 0, { type: 'highpass', reverbSend: 0.06 });
        this.noise(170, 0.85, 650, 0.55, 0, { type: 'lowpass', reverbSend: 0.32 });
        this.tone(68, 240, 'sine', 0.4, 32, 0, { reverbSend: 0.24 });
        this.tone(210, 70, 'sawtooth', 0.14, 80, 10, { reverbSend: 0.16 });
        break;
      case 'rifle': // tight, fast-repeating — kept short so bursts don't mush
        this.noise(5, 0.5, 5800, 1.8, 0, { type: 'highpass', reverbSend: 0.03 });
        this.noise(24, 0.32, 2400, 1.5, 0, { reverbSend: 0.05 });
        this.tone(150, 35, 'sine', 0.09, 300, 0, { reverbSend: 0.04 });
        break;
      default: // knife swing — whoosh sweep, no tone
        this.noise(95, 0.24, 5200, 1.4, 0, { sweepTo: 1200, reverbSend: 0.15 });
    }
  }

  reload() {
    this.noise(35, 0.18, 2400, 3, 0, { reverbSend: 0.08 });
    this.noise(35, 0.22, 1800, 3, 130, { reverbSend: 0.08 });
  }

  reloadDone() {
    this.tone(520, 50, 'sine', 0.12, undefined, 0, { reverbSend: 0.1 });
    this.tone(780, 70, 'sine', 0.12, undefined, 60, { reverbSend: 0.15 });
  }

  hit() {
    this.noise(35, 0.22, 1900, 1.4, 0, { reverbSend: 0.1 });
    this.tone(300, 55, 'sine', 0.16, 130, 0, { reverbSend: 0.12 });
  }

  crit() {
    this.noise(45, 0.3, 2400, 1.3, 0, { reverbSend: 0.22 });
    this.tone(620, 90, 'triangle', 0.18, 260, 0, { reverbSend: 0.25 });
    this.tone(1240, 60, 'sine', 0.1, undefined, 25, { reverbSend: 0.3 });
  }

  monsterDie() {
    this.tone(300, 220, 'triangle', 0.16, 70, 0, { reverbSend: 0.25 });
    this.noise(120, 0.24, 1400, 0.8, 0, { type: 'lowpass', sweepTo: 300, reverbSend: 0.2 });
  }

  playerHurt() {
    this.tone(140, 160, 'sine', 0.3, 55, 0, { reverbSend: 0.08 });
    this.noise(80, 0.2, 900, 1, 0, { reverbSend: 0.06 });
  }

  pickupXp() {
    this.tone(880, 90, 'sine', 0.14, 1320, 0, { reverbSend: 0.25 });
    this.tone(1320, 70, 'triangle', 0.08, 1760, 15, { reverbSend: 0.3 });
  }

  pickupMoney() {
    this.tone(1046, 50, 'triangle', 0.1, undefined, 0, { reverbSend: 0.15 });
    this.tone(1568, 80, 'triangle', 0.09, undefined, 50, { reverbSend: 0.18 });
  }

  levelUp() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => this.tone(n, 260, 'sine', 0.15, undefined, i * 85, { reverbSend: 0.35 }));
    this.chord([523, 659, 784], 700, 'triangle', 0.06, 340, 0.4);
  }

  buy() {
    this.tone(660, 70, 'sine', 0.12, undefined, 0, { reverbSend: 0.12 });
    this.tone(990, 100, 'sine', 0.12, undefined, 65, { reverbSend: 0.15 });
  }

  deny() {
    this.tone(220, 140, 'sine', 0.16, 130, 0, { reverbSend: 0.1 });
  }

  dash() {
    this.noise(160, 0.22, 900, 0.9, 0, { sweepTo: 3400, reverbSend: 0.18 });
  }

  portalOpen() {
    this.tone(55, 900, 'sine', 0.22, 130, 0, { reverbSend: 0.4 });
    this.chord([660, 990, 1320], 900, 'sine', 0.03, 100, 0.5);
    this.noise(700, 0.1, 400, 0.6, 0, { type: 'highpass', reverbSend: 0.4 });
  }

  portalCollapse() {
    this.tone(260, 480, 'sine', 0.2, 45, 0, { reverbSend: 0.3 });
    this.noise(360, 0.22, 1200, 0.7, 0, { sweepTo: 200, reverbSend: 0.3 });
  }

  bossRoar() {
    this.chord([55, 82.4], 1100, 'sawtooth', 0.14, 0, 0.4);
    this.tone(90, 900, 'sine', 0.28, 55, 100, { reverbSend: 0.3 });
    this.noise(900, 0.28, 200, 0.7, 0, { type: 'lowpass', reverbSend: 0.35 });
  }

  bossDie() {
    this.noise(900, 0.4, 900, 0.6, 0, { type: 'lowpass', sweepTo: 90, reverbSend: 0.4 });
    this.tone(220, 1200, 'sine', 0.32, 35, 0, { reverbSend: 0.35 });
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => this.tone(n, 300, 'sine', 0.12, undefined, 480 + i * 130, { reverbSend: 0.4 }));
  }

  waveStart() {
    this.tone(120, 320, 'sine', 0.18, 220, 0, { reverbSend: 0.25 });
    this.noise(280, 0.14, 800, 0.8, 40, { sweepTo: 2400, reverbSend: 0.3 });
  }

  gameOver() {
    const notes = [392, 330, 262, 196];
    notes.forEach((n, i) => this.tone(n, 480, 'sine', 0.18, undefined, i * 300, { reverbSend: 0.4 }));
  }

  victory() {
    const notes = [523, 659, 784, 1047, 1319];
    notes.forEach((n, i) => this.tone(n, 340, 'sine', 0.16, undefined, i * 150, { reverbSend: 0.4 }));
    this.chord([523, 659, 784], 1400, 'triangle', 0.05, 700, 0.45);
  }

  // ------------------------------------------------------------- ambience

  /** Dark, spacious ambient pad loop. Call once when gameplay starts. */
  startMusic() {
    const ctx = this.ensure();
    if (!ctx || this.musicTimer !== null) return;
    const chords = [
      [110, 130.8, 164.8], // Am
      [98, 116.5, 146.8], // Gm-ish
      [87.3, 110, 130.8], // F
      [82.4, 103.8, 123.5], // E dim-ish
    ];
    let step = 0;
    const playChord = () => {
      if (!this.ctx || this.muted) return;
      const t0 = this.ctx.currentTime;
      const chord = chords[step % chords.length];
      step++;
      for (const f of chord) {
        for (const detune of [-5, 5]) {
          const osc = this.ctx.createOscillator();
          const gain = this.ctx.createGain();
          osc.type = 'sawtooth';
          osc.frequency.value = f;
          osc.detune.value = detune;
          const filter = this.ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.Q.value = 0.6;
          filter.frequency.setValueAtTime(260, t0);
          filter.frequency.linearRampToValueAtTime(620, t0 + 2);
          filter.frequency.linearRampToValueAtTime(240, t0 + 4.2);
          gain.gain.setValueAtTime(0.0001, t0);
          gain.gain.exponentialRampToValueAtTime(0.05, t0 + 1.3);
          gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 4.4);
          osc.connect(filter).connect(gain).connect(this.musicGain);
          this.sendToReverb(gain, 0.35);
          osc.start(t0);
          osc.stop(t0 + 4.6);
        }
      }
      // soft sub-bass pulse for weight
      const sub = this.ctx.createOscillator();
      const subGain = this.ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(chord[0] / 2, t0 + 2);
      subGain.gain.setValueAtTime(0.0001, t0 + 2);
      subGain.gain.exponentialRampToValueAtTime(0.12, t0 + 2.08);
      subGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.6);
      sub.connect(subGain).connect(this.musicGain);
      sub.start(t0 + 2);
      sub.stop(t0 + 2.7);
    };
    playChord();
    this.musicTimer = window.setInterval(playChord, 4000);
  }

  stopMusic() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

/** Generates an exponentially-decaying noise impulse response for the reverb send. */
function makeImpulseResponse(ctx: AudioContext, duration: number, decay: number): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * duration));
  const impulse = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < impulse.numberOfChannels; ch++) {
    const data = impulse.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}
