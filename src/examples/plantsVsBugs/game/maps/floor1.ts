export type MapWaypoint = { x: number; y: number };

export interface MapLayout {
  worldW: number;
  worldH: number;
  tileSize: number;
  /** Grid dimensions */
  cols: number;
  rows: number;
  /** Pixel offset where grid tiles start (inside the dark frame) */
  gridOffsetX: number;
  gridOffsetY: number;
  /** Dark moldura that wraps the grid + sell-button area */
  frameX: number;
  frameY: number;
  frameW: number;
  frameH: number;
  slotSize: number;
  entrance: MapWaypoint;
  tower: MapWaypoint;
  waypoints: MapWaypoint[];
  plantSlots: MapWaypoint[];
  pathTiles: MapWaypoint[];
}

// ── Coordinate helpers (shared with scene) ──────────────────────────────────

export const GRID_COLS = "ABCDEFGHIJKLM"; // 13 columns
export const GRID_ROWS = 10;

/** Convert 0-indexed (col, row) to world-pixel center of that tile */
export function tileCenter(
  col: number, row: number,
  tileSize: number, offsetX: number, offsetY: number,
): MapWaypoint {
  return {
    x: offsetX + col * tileSize + tileSize / 2,
    y: offsetY + row * tileSize + tileSize / 2,
  };
}

// ── Range helpers ───────────────────────────────────────────────────────────

/**
 * Returns the indices (into pathTiles) covered by a plant at (plantX, plantY) with
 * the given rangeTiles.
 *
 * Algorithm:
 *  1. Find the ANCHOR: path tile with the smallest Euclidean distance to the plant.
 *     On a tie, the tile with the HIGHER index wins (closer to the tower).
 *  2. Walk ±rangeTiles steps from the anchor along the ordered pathTiles array.
 *
 * Walking the array — not sorting by Euclidean proximity — guarantees that curves
 * and corners are always included because we follow road order, not pixel distance.
 */
export function computeCoveredTileIndices(
  plantX: number,
  plantY: number,
  rangeTiles: number,
  pathTiles: MapWaypoint[],
): number[] {
  if (rangeTiles <= 0 || pathTiles.length === 0) return [];

  // Step 1: find anchor — nearest path tile; highest index wins on equal distance
  let minD = Infinity;
  let anchorIdx = 0;
  for (let i = 0; i < pathTiles.length; i++) {
    const dx = pathTiles[i].x - plantX;
    const dy = pathTiles[i].y - plantY;
    const d  = dx * dx + dy * dy;
    if (d < minD || (d === minD && i > anchorIdx)) { minD = d; anchorIdx = i; }
  }

  // Step 2: select a window of exactly `rangeTiles` tiles in path order.
  //   Centered on anchor (floor(rangeTiles/2) tiles before it).
  //   Window clamps at array boundaries without exceeding rangeTiles total.
  //   Works for any path shape — follows road order, never skips corners.
  const half   = Math.floor(rangeTiles / 2);
  const rawSt  = anchorIdx - half;
  const start  = Math.max(0, rawSt);
  const end    = Math.min(pathTiles.length - 1, start + rangeTiles - 1);
  // If end was clamped, shift start back to preserve the full count
  const adjSt  = Math.max(0, end - rangeTiles + 1);

  const indices: number[] = [];
  for (let i = adjSt; i <= end; i++) indices.push(i);
  return indices;
}

/** Returns the index of the path tile nearest to (wx, wy). */
export function nearestPathTileIdx(wx: number, wy: number, pathTiles: MapWaypoint[]): number {
  let minD = Infinity;
  let best = 0;
  for (let i = 0; i < pathTiles.length; i++) {
    const dx = pathTiles[i].x - wx;
    const dy = pathTiles[i].y - wy;
    const d  = dx * dx + dy * dy;
    if (d < minD) { minD = d; best = i; }
  }
  return best;
}

// ── Path tile generation ────────────────────────────────────────────────────

function computePathTiles(
  waypoints: MapWaypoint[],
  tileSize: number,
  offsetX: number,
  offsetY: number,
): MapWaypoint[] {
  const seen  = new Set<string>();
  const tiles: MapWaypoint[] = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const dx  = b.x - a.x;
    const dy  = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.ceil(len / (tileSize * 0.4));
    for (let j = 0; j <= steps; j++) {
      const t  = j / steps;
      const px = a.x + dx * t;
      const py = a.y + dy * t;
      // Snap to grid
      const col = Math.floor((px - offsetX) / tileSize);
      const row = Math.floor((py - offsetY) / tileSize);
      if (col < 0 || col >= 13 || row < 0 || row >= 10) continue;
      const cx  = offsetX + col * tileSize + tileSize / 2;
      const cy  = offsetY + row * tileSize + tileSize / 2;
      const key = `${col},${row}`;
      if (!seen.has(key)) { seen.add(key); tiles.push({ x: cx, y: cy }); }
    }
  }
  return tiles;
}

// ── Map definition ──────────────────────────────────────────────────────────

const TS        = 54;   // tile size (px) — reduced from 60 to compensate for frame overhead
const OX        = 80;   // left margin  — INÍCIO indicator + row labels
const OXR       = 80;   // right margin — BASE indicator
const OY        = 30;   // top margin   — column-letter labels (DEV mode)
const FP        = 10;   // frame inner padding (moldura edge → first grid tile)
const SELL_AREA = 42;   // height below grid, inside frame, for the sell button

const GX = OX + FP;     // 90  — grid pixel origin X
const GY = OY + FP;     // 40  — grid pixel origin Y

const FW = 2 * FP + 13 * TS;           // 722 — frame width
const FH = FP + 10 * TS + SELL_AREA;   // 592 — frame height

// Helper: tile center by letter (A-M) + row (1-10, 1-indexed display)
function tc(col: string, row: number): MapWaypoint {
  const c = GRID_COLS.indexOf(col);
  const r = row - 1; // convert to 0-indexed
  return tileCenter(c, r, TS, GX, GY);
}

//
// S-SHAPED PATH  (display A-M × 1-10)
// Caminho vai até a PENÚLTIMA coluna de cada lado (L à direita, B à esquerda).
// Colunas das bordas (M e A) ficam livres → slots dos DOIS lados nos verticais.
// Primeiros 4 tiles (A2-D2) e últimos 5 tiles (I9-M9) = zonas sem slots.
//
//      A    B    C    D    E    F    G    H    I    J    K    L    M
//  1   V    V    V    V   [S]   V    V   [S]   V    V    V    V    V
//  2  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  vvv   V
//  3   V    V    V    V    V   [S]   V    V    V   [S]  [S]  vvv   V
//  4   V    V    V    V    V    V    V    V    V    V    V   vvv  [S]
//  5   V    V    V    V    V    V   [S]   V    V    V   [S]  vvv   V
//  6   V   <<<  <<<  <<<  <<<  <<<  <<<  <<<  <<<  <<<  <<<  vvv   V
//  7  [S]  vvv   V    V   [S]   V    V    V   [S]   V    V    V    V
//  8   V   vvv  [S]  [S]   V    V    V   [S]   V    V    V    V    V
//  9   V   >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>   V    V    V    V
// 10   V   [S]   V    V    V   [S]   V    V    V    V    V    V    V
//
// [INÍCIO] = margem esquerda (linha 2)   [BASE] = margem direita (linha 9)
// [S] = slot  V = vazio  >>> / <<< / vvv = caminho (terra)
//
// Slots nos DOIS lados de cada trecho vertical:
//   col L (rows 3-6) → esq col K  + dir col M  ← AMBOS OS LADOS
//   col B (rows 6-9) → esq col A  + dir col C  ← AMBOS OS LADOS (col A = borda, livre!)
// Slots nos DOIS lados dos horizontais:
//   linha 2 → acima linha 1, abaixo linha 3
//   linha 6 → acima linha 5, abaixo linha 7
//   linha 9 → acima linha 8, abaixo linha 10

// First/last waypoints are in the left/right margins (outside the grid).
// computePathTiles filters out-of-grid coords → pathTiles stays grid-only.
const WAYPOINTS: MapWaypoint[] = [
  { x: OX / 2,                    y: GY + 1 * TS + TS / 2 }, // INÍCIO (margem esq, linha 2)
  tc("A",  2),  // entrada → linha 2 até penúltima col direita (L)
  tc("L",  2),  // curva ↓ col L  (col M fica livre = slots à direita!)
  tc("L",  6),  // curva ← linha 6
  tc("B",  6),  // curva ↓ col B  (col A fica livre = slots à esquerda!)
  tc("B",  9),  // curva → linha 9
  tc("M",  9),  // saída do grid
  { x: OX + FW + OXR / 2, y: GY + 8 * TS + TS / 2 },        // BASE (margem dir, linha 9)
];

const PLANT_SLOTS: MapWaypoint[] = [
  // Linha 2 (→) — alternando acima↑/abaixo↓ por coluna (sem slots nos 4 tiles iniciais A-D)
  tc("E", 1),  // ↑ acima E2
  tc("F", 3),  // ↓ abaixo F2  ← alterna
  tc("H", 1),  // ↑ acima H2   ← alterna
  tc("J", 3),  // ↓ abaixo J2  ← alterna
  // Col L (↓) — alternando esq←/dir→ por linha
  tc("K", 3),  // ← esq de L3  (K3 cobre canto K2↔L3)
  tc("M", 4),  // → dir de L4  ← alterna
  tc("K", 5),  // ← esq de L5  ← alterna  (K5 cobre também canto K6↔L5)
  // Linha 6 (←) — alternando acima↑/abaixo↓ seguindo o K5 já acima de K6
  tc("I", 7),  // ↓ abaixo I6  ← alterna de K5↑
  tc("G", 5),  // ↑ acima G6   ← alterna
  tc("E", 7),  // ↓ abaixo E6  ← alterna
  // Col B (↓) — alternando esq←/dir→ por linha
  tc("A", 7),  // ← esq de B7  (col A = borda, liberada pois caminho em B)
  tc("C", 8),  // → dir de B8  ← alterna
  // Linha 9 (→) — alternando abaixo↓/acima↑ (sem slots nos 5 tiles finais I-M)
  tc("B", 10), // ↓ abaixo B9  (canto col B ↔ linha 9)
  tc("D", 8),  // ↑ acima D9   ← alterna
  tc("F", 10), // ↓ abaixo F9  ← alterna
  tc("H", 8),  // ↑ acima H9   ← alterna
];

export const FLOOR_1_MAP: MapLayout = {
  worldW: OX + FW + OXR,   // 80 + 722 + 80 = 882
  worldH: OY + FH,           // 30 + 592      = 622
  tileSize: TS,
  cols: 13,
  rows: 10,
  gridOffsetX: GX,            // 90
  gridOffsetY: GY,            // 40
  frameX: OX,                 // 80 — dark moldura left edge
  frameY: OY,                 // 30 — dark moldura top edge
  frameW: FW,                 // 722
  frameH: FH,                 // 592
  slotSize: 40,

  entrance: WAYPOINTS[0],
  tower:    WAYPOINTS[WAYPOINTS.length - 1],

  waypoints: WAYPOINTS,
  pathTiles: computePathTiles(WAYPOINTS, TS, GX, GY),
  plantSlots: PLANT_SLOTS,
};
