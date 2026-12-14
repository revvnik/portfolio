/* A slowly beating chord, glass harmonics and a short stereo echo. */
class Soundscape {
  constructor() {
    this.ctx = new AudioContext();
    const ctx = this.ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = 0;
    this.bus.connect(ctx.destination);
    this.notes = ctx.createGain();
    this.notes.connect(this.bus);

    const echo = ctx.createDelay();
    echo.delayTime.value = 0.375;
    const tail = ctx.createGain();
    tail.gain.value = 0.32;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1850;
    this.notes.connect(echo);
    echo.connect(filter).connect(tail);
    tail.connect(echo);
    tail.connect(this.bus);

    this.pads = [0.095, 0.05, 0.04, 0.031, 0.023, 0.021].map((level, i) => {
      const osc = ctx.createOscillator(),
        volume = ctx.createGain();
      volume.gain.value = level;
      const breath = ctx.createOscillator(),
        depth = ctx.createGain();
      breath.frequency.value = 0.059 + i * 0.027;
      depth.gain.value = level * 0.73;
      breath.connect(depth).connect(volume.gain);
      breath.start();
      const panner = ctx.createStereoPanner();
      panner.pan.value = (i % 2 ? 1 : -1) * 0.14 * i;
      osc.detune.value = (i % 2 ? 1 : -1) * i * 0.61;
      osc.connect(volume).connect(panner).connect(this.bus);
      osc.start();
      return osc;
    });
    this.scales = [
      [0, 7, 12, 16, 19, 26],
      [-3, 4, 9, 12, 16, 19],
      [-5, 2, 7, 14, 19, 23],
    ];
    this.active = false;
  }
  tune(index, initial = false) {
    this.chord = this.scales[index].map((semitones) => 110 * Math.pow(2, semitones / 12));
    this.pads.forEach((pad, i) => {
      if (initial) pad.frequency.value = this.chord[i];
      else pad.frequency.setTargetAtTime(this.chord[i], this.ctx.currentTime, 0.25);
    });
  }
  async switch(on, index) {
    clearTimeout(this.sleep);
    this.active = on;
    if (on) {
      this.tune(index, true);
      await this.ctx.resume();
      if (!this.active) return;
      this.bus.gain.setTargetAtTime(0.47, this.ctx.currentTime, 0.28);
      this.chime(0.55, 0);
    } else {
      this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.064);
      this.sleep = setTimeout(() => this.ctx.suspend(), 410);
    }
  }
  chime(height, x) {
    if (!this.active) return;
    const ctx = this.ctx,
      start = ctx.currentTime;
    const f = this.chord[2 + Math.min(3, Math.floor(height * 4))] * 2;
    const pan = ctx.createStereoPanner();
    pan.pan.value = x * 0.65;
    pan.connect(this.notes);
    [1, 2.008, 3.012, 4.87].forEach((ratio, i) => {
      const osc = ctx.createOscillator(),
        volume = ctx.createGain();
      const end = start + 2.65 - i * 0.54;
      osc.frequency.value = f * ratio;
      volume.gain.setValueAtTime(0, start);
      volume.gain.linearRampToValueAtTime([0.125, 0.023, 0.012, 0.005][i], start + 0.026);
      volume.gain.exponentialRampToValueAtTime(0.00001, end);
      osc.connect(volume).connect(pan);
      osc.start(start);
      osc.stop(end + 0.03);
    });
  }
}
