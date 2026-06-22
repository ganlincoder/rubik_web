import * as THREE from 'three';
import { RubiksCube } from './cube.js';
import { CubeInput } from './controls.js';
import { CubeState, expandDouble, parseFormula } from './solver.js';
import { Timer, MoveCounter } from './ui.js';
import { CFOP_CASES, invertSequence, faceletForCase } from './cfop.js';

const wrap = document.getElementById('canvas-wrap');
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(wrap.clientWidth, wrap.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
wrap.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, wrap.clientWidth / wrap.clientHeight, 0.1, 100);
camera.position.set(5, 4, 6);
camera.lookAt(0, 0, 0);

// Lights
scene.add(new THREE.AmbientLight(0xffffff, 0.55));
const key = new THREE.DirectionalLight(0xffffff, 0.9);
key.position.set(6, 9, 6);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
key.shadow.camera.near = 1;
key.shadow.camera.far = 30;
scene.add(key);
const fill = new THREE.DirectionalLight(0x88aaff, 0.25);
fill.position.set(-5, 2, -3);
scene.add(fill);

// Floor (subtle)
const floor = new THREE.Mesh(
  new THREE.CircleGeometry(8, 64),
  new THREE.MeshStandardMaterial({ color: 0x0e1118, roughness: 0.9, metalness: 0.0 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -2.2;
floor.receiveShadow = true;
scene.add(floor);

// Cube
const cube = new RubiksCube();
scene.add(cube.group);

// State + UI
const state = new CubeState();
const timer = new Timer(document.getElementById('timer'));
const counter = new MoveCounter(document.getElementById('moves'));

let scrambling = false;
let practiceActive = false;

cube.onMove = (name) => {
  if (scrambling) return;
  state.apply(name);
  counter.inc();
  if (!timer.running) timer.start();
  if (state.cube.isSolved()) {
    timer.stop();
    if (practiceActive) onPracticeSolved();
  }
};

new CubeInput({
  canvas: renderer.domElement,
  camera,
  scene,
  cube,
  onMove: () => {},
});

// Buttons
document.getElementById('btn-scramble').addEventListener('click', () => {
  if (!cube.isIdle()) return;
  state.reset();
  cube.reset();
  counter.reset();
  timer.reset();
  scrambling = true;
  const seq = expandDouble(CubeState.randomScramble(22));
  for (const m of seq) {
    state.cube.move(m);
    cube.move(m, { duration: 90, silent: true });
  }
  cube.onAnimEnd = () => {
    scrambling = false;
    cube.onAnimEnd = null;
    state.history.length = 0;
    state.future.length = 0;
    counter.reset();
    timer.reset();
  };
});

document.getElementById('btn-reset').addEventListener('click', () => {
  if (!cube.isIdle()) return;
  state.reset();
  cube.reset();
  counter.reset();
  timer.reset();
});

document.getElementById('btn-undo').addEventListener('click', () => {
  if (!cube.isIdle()) return;
  const inv = state.undo();
  if (!inv) return;
  // play inv on visual cube without recording
  cube.queue.push({ name: inv, opts: { silent: true } });
  cube._tick();
  counter.dec();
});

document.getElementById('btn-redo').addEventListener('click', () => {
  if (!cube.isIdle()) return;
  const m = state.redo();
  if (!m) return;
  cube.queue.push({ name: m, opts: { silent: true } });
  cube._tick();
  counter.inc();
});

const hint = document.getElementById('hint');
const hintSeq = document.getElementById('hint-seq');
const btnAutoSolve = document.getElementById('btn-auto-solve');

let lastSolution = []; // raw moves from cubejs solve(), may contain `2`
let autoSolving = false;

const renderSolutionSteps = (moves, currentIdx = -1) => {
  hintSeq.innerHTML = '';
  if (!moves.length) {
    hintSeq.textContent = '已经是复原状态 🎉';
    return;
  }
  moves.forEach((m, i) => {
    const span = document.createElement('span');
    span.className = 'step';
    if (i < currentIdx) span.classList.add('done');
    if (i === currentIdx) span.classList.add('current');
    span.textContent = m;
    hintSeq.appendChild(span);
  });
};

document.getElementById('btn-solve').addEventListener('click', () => {
  if (!cube.isIdle() || autoSolving) return;
  hint.hidden = false;
  hintSeq.textContent = '计算中…';
  btnAutoSolve.disabled = true;
  // Let UI repaint before heavy computation
  setTimeout(() => {
    try {
      const seq = state.solve();
      lastSolution = seq;
      renderSolutionSteps(seq);
      btnAutoSolve.disabled = seq.length === 0;
    } catch (e) {
      hintSeq.textContent = '求解失败：' + e.message;
      lastSolution = [];
      btnAutoSolve.disabled = true;
    }
  }, 30);
});
document.getElementById('hint-close').addEventListener('click', () => {
  hint.hidden = true;
});

// Auto-solve: play the cached solution one step at a time with highlight.
btnAutoSolve.addEventListener('click', () => {
  if (autoSolving || !cube.isIdle() || !lastSolution.length) return;
  autoSolving = true;
  // Disable conflicting controls during playback
  const lockedButtons = ['btn-scramble', 'btn-reset', 'btn-undo', 'btn-redo', 'btn-solve', 'btn-apply-formula']
    .map((id) => document.getElementById(id));
  lockedButtons.forEach((b) => (b.disabled = true));
  btnAutoSolve.disabled = true;

  const original = lastSolution.slice();
  const expanded = expandDouble(original);
  // Map expanded steps back to original step index for highlighting.
  const expandedToOriginal = [];
  original.forEach((m, oi) => {
    const count = m.endsWith('2') ? 2 : 1;
    for (let k = 0; k < count; k++) expandedToOriginal.push(oi);
  });

  const finalize = () => {
    autoSolving = false;
    cube.onAnimEnd = null;
    lockedButtons.forEach((b) => (b.disabled = false));
    btnAutoSolve.disabled = lastSolution.length === 0;
    renderSolutionSteps(original, original.length); // all done
    if (state.cube.isSolved()) timer.stop();
  };

  let curExp = 0;
  const playNext = () => {
    if (curExp >= expanded.length) {
      finalize();
      return;
    }
    const move = expanded[curExp];
    renderSolutionSteps(original, expandedToOriginal[curExp]);
    // Each animated move ends → onMove fires → state updated, counter inc, timer started.
    const dur = parseInt(document.getElementById('anim-speed').value, 10) || 350;
    cube.move(move, { duration: dur });
    curExp++;
  };

  // Chain: when each animation ends, play the next.
  cube.onAnimEnd = () => {
    // Slight gap between moves for clarity
    setTimeout(playNext, 60);
  };
  playNext();
});

// Apply user-supplied scramble formula
const formulaInput = document.getElementById('formula-input');
const applyFormula = () => {
  if (!cube.isIdle()) return;
  const parsed = parseFormula(formulaInput.value);
  if (!parsed.ok) {
    formulaInput.classList.add('invalid');
    formulaInput.title = parsed.error;
    setTimeout(() => formulaInput.classList.remove('invalid'), 800);
    return;
  }
  formulaInput.title = '';
  // Reset to solved state, then apply the formula as the new scramble.
  state.reset();
  cube.reset();
  counter.reset();
  timer.reset();
  scrambling = true;
  const seq = expandDouble(parsed.moves);
  for (const m of seq) {
    state.cube.move(m);
    cube.move(m, { duration: 120, silent: true });
  }
  cube.onAnimEnd = () => {
    scrambling = false;
    cube.onAnimEnd = null;
    state.history.length = 0;
    state.future.length = 0;
    counter.reset();
    timer.reset();
  };
};
document.getElementById('btn-apply-formula').addEventListener('click', applyFormula);
formulaInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') applyFormula();
});

// ─── CFOP 练习模式 ───────────────────────────────────────────────
const practicePanel = document.getElementById('practice');
const practiceSetSel = document.getElementById('practice-set');
const caseNameEl = document.getElementById('case-name');
const caseAlgEl = document.getElementById('case-alg');
const practiceStatus = document.getElementById('practice-status');
const btnPracticeNext = document.getElementById('btn-practice-next');
const btnPracticeShow = document.getElementById('btn-practice-show');
const btnPracticeDemo = document.getElementById('btn-practice-demo');
const btnPracticeClose = document.getElementById('btn-practice-close');
const btnPracticeOpen = document.getElementById('btn-practice');
const btnPracticeBrowse = document.getElementById('btn-practice-browse');
const caseBrowser = document.getElementById('case-browser');
const animSpeedSel = document.getElementById('anim-speed');

let currentCase = null; // { name, alg, moves, idx }
let practiceDemoing = false;

function getAnimDuration() {
  return parseInt(animSpeedSel.value, 10) || 350;
}

function setPracticeStatus(text, ok = false) {
  practiceStatus.textContent = text;
  practiceStatus.classList.toggle('ok', ok);
}

function buildCase(idx) {
  const set = CFOP_CASES[practiceSetSel.value];
  const cs = set[idx];
  return { ...cs, idx, moves: cs.alg.split(/\s+/).filter(Boolean) };
}

function pickRandomCase() {
  const set = CFOP_CASES[practiceSetSel.value];
  if (!set || !set.length) return null;
  const idx = Math.floor(Math.random() * set.length);
  return buildCase(idx);
}

// ── 题库缩略图：标准 CFOP 顶视图（U 面 3×3 + 四条侧顶边）──────
// cubejs facelet 顺序: U(0..8) R(9..17) F(18..26) D(27..35) L(36..44) B(45..53)
//   U：从上方看，U[0]=back-left，U[2]=back-right，U[8]=front-right
//   F[0..2] 顶行（看 F）；R[0..2] 顶行（看 R）；
//   B[0..2] 顶行（看 B）；L[0..2] 顶行（看 L）。
//   俯视图中：上=B 条（需镜像 B[2..0]），下=F 条（F[0..2]），
//             左=L 条（L[0..2]），右=R 条（R[2..0]）。
const FACELET_COLOR = {
  U: '#ffd23f', // 黄
  D: '#f5f6fa', // 白
  F: '#1ed27a', // 绿
  B: '#2d6cff', // 蓝
  R: '#ff3b3b', // 红
  L: '#ff8a1c', // 橙
};
const OLL_TOP = '#ffd23f';   // U 朝上的黄
const OLL_SIDE = '#1d2330';  // 侧色（暗灰）
const OLL_GAP = '#0a0d13';   // 背景缝隙

function renderTopThumbnail(facelet, style) {
  // 取 U 面（0..8）和四条邻边的顶层一行：
  const ch = (i) => facelet[i];
  const U = Array.from({ length: 9 }, (_, i) => ch(i));
  const F = [ch(18), ch(19), ch(20)];
  const R = [ch(9), ch(10), ch(11)];
  const B = [ch(45), ch(46), ch(47)];
  const L = [ch(36), ch(37), ch(38)];

  // 主区域：3×3 大格 = U；侧条：3×1（短边贴近 U）
  const cell = 14;     // U 单元格边长
  const side = 5;      // 侧条短边
  const gap = 1.5;
  const rx = 1.5;
  const total = 2 * (side + gap) + 3 * cell + 2 * gap;

  const ollColor = (face) => (face === 'U' ? OLL_TOP : OLL_SIDE);
  const pllColor = (face) => FACELET_COLOR[face] || OLL_SIDE;
  const pickU = (face) => (style === 'PLL' ? OLL_TOP : ollColor(face));
  const pickSide = (face) => (style === 'PLL' ? pllColor(face) : ollColor(face));

  const rect = (x, y, w, h, color) =>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${color}"/>`;

  const parts = [];
  // 背景
  parts.push(`<rect x="0" y="0" width="${total}" height="${total}" fill="${OLL_GAP}"/>`);

  const baseX = side + gap;       // U 区起点 x
  const baseY = side + gap;       // U 区起点 y

  // U 中央 3×3
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const x = baseX + c * (cell + gap);
      const y = baseY + r * (cell + gap);
      parts.push(rect(x, y, cell, cell, pickU(U[r * 3 + c])));
    }
  }
  // 上：B 条（镜像）
  for (let i = 0; i < 3; i++) {
    parts.push(rect(baseX + i * (cell + gap), 0, cell, side, pickSide(B[2 - i])));
  }
  // 下：F 条
  for (let i = 0; i < 3; i++) {
    parts.push(rect(baseX + i * (cell + gap), total - side, cell, side, pickSide(F[i])));
  }
  // 左：L 条（自上而下 0..2）
  for (let i = 0; i < 3; i++) {
    parts.push(rect(0, baseY + i * (cell + gap), side, cell, pickSide(L[i])));
  }
  // 右：R 条（自上而下需镜像 R[2-i]）
  for (let i = 0; i < 3; i++) {
    parts.push(rect(total - side, baseY + i * (cell + gap), side, cell, pickSide(R[2 - i])));
  }

  // PLL：在 U 面上画块的循环交换箭头
  if (style === 'PLL') {
    const arrows = pllSwapArrows(facelet);
    if (arrows.length) {
      const markerId = `arr-${Math.random().toString(36).slice(2, 8)}`;
      const cx = (col) => baseX + col * (cell + gap) + cell / 2;
      const cy = (row) => baseY + row * (cell + gap) + cell / 2;
      // 角块位置 → (col,row)：0=URF(2,2) 1=UFL(0,2) 2=ULB(0,0) 3=UBR(2,0)
      const cornerCR = [[2, 2], [0, 2], [0, 0], [2, 0]];
      // 棱块位置 → (col,row)：0=UR(2,1) 1=UF(1,2) 2=UL(0,1) 3=UB(1,0)
      const edgeCR = [[2, 1], [1, 2], [0, 1], [1, 0]];

      parts.push(
        `<defs><marker id="${markerId}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="#0a0d13"/></marker></defs>`,
      );
      const stroke = '#0a0d13';
      const drawSegment = (kind, fromIdx, toIdx, doubleHead) => {
        const cr = kind === 'corner' ? cornerCR : edgeCR;
        const [c1, r1] = cr[fromIdx];
        const [c2, r2] = cr[toIdx];
        const x1 = cx(c1), y1 = cy(r1), x2 = cx(c2), y2 = cy(r2);
        const dx = x2 - x1, dy = y2 - y1;
        const sx = x1 + dx * 0.05, sy = y1 + dy * 0.05;
        const ex = x1 + dx * 0.95, ey = y1 + dy * 0.95;
        const startMarker = doubleHead ? ` marker-start="url(#${markerId})"` : '';
        parts.push(
          `<line x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" marker-end="url(#${markerId})"${startMarker}/>`,
        );
      };
      // 把 arrows（{kind, from, to} 列表）按 kind 分别还原为置换映射 perm[from]=to，
      // 然后分解为循环；每个长度为 2 的循环画一条带双箭头的连线，
      // 长度 N>=3 的循环画 N-1 条单向箭头（首尾不闭合，避免视觉冗余）。
      const drawCyclesFor = (kind) => {
        const perm = {};
        for (const a of arrows) if (a.kind === kind) perm[a.from] = a.to;
        const visited = new Set();
        for (const start of Object.keys(perm).map(Number)) {
          if (visited.has(start)) continue;
          const cycle = [];
          let cur = start;
          while (!visited.has(cur)) {
            visited.add(cur);
            cycle.push(cur);
            cur = perm[cur];
            if (cur === undefined) break;
          }
          if (cycle.length === 2) {
            drawSegment(kind, cycle[0], cycle[1], true);
          } else if (cycle.length >= 3) {
            for (let i = 0; i < cycle.length - 1; i++) {
              drawSegment(kind, cycle[i], cycle[i + 1], false);
            }
          }
        }
      };
      drawCyclesFor('corner');
      drawCyclesFor('edge');
    }
  }

  return `<svg class="thumb" viewBox="0 0 ${total} ${total}" xmlns="http://www.w3.org/2000/svg">${parts.join('')}</svg>`;
}

/**
 * 根据题目状态（反向 alg 后的 facelet）识别 U 层 4 角 + 4 棱 的置换，
 * 返回箭头列表：from → to 表示「from 位置上的块本应回到 to 位置」。
 */
function pllSwapArrows(facelet) {
  const ch = (i) => facelet[i];
  // 4 个 U 层角块位置（cubejs 索引顺序：URF, UFL, ULB, UBR）
  const cornerCells = [
    [8, 9, 20],   // URF: U[8] R[0] F[2]
    [6, 18, 38],  // UFL: U[6] F[0] L[2]
    [0, 36, 47],  // ULB: U[0] L[0] B[2]
    [2, 45, 11],  // UBR: U[2] B[0] R[2]
  ];
  const edgeCells = [
    [5, 10],  // UR: U[5] R[1]
    [7, 19],  // UF: U[7] F[1]
    [3, 37],  // UL: U[3] L[1]
    [1, 46],  // UB: U[1] B[1]
  ];
  // solved 状态下每个位置的颜色集合（排序后）
  const cornerKey = ['FRU', 'FLU', 'BLU', 'BRU'];
  const edgeKey = ['RU', 'FU', 'LU', 'BU'];
  const sort = (s) => s.split('').sort().join('');

  const out = [];
  // 角块：当前位置 i 上的块的家在 home（即用户做 alg 后会从 i 飞到 home）
  for (let i = 0; i < 4; i++) {
    const key = sort(cornerCells[i].map(ch).join(''));
    const home = cornerKey.indexOf(key);
    if (home >= 0 && home !== i) {
      out.push({ kind: 'corner', from: i, to: home });
    }
  }
  for (let i = 0; i < 4; i++) {
    const key = sort(edgeCells[i].map(ch).join(''));
    const home = edgeKey.indexOf(key);
    if (home >= 0 && home !== i) {
      out.push({ kind: 'edge', from: i, to: home });
    }
  }
  return out;
}

function refreshBrowser() {
  const setKey = practiceSetSel.value;
  const set = CFOP_CASES[setKey] || [];
  caseBrowser.innerHTML = set
    .map((cs, i) => {
      const fl = faceletForCase(cs.alg);
      const active = currentCase && currentCase.idx === i ? ' active' : '';
      // 「布置该题状态」用的打乱公式 = alg 的反向
      const setupMoves = invertSequence(cs.alg.split(/\s+/).filter(Boolean)).join(' ');
      return `<div class="case-card${active}" data-idx="${i}">
        ${renderTopThumbnail(fl, setKey)}
        <div class="label">${cs.name}</div>
        <div class="setup">打乱：${setupMoves}</div>
      </div>`;
    })
    .join('');
  caseBrowser.querySelectorAll('.case-card').forEach((el) => {
    el.addEventListener('click', () => {
      const idx = parseInt(el.dataset.idx, 10);
      loadCaseByIndex(idx);
    });
  });
}

function loadCaseByIndex(idx) {
  if (!cube.isIdle() || practiceDemoing) return;
  const cs = buildCase(idx);
  currentCase = cs;

  caseNameEl.textContent = cs.name;
  caseAlgEl.textContent = cs.alg;
  caseAlgEl.classList.remove('revealed');
  setPracticeStatus(`场景布置中…（${practiceSetSel.value}）`);
  refreshBrowser();

  state.reset();
  cube.reset();
  counter.reset();
  timer.reset();

  scrambling = true;
  const setup = expandDouble(invertSequence(cs.moves));
  for (const m of setup) {
    state.cube.move(m);
    cube.move(m, { duration: 120, silent: true });
  }
  cube.onAnimEnd = () => {
    scrambling = false;
    cube.onAnimEnd = null;
    state.history.length = 0;
    state.future.length = 0;
    counter.reset();
    timer.reset();
    setPracticeStatus('开始还原吧！还原成功后会自动提示完成。');
  };
}

function loadNextCase() {
  const cs = pickRandomCase();
  if (!cs) return;
  loadCaseByIndex(cs.idx);
}

function showAlg() {
  if (!currentCase) return;
  caseAlgEl.classList.add('revealed');
}

function demoCurrent() {
  if (!currentCase || practiceDemoing || !cube.isIdle()) return;
  practiceDemoing = true;
  showAlg();
  setPracticeStatus('演示中…（从当前题目状态开始还原）');

  const dur = getAnimDuration();
  const gap = Math.max(40, Math.floor(dur * 0.25));
  const expanded = expandDouble(currentCase.moves);
  let i = 0;
  const playNext = () => {
    if (i >= expanded.length) {
      practiceDemoing = false;
      cube.onAnimEnd = null;
      setPracticeStatus('演示完成。点「下一题」继续。');
      return;
    }
    const m = expanded[i++];
    state.cube.move(m);
    cube.move(m, { duration: dur, silent: true });
  };
  cube.onAnimEnd = () => setTimeout(playNext, gap);
  playNext();
}

function onPracticeSolved() {
  setPracticeStatus(`✅ 完成！  公式：${currentCase ? currentCase.alg : ''}`, true);
  caseAlgEl.classList.add('revealed');
}

function openPractice() {
  practiceActive = true;
  practicePanel.hidden = false;
  document.body.classList.add('practice-open');
  loadNextCase();
}

function closePractice() {
  practiceActive = false;
  practicePanel.hidden = true;
  document.body.classList.remove('practice-open');
}

btnPracticeOpen.addEventListener('click', () => {
  if (practicePanel.hidden) openPractice();
  else closePractice();
});
btnPracticeClose.addEventListener('click', closePractice);
btnPracticeNext.addEventListener('click', loadNextCase);
btnPracticeShow.addEventListener('click', showAlg);
btnPracticeDemo.addEventListener('click', demoCurrent);
practiceSetSel.addEventListener('change', () => {
  if (!caseBrowser.hidden) refreshBrowser();
  loadNextCase();
});
btnPracticeBrowse.addEventListener('click', () => {
  if (caseBrowser.hidden) {
    refreshBrowser();
    caseBrowser.hidden = false;
    btnPracticeBrowse.textContent = '收起题库';
  } else {
    caseBrowser.hidden = true;
    btnPracticeBrowse.textContent = '浏览题库';
  }
});


// Resize
window.addEventListener('resize', () => {
  renderer.setSize(wrap.clientWidth, wrap.clientHeight);
  camera.aspect = wrap.clientWidth / wrap.clientHeight;
  camera.updateProjectionMatrix();
});

// Render loop
function loop() {
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}
loop();
