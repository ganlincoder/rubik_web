import * as THREE from 'three';
import { MOVES } from './cube.js';

/**
 * Mouse / touch input controller.
 *  - Drag on a cube sticker: rotate a layer (R, U, F, ...).
 *  - Drag on empty space: orbit the whole scene.
 */
export class CubeInput {
  constructor({ canvas, camera, scene, cube, onMove }) {
    this.canvas = canvas;
    this.camera = camera;
    this.scene = scene;
    this.cube = cube;
    this.onMove = onMove;

    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();

    this.dragging = null; // { mode, startX, startY, hit, ... }
    this.orbit = { phi: Math.PI / 4, theta: -Math.PI / 5, target: new THREE.Vector3(0, 0, 0), dist: 8 };
    this._applyOrbit();

    canvas.addEventListener('pointerdown', (e) => this._onDown(e));
    window.addEventListener('pointermove', (e) => this._onMove(e));
    window.addEventListener('pointerup', (e) => this._onUp(e));
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('wheel', (e) => this._onWheel(e), { passive: false });
  }

  _setNDC(e) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.ndc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
  }

  _pickSticker() {
    this.raycaster.setFromCamera(this.ndc, this.camera);
    const hits = this.raycaster.intersectObjects(this.cube.group.children, true);
    for (const h of hits) {
      if (h.object.userData?.isSticker) return h;
    }
    return null;
  }

  _onDown(e) {
    if (!this.cube.isIdle()) return;
    this.canvas.setPointerCapture?.(e.pointerId);
    this._setNDC(e);
    const hit = this._pickSticker();
    if (hit && e.button === 0) {
      this.dragging = {
        mode: 'face',
        startX: e.clientX,
        startY: e.clientY,
        sticker: hit.object,
        cubie: hit.object.parent,
        worldNormal: hit.object.userData.faceNormal.clone()
          .applyQuaternion(hit.object.parent.quaternion).round(),
        worldPoint: hit.point.clone(),
      };
    } else {
      this.dragging = { mode: 'orbit', startX: e.clientX, startY: e.clientY };
    }
  }

  _onMove(e) {
    if (!this.dragging) return;
    const dx = e.clientX - this.dragging.startX;
    const dy = e.clientY - this.dragging.startY;

    if (this.dragging.mode === 'orbit') {
      this.orbit.theta -= dx * 0.008;
      this.orbit.phi = Math.max(-Math.PI / 2 + 0.05, Math.min(Math.PI / 2 - 0.05, this.orbit.phi + dy * 0.008));
      this.dragging.startX = e.clientX;
      this.dragging.startY = e.clientY;
      this._applyOrbit();
      return;
    }

    if (this.dragging.mode === 'face' && Math.hypot(dx, dy) > 14) {
      const move = this._resolveFaceDrag(dx, dy);
      this.dragging = null;
      if (move) {
        this.cube.move(move);
        this.onMove?.(move);
      }
    }
  }

  _onUp() {
    this.dragging = null;
  }

  _onWheel(e) {
    e.preventDefault();
    this.orbit.dist = Math.max(4, Math.min(16, this.orbit.dist + e.deltaY * 0.005));
    this._applyOrbit();
  }

  _applyOrbit() {
    const { phi, theta, dist, target } = this.orbit;
    const x = dist * Math.cos(phi) * Math.sin(theta);
    const y = dist * Math.sin(phi);
    const z = dist * Math.cos(phi) * Math.cos(theta);
    this.camera.position.set(x, y, z);
    this.camera.lookAt(target);
  }

  /**
   * Decide which face turn to apply based on screen drag direction & sticker face normal.
   * Strategy: project two candidate world axes (perpendicular to face normal) into screen-space,
   * pick the one most aligned with drag vector → that defines the rotation axis.
   */
  _resolveFaceDrag(dx, dy) {
    const n = this.dragging.worldNormal; // sticker face normal (axis-aligned int vector)
    const cubiePos = this.dragging.cubie.position;

    // Two in-face axes (the two world axes != n axis)
    const axes = [
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 1),
    ].filter((a) => Math.abs(a.dot(n)) < 0.5);

    // Project them to screen space starting from sticker world position
    const origin = this.dragging.worldPoint.clone();
    const screenOrigin = origin.clone().project(this.camera);
    const drag = new THREE.Vector2(dx, -dy); // y inverted (screen y down)
    const r = this.canvas.getBoundingClientRect();
    drag.x /= r.width / 2;
    drag.y /= r.height / 2;

    let best = null;
    for (const a of axes) {
      const tip = origin.clone().add(a).project(this.camera);
      const dir2 = new THREE.Vector2(tip.x - screenOrigin.x, tip.y - screenOrigin.y).normalize();
      const proj = drag.x * dir2.x + drag.y * dir2.y;
      if (!best || Math.abs(proj) > Math.abs(best.proj)) {
        best = { axis: a, proj, dir2 };
      }
    }
    if (!best) return null;

    // The drag along axis A on face with normal N rotates the layer around axis = N × A.
    // sign: if proj > 0 we move toward +A, rotation axis = (N × A), angle sign positive about that axis.
    const rotAxis = new THREE.Vector3().crossVectors(n, best.axis).round();
    const sign = best.proj > 0 ? 1 : -1;

    // Determine which world axis index rotAxis points along, and ± direction
    let axisIdx = -1;
    let axisSign = 0;
    for (let i = 0; i < 3; i++) {
      const v = rotAxis.getComponent(i);
      if (Math.abs(v) > 0.5) {
        axisIdx = i;
        axisSign = Math.sign(v);
        break;
      }
    }
    if (axisIdx < 0) return null;

    const layer = Math.round([cubiePos.x, cubiePos.y, cubiePos.z][axisIdx]);
    const dir = sign * axisSign; // ±1

    // Match against MOVES table（仅匹配单层基础转，避免误判为宽转/整体转）
    for (const [name, m] of Object.entries(MOVES)) {
      if (m.layers.length !== 1) continue;
      if (name.length > 2) continue; // 跳过 r/u/M/x 等
      if (/[a-z]/.test(name[0])) continue;
      if (m.axis === axisIdx && m.layers[0] === layer && m.dir === dir) return name;
    }
    return null;
  }
}
