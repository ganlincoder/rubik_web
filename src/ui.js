export class Timer {
  constructor(el) {
    this.el = el;
    this.startTs = 0;
    this.running = false;
    this._raf = null;
    this.render(0);
  }
  start() {
    if (this.running) return;
    this.running = true;
    this.startTs = performance.now();
    const tick = () => {
      if (!this.running) return;
      this.render(performance.now() - this.startTs);
      this._raf = requestAnimationFrame(tick);
    };
    this._raf = requestAnimationFrame(tick);
  }
  stop() {
    this.running = false;
    if (this._raf) cancelAnimationFrame(this._raf);
  }
  reset() {
    this.stop();
    this.render(0);
  }
  render(ms) {
    const total = Math.floor(ms);
    const m = Math.floor(total / 60000);
    const s = Math.floor((total % 60000) / 1000);
    const t = Math.floor((total % 1000) / 100);
    this.el.textContent =
      String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + t;
  }
}

export class MoveCounter {
  constructor(el) {
    this.el = el;
    this.n = 0;
    this.render();
  }
  inc() { this.n++; this.render(); }
  dec() { this.n = Math.max(0, this.n - 1); this.render(); }
  reset() { this.n = 0; this.render(); }
  render() { this.el.textContent = String(this.n); }
}
