// CFOP 练习题库
// 公式记号支持：U/D/F/B/L/R（单层）、u/d/f/b/l/r（宽转）、M/E/S（中层）、x/y/z（整体），
// 后缀支持 ' 与 2。

import { RubiksCube } from './cube.js';
import { expandDouble } from './solver.js';

export const CFOP_CASES = {
  // 全 57 例 OLL（编号沿用速拧社区通行编号 1..57）
  OLL: [
    { name: 'OLL #1  Dot',                 alg: "R U2 R' U' R U R' U' R U' R'" },
    { name: 'OLL #2  Dot',                 alg: "F R U R' U' F' f R U R' U' f'" },
    { name: 'OLL #3  Dot',                 alg: "f R U R' U' f' U' F R U R' U' F'" },
    { name: 'OLL #4  Dot',                 alg: "f R U R' U' f' U F R U R' U' F'" },
    { name: 'OLL #5  Square',              alg: "l' U2 L U L' U l" },
    { name: 'OLL #6  Square',              alg: "r U2 R' U' R U' r'" },
    { name: 'OLL #7  Lightning',           alg: "r U R' U R U2 r'" },
    { name: 'OLL #8  Lightning',           alg: "l' U' L U' L' U2 l" },
    { name: 'OLL #9  Lightning',           alg: "R U R' U' R' F R2 U R' U' F'" },
    { name: 'OLL #10 Lightning',           alg: "R U R' U R' F R F' R U2 R'" },
    { name: 'OLL #11 Lightning',           alg: "r' R2 U R' U R U2 R' U M'" },
    { name: 'OLL #12 Lightning',           alg: "M' R' U' R U' R' U2 R U' R r'" },
    { name: 'OLL #13 Knight',              alg: "F U R U' R2 F' R U R U' R'" },
    { name: 'OLL #14 Knight',              alg: "R' F R U R' F' R F U' F'" },
    { name: 'OLL #15 Knight',              alg: "l' U' l L' U' L U l' U l" },
    { name: 'OLL #16 Knight',              alg: "r U r' R U R' U' r U' r'" },
    { name: 'OLL #17 Cross',               alg: "R U R' U R' F R F' U2 R' F R F'" },
    { name: 'OLL #18 Cross',               alg: "r U R' U R U2 r2 U' R U' R' U2 r" },
    { name: 'OLL #19 Cross',               alg: "M U R U R' U' M' R' F R F'" },
    { name: 'OLL #20 Cross',               alg: "M U R U R' U' M2 U R U' r'" },
    { name: 'OLL #21 H',                   alg: "R U R' U R U' R' U R U2 R'" },
    { name: 'OLL #22 Pi',                  alg: "R U2 R2 U' R2 U' R2 U2 R" },
    { name: 'OLL #23 Headlights (U)',      alg: "R2 D R' U2 R D' R' U2 R'" },
    { name: 'OLL #24 Chameleon (T)',       alg: "r U R' U' r' F R F'" },
    { name: 'OLL #25 Bowtie',              alg: "F' r U R' U' r' F R" },
    { name: 'OLL #26 Anti-Sune',           alg: "R U2 R' U' R U' R'" },
    { name: 'OLL #27 Sune',                alg: "R U R' U R U2 R'" },
    { name: 'OLL #28 Awkward',             alg: "r U R' U' r' R U R U' R'" },
    { name: 'OLL #29 Awkward',             alg: "R U R' U' R U' R' F' U' F R U R'" },
    { name: 'OLL #30 Awkward',             alg: "F R' F R2 U' R' U' R U R' F2" },
    { name: 'OLL #31 P',                   alg: "R' U' F U R U' R' F' R" },
    { name: 'OLL #32 P',                   alg: "S R U R' U' R' F R f'" },
    { name: 'OLL #33 T',                   alg: "R U R' U' R' F R F'" },
    { name: 'OLL #34 C',                   alg: "R U R2 U' R' F R U R U' F'" },
    { name: 'OLL #35 Fish',                alg: "R U2 R2 F R F' R U2 R'" },
    { name: 'OLL #36 W',                   alg: "L' U' L U' L' U L U L F' L' F" },
    { name: 'OLL #37 Fish',                alg: "F R U' R' U' R U R' F'" },
    { name: 'OLL #38 W',                   alg: "R U R' U R U' R' U' R' F R F'" },
    { name: 'OLL #39 BLBL',                alg: "L F' L' U' L U F U' L'" },
    { name: 'OLL #40 BLBL',                alg: "R' F R U R' U' F' U R" },
    { name: 'OLL #41 Awkward',             alg: "R U R' U R U2 R' F R U R' U' F'" },
    { name: 'OLL #42 Awkward',             alg: "R' U' R U' R' U2 R F R U R' U' F'" },
    { name: 'OLL #43 P',                   alg: "f' L' U' L U f" },
    { name: 'OLL #44 P',                   alg: "f R U R' U' f'" },
    { name: 'OLL #45 T',                   alg: "F R U R' U' F'" },
    { name: 'OLL #46 C',                   alg: "R' U' R' F R F' U R" },
    { name: 'OLL #47 BLBL',                alg: "F' L' U' L U L' U' L U F" },
    { name: 'OLL #48 BLBL',                alg: "F R U R' U' R U R' U' F'" },
    { name: 'OLL #49 BLBL',                alg: "r U' r2 U r2 U r2 U' r" },
    { name: 'OLL #50 BLBL',                alg: "r' U r2 U' r2 U' r2 U r'" },
    { name: 'OLL #51 I',                   alg: "f R U R' U' R U R' U' f'" },
    { name: 'OLL #52 I',                   alg: "R U R' U R U' B U' B' R'" },
    { name: 'OLL #53 L',                   alg: "l' U2 L U L' U' L U L' U l" },
    { name: 'OLL #54 L',                   alg: "r U2 R' U' R U R' U' R U' r'" },
    { name: 'OLL #55 I',                   alg: "R' F R U R U' R2 F' R2 U' R' U R U R'" },
    { name: 'OLL #56 I',                   alg: "r U r' U R U' R' U R U' R' r U' r'" },
    { name: 'OLL #57 H',                   alg: "R U R' U' M' U R U' r'" },
  ],
  // 全 21 例 PLL（统一改写为单层公式，避免 x/y/z 整体旋转影响缩略图视角）
  PLL: [
    { name: 'PLL Aa',  alg: "R' F R' B2 R F' R' B2 R2" },
    { name: 'PLL Ab',  alg: "R B' R F2 R' B R F2 R2" },
    { name: 'PLL E',   alg: "R B' R' F R B R' F' R B R' F R B' R' F'" },
    { name: 'PLL F',   alg: "R' U' F' R U R' U' R' F R2 U' R' U' R U R' U R" },
    { name: 'PLL Ga',  alg: "R2 U R' U R' U' R U' R2 U' D R' U R D'" },
    { name: 'PLL Gb',  alg: "R' U' R U D' R2 U R' U R U' R U' R2 D" },
    { name: 'PLL Gc',  alg: "R2 U' R U' R U R' U R2 U D' R U' R' D" },
    { name: 'PLL Gd',  alg: "R U R' U' D R2 U' R U' R' U R' U R2 D'" },
    { name: 'PLL H',   alg: "M2 U M2 U2 M2 U M2" },
    { name: 'PLL Ja',  alg: "L' U' L F L' U' L U L F' L2 U L" },
    { name: 'PLL Jb',  alg: "R U R' F' R U R' U' R' F R2 U' R'" },
    { name: 'PLL Na',  alg: "R U R' U R U R' F' R U R' U' R' F R2 U' R' U2 R U' R'" },
    { name: 'PLL Nb',  alg: "R' U R U' R' F' U' F R U R' F R' F' R U' R" },
    { name: 'PLL Ra',  alg: "R U R' F' R U2 R' U2 R' F R U R U2 R'" },
    { name: 'PLL Rb',  alg: "R' U2 R U2 R' F R U R' U' R' F' R2" },
    { name: 'PLL T',   alg: "R U R' U' R' F R2 U' R' U' R U R' F'" },
    { name: 'PLL Ua',  alg: "R U' R U R U R U' R' U' R2" },
    { name: 'PLL Ub',  alg: "R2 U R U R' U' R' U' R' U R'" },
    { name: 'PLL V',   alg: "R' U R' U' B' R' B2 U' B' U B' R B R" },
    { name: 'PLL Y',   alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'" },
    { name: 'PLL Z',   alg: "M2 U M2 U M' U2 M2 U2 M' U2" },
  ],
};

/** 反转一段公式（用于把魔方布置成目标场景：apply inverse(alg) → 用户做 alg → 复原）。 */
export function invertMoveToken(token) {
  if (token.endsWith('2')) return token;
  if (token.endsWith("'")) return token.slice(0, -1);
  return token + "'";
}

export function invertSequence(tokens) {
  return tokens.slice().reverse().map(invertMoveToken);
}

/**
 * 计算「把魔方反向应用 alg 后」的 facelet 串（cubejs URFDLB，54 字符）。
 * 用于绘制题目缩略图。这里直接复用前端 3D 的 cube.js 来执行动作，确保
 * M/E/S、宽转、整体旋转等 token 的方向与渲染层完全一致（cubejs 库对
 * M/r/l 等 token 的方向约定与社区/渲染层不同，会导致 H/Z 等 perm 状态错算）。
 */
export function faceletForCase(alg) {
  const tokens = alg.split(/\s+/).filter(Boolean);
  const invTokens = invertSequence(tokens);
  // applyInstant 不支持 "X2" 这种带 2 后缀的步法，先展开成两步
  const expanded = expandDouble(invTokens);
  const cube = new RubiksCube();
  for (const m of expanded) cube.applyInstant(m);
  return cube.getFacelet();
}

