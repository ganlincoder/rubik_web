import * as THREE from 'three';

export const COLORS = {
  U: 0xffd23f, // yellow (顶面)
  D: 0xf5f6fa, // white (底面)
  F: 0x1ed27a, // green
  B: 0x2d6cff, // blue
  R: 0xff3b3b, // red
  L: 0xff8a1c, // orange
  inner: 0x0f1218,
};

// Move definitions: axis = local axis index (0:x,1:y,2:z), layers = array of layer indices (-1|0|1), dir = ±1
export const MOVES = {
  // 单层
  R: { axis: 0, layers: [1], dir: -1 },
  "R'": { axis: 0, layers: [1], dir: 1 },
  L: { axis: 0, layers: [-1], dir: 1 },
  "L'": { axis: 0, layers: [-1], dir: -1 },
  U: { axis: 1, layers: [1], dir: -1 },
  "U'": { axis: 1, layers: [1], dir: 1 },
  D: { axis: 1, layers: [-1], dir: 1 },
  "D'": { axis: 1, layers: [-1], dir: -1 },
  F: { axis: 2, layers: [1], dir: -1 },
  "F'": { axis: 2, layers: [1], dir: 1 },
  B: { axis: 2, layers: [-1], dir: 1 },
  "B'": { axis: 2, layers: [-1], dir: -1 },
  // 中间层（M=同 L 方向，E=同 D 方向，S=同 F 方向）
  M: { axis: 0, layers: [0], dir: 1 },
  "M'": { axis: 0, layers: [0], dir: -1 },
  E: { axis: 1, layers: [0], dir: 1 },
  "E'": { axis: 1, layers: [0], dir: -1 },
  S: { axis: 2, layers: [0], dir: -1 },
  "S'": { axis: 2, layers: [0], dir: 1 },
  // 宽转（小写：外层 + 中层）
  r: { axis: 0, layers: [1, 0], dir: -1 },
  "r'": { axis: 0, layers: [1, 0], dir: 1 },
  l: { axis: 0, layers: [-1, 0], dir: 1 },
  "l'": { axis: 0, layers: [-1, 0], dir: -1 },
  u: { axis: 1, layers: [1, 0], dir: -1 },
  "u'": { axis: 1, layers: [1, 0], dir: 1 },
  d: { axis: 1, layers: [-1, 0], dir: 1 },
  "d'": { axis: 1, layers: [-1, 0], dir: -1 },
  f: { axis: 2, layers: [1, 0], dir: -1 },
  "f'": { axis: 2, layers: [1, 0], dir: 1 },
  b: { axis: 2, layers: [-1, 0], dir: 1 },
  "b'": { axis: 2, layers: [-1, 0], dir: -1 },
  // 整体旋转
  x: { axis: 0, layers: [-1, 0, 1], dir: -1 },
  "x'": { axis: 0, layers: [-1, 0, 1], dir: 1 },
  y: { axis: 1, layers: [-1, 0, 1], dir: -1 },
  "y'": { axis: 1, layers: [-1, 0, 1], dir: 1 },
  z: { axis: 2, layers: [-1, 0, 1], dir: -1 },
  "z'": { axis: 2, layers: [-1, 0, 1], dir: 1 },
};

const AXES = [
  new THREE.Vector3(1, 0, 0),
  new THREE.Vector3(0, 1, 0),
  new THREE.Vector3(0, 0, 1),
];

const STICKER_INSET = 0.06;
const STICKER_SIZE = 1 - STICKER_INSET * 2;
const CUBIE_BODY = 0.98;

function makeCubie(x, y, z) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.userData.gridPos = new THREE.Vector3(x, y, z);

  const bodyGeo = new THREE.BoxGeometry(CUBIE_BODY, CUBIE_BODY, CUBIE_BODY);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: COLORS.inner,
    roughness: 0.85,
    metalness: 0.05,
  });
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const stickerGeo = new THREE.PlaneGeometry(STICKER_SIZE, STICKER_SIZE);

  const addSticker = (color, position, rotation) => {
    const mat = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.55,
      metalness: 0.0,
    });
    const m = new THREE.Mesh(stickerGeo, mat);
    m.position.copy(position);
    m.rotation.copy(rotation);
    m.userData.isSticker = true;
    m.userData.faceNormal = position.clone().normalize().round();
    group.add(m);
  };

  const half = CUBIE_BODY / 2 + 0.001;
  if (x === 1) addSticker(COLORS.R, new THREE.Vector3(half, 0, 0), new THREE.Euler(0, Math.PI / 2, 0));
  if (x === -1) addSticker(COLORS.L, new THREE.Vector3(-half, 0, 0), new THREE.Euler(0, -Math.PI / 2, 0));
  if (y === 1) addSticker(COLORS.U, new THREE.Vector3(0, half, 0), new THREE.Euler(-Math.PI / 2, 0, 0));
  if (y === -1) addSticker(COLORS.D, new THREE.Vector3(0, -half, 0), new THREE.Euler(Math.PI / 2, 0, 0));
  if (z === 1) addSticker(COLORS.F, new THREE.Vector3(0, 0, half), new THREE.Euler(0, 0, 0));
  if (z === -1) addSticker(COLORS.B, new THREE.Vector3(0, 0, -half), new THREE.Euler(0, Math.PI, 0));

  return group;
}

export class RubiksCube {
  constructor() {
    this.group = new THREE.Group();
    this.cubies = [];
    for (let x = -1; x <= 1; x++) {
      for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
          const c = makeCubie(x, y, z);
          this.cubies.push(c);
          this.group.add(c);
        }
      }
    }
    this.animating = false;
    this.queue = [];
    this.onMove = null; // callback(moveName)
    this.onAnimEnd = null;
  }

  /**
   * Get cubies whose grid coord on `axis` is in `layers`.
   */
  getLayerCubies(axis, layers) {
    const set = new Set(layers);
    return this.cubies.filter((c) => {
      const p = c.position;
      const v = axis === 0 ? p.x : axis === 1 ? p.y : p.z;
      return set.has(Math.round(v));
    });
  }

  /** Enqueue a move by name, e.g. "R", "U'". */
  move(name, opts = {}) {
    this.queue.push({ name, opts });
    this._tick();
  }

  /** Apply a move instantly without animation (used for reset/state restore). */
  applyInstant(name) {
    const m = MOVES[name];
    if (!m) return;
    const layerCubies = this.getLayerCubies(m.axis, m.layers);
    const angle = (Math.PI / 2) * m.dir;
    const axisV = AXES[m.axis];
    const q = new THREE.Quaternion().setFromAxisAngle(axisV, angle);
    for (const c of layerCubies) {
      c.position.applyQuaternion(q);
      c.position.x = Math.round(c.position.x);
      c.position.y = Math.round(c.position.y);
      c.position.z = Math.round(c.position.z);
      c.quaternion.premultiply(q);
    }
  }

  reset() {
    this.queue.length = 0;
    this.animating = false;
    this.onAnimEnd = null;
    for (const c of this.cubies) {
      const p = c.userData.gridPos;
      c.position.copy(p);
      c.quaternion.identity();
    }
  }

  _tick() {
    if (this.animating) return;
    const next = this.queue.shift();
    if (!next) {
      if (this.onAnimEnd) this.onAnimEnd();
      return;
    }
    this._animateMove(next.name, next.opts);
  }

  _animateMove(name, opts) {
    const m = MOVES[name];
    if (!m) {
      this._tick();
      return;
    }
    this.animating = true;
    const layerCubies = this.getLayerCubies(m.axis, m.layers);
    const pivot = new THREE.Group();
    this.group.add(pivot);
    for (const c of layerCubies) pivot.attach(c);

    const targetAngle = (Math.PI / 2) * m.dir;
    const axisName = m.axis === 0 ? 'x' : m.axis === 1 ? 'y' : 'z';
    const duration = opts.duration ?? 220;
    const t0 = performance.now();

    const step = () => {
      const t = Math.min(1, (performance.now() - t0) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      pivot.rotation[axisName] = targetAngle * eased;
      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        // bake transform
        pivot.updateMatrixWorld(true);
        // Detach back to cube group, snap to integer grid
        for (const c of [...pivot.children]) {
          this.group.attach(c);
          c.position.x = Math.round(c.position.x);
          c.position.y = Math.round(c.position.y);
          c.position.z = Math.round(c.position.z);
        }
        this.group.remove(pivot);
        this.animating = false;
        if (this.onMove && !opts.silent) this.onMove(name);
        this._tick();
      }
    };
    requestAnimationFrame(step);
  }

  /**
   * Read current 3D sticker positions and produce a cubejs-style facelet string
   * (54 chars, order URFDLB). Use this to verify 3D == cubejs logical state.
   */
  getFacelet() {
    const COLOR2FACE = new Map([
      [COLORS.U, 'U'],
      [COLORS.D, 'D'],
      [COLORS.F, 'F'],
      [COLORS.B, 'B'],
      [COLORS.R, 'R'],
      [COLORS.L, 'L'],
    ]);
    // For each face, sample 9 positions (3x3) on that face, find the sticker mesh whose
    // current world normal points along that face's outward direction.
    const faces = [
      { key: 'U', n: new THREE.Vector3(0, 1, 0),
        // U面格子顺序：从 back-left 到 front-right 行优先 (cubejs 约定)
        cells: [
          [-1,1,-1],[0,1,-1],[1,1,-1],
          [-1,1,0], [0,1,0], [1,1,0],
          [-1,1,1], [0,1,1], [1,1,1],
        ] },
      { key: 'R', n: new THREE.Vector3(1, 0, 0),
        cells: [
          [1,1,1],[1,1,0],[1,1,-1],
          [1,0,1],[1,0,0],[1,0,-1],
          [1,-1,1],[1,-1,0],[1,-1,-1],
        ] },
      { key: 'F', n: new THREE.Vector3(0, 0, 1),
        cells: [
          [-1,1,1],[0,1,1],[1,1,1],
          [-1,0,1],[0,0,1],[1,0,1],
          [-1,-1,1],[0,-1,1],[1,-1,1],
        ] },
      { key: 'D', n: new THREE.Vector3(0, -1, 0),
        cells: [
          [-1,-1,1],[0,-1,1],[1,-1,1],
          [-1,-1,0],[0,-1,0],[1,-1,0],
          [-1,-1,-1],[0,-1,-1],[1,-1,-1],
        ] },
      { key: 'L', n: new THREE.Vector3(-1, 0, 0),
        cells: [
          [-1,1,-1],[-1,1,0],[-1,1,1],
          [-1,0,-1],[-1,0,0],[-1,0,1],
          [-1,-1,-1],[-1,-1,0],[-1,-1,1],
        ] },
      { key: 'B', n: new THREE.Vector3(0, 0, -1),
        cells: [
          [1,1,-1],[0,1,-1],[-1,1,-1],
          [1,0,-1],[0,0,-1],[-1,0,-1],
          [1,-1,-1],[0,-1,-1],[-1,-1,-1],
        ] },
    ];
    let out = '';
    for (const face of faces) {
      for (const [x, y, z] of face.cells) {
        // 找到位于 (x,y,z) 的 cubie
        const cubie = this.cubies.find(
          (c) => Math.round(c.position.x) === x && Math.round(c.position.y) === y && Math.round(c.position.z) === z,
        );
        let label = '?';
        if (cubie) {
          for (const child of cubie.children) {
            if (!child.userData?.isSticker) continue;
            // 计算贴纸当前世界法向：原始 faceNormal 经过 cubie 的当前 quaternion 旋转
            const wn = child.userData.faceNormal.clone().applyQuaternion(cubie.quaternion).round();
            if (wn.equals(face.n)) {
              const col = child.material.color.getHex();
              label = COLOR2FACE.get(col) || '?';
              break;
            }
          }
        }
        out += label;
      }
    }
    return out;
  }

  isIdle() {
    return !this.animating && this.queue.length === 0;
  }
}
