// Maintains the cube's logical state in cubejs facelet-string form,
// and provides scramble + Kociemba solve.

import Cube from 'cubejs';

let solverReady = false;
function ensureSolver() {
  if (!solverReady) {
    Cube.initSolver();
    solverReady = true;
  }
}

export class CubeState {
  constructor() {
    this.cube = new Cube();
    this.history = []; // executed move names (after grouping double moves into expanded singles)
    this.future = [];  // for redo
  }

  apply(move) {
    this.cube.move(move);
    this.history.push(move);
    this.future.length = 0;
  }

  /** Undo last move; returns inverse move name to play, or null. */
  undo() {
    const last = this.history.pop();
    if (!last) return null;
    const inv = invertMove(last);
    this.cube.move(inv);
    this.future.push(last);
    return inv;
  }

  /** Redo previously undone move; returns move name, or null. */
  redo() {
    const m = this.future.pop();
    if (!m) return null;
    this.cube.move(m);
    this.history.push(m);
    return m;
  }

  reset() {
    this.cube = new Cube();
    this.history.length = 0;
    this.future.length = 0;
  }

  /** Generate scramble (array of move names). Doesn't mutate state. */
  static scramble(len = 20) {
    const s = Cube.random().solve();
    // Build a non-trivial scramble by inverting a random solve
    return invertSequence(parseSequence(s)).slice(0, len);
  }

  /** Solve current state into a sequence of moves. */
  solve() {
    ensureSolver();
    const sol = this.cube.solve();
    return parseSequence(sol);
  }

  /** Quick scramble: generate sequence of random moves. */
  static randomScramble(len = 22) {
    const faces = ['U', 'D', 'L', 'R', 'F', 'B'];
    const suffixes = ['', "'", '2'];
    const out = [];
    let prevFace = '';
    for (let i = 0; i < len; i++) {
      let f;
      do { f = faces[Math.floor(Math.random() * 6)]; } while (f === prevFace);
      prevFace = f;
      out.push(f + suffixes[Math.floor(Math.random() * 3)]);
    }
    return out;
  }
}

export function expandDouble(seq) {
  // Expand "R2" / "M2" / "x2" 等成两次单步，方便动画播放
  const out = [];
  for (const m of seq) {
    if (m.endsWith('2')) {
      const base = m.slice(0, -1);
      out.push(base, base);
    } else {
      out.push(m);
    }
  }
  return out;
}

export function invertMove(m) {
  if (m.endsWith('2')) return m;
  if (m.endsWith("'")) return m.slice(0, -1);
  return m + "'";
}

function invertSequence(seq) {
  return seq.slice().reverse().map(invertMove);
}

function parseSequence(s) {
  return s.trim().split(/\s+/).filter(Boolean);
}

/**
 * Parse a user-supplied scramble formula. Accepts space-separated or compact
 * tokens like: "R U R' U' F2", "R'U2 L", and normalizes prime symbols (’ ′ `).
 * Returns { ok: true, moves: [...] } or { ok: false, error, badToken }.
 */
export function parseFormula(raw) {
  if (!raw || !raw.trim()) return { ok: false, error: '公式为空', badToken: '' };
  // Normalize unicode primes & lowercase suffix x2 -> 2
  const normalized = raw
    .replace(/[’′`´]/g, "'")
    .replace(/\s+/g, ' ')
    .trim();

  const moves = [];
  // 支持 token：U/D/F/B/L/R（单层）、u/d/f/b/l/r（宽转）、M/E/S（中层）、x/y/z（整体），后缀 2 或 '
  let i = 0;
  while (i < normalized.length) {
    const ch = normalized[i];
    if (ch === ' ') { i++; continue; }
    const m = /^([UDFBLRudfblrMESxyz])(2|')?/.exec(normalized.slice(i));
    if (!m) {
      return { ok: false, error: `非法字符：${ch}`, badToken: ch };
    }
    moves.push(m[1] + (m[2] || ''));
    i += m[0].length;
  }
  if (!moves.length) return { ok: false, error: '没有可识别的步法', badToken: '' };
  return { ok: true, moves };
}
