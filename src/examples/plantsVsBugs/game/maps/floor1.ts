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
// Z-SHAPED PATH  (display A-M × 1-10)
// Curvas em colunas INTERIORES (J e D) — não nas bordas.
// Cada trecho reto tem slots nos DOIS lados; curvas também.
//
//      A    B    C    D    E    F    G    H    I    J    K    L    M
//  1  [S]   V    V    V    V    V   [S]   V    V    V    V    V    V
//  2  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  vvv   V    V    V
//  3   V   [S]   V    V   [S]   V    V    V   [S]  vvv  [S]   V    V
//  4   V    V    V    V    V    V    V    V   [S]  vvv  [S]   V    V
//  5   V    V    V   <<<  <<<  <<<  <<<  <<<  <<<  vvv   V    V    V
//  6   V    V   [S]  vvv  [S]   V   [S]   V    V    V    V    V    V
//  7   V    V   [S]  vvv  [S]   V    V    V    V    V    V    V    V
//  8   V    V    V   vvv   V    V   [S]   V    V    V    V    V    V
//  9   V    V    V   >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>
// 10   V    V    V    V    V   [S]   V    V    V   [S]   V    V    V
//
// [INÍCIO] = margem esquerda (linha 2)   [BASE] = margem direita (linha 9)
// [S] = slot  V = vazio  >>> / <<< / vvv = caminho (terra)
//
// Slots nos DOIS lados de cada trecho:
//   linha 2  → acima (linha 1) e abaixo (linha 3)
//   col J    → esquerda (col I) e direita (col K)  ← AMBOS OS LADOS
//   linha 5  → acima (linha 4) e abaixo (linha 6)
//   col D    → esquerda (col C) e direita (col E)  ← AMBOS OS LADOS
//   linha 9  → acima (linha 8) e abaixo (linha 10)

// First/last waypoints are in the left/right margins (outside the grid).
// computePathTiles filters out-of-grid coords → pathTiles stays grid-only.
const WAYPOINTS: MapWaypoint[] = [
  { x: OX / 2,                    y: GY + 1 * TS + TS / 2 }, // INÍCIO (margem esq, linha 2)
  tc("A",  2),  // entrada no grid — linha 2 →
  tc("J",  2),  // curva ↓ col J  (interior: slots em I e K dos dois lados)
  tc("J",  5),  // curva ← linha 5
  tc("D",  5),  // curva ↓ col D  (interior: slots em C e E dos dois lados)
  tc("D",  9),  // curva → linha 9
  tc("M",  9),  // saída do grid
  { x: OX + FW + OXR / 2, y: GY + 8 * TS + TS / 2 },        // BASE (margem dir, linha 9)
];

const PLANT_SLOTS: MapWaypoint[] = [
  // Linha 1 — acima do caminho da linha 2 (2 slots)
  tc("A", 1), tc("G", 1),
  // Linha 3 — abaixo do caminho da linha 2 (3 slots; I3 cobre canto I2↔J3)
  tc("B", 3), tc("E", 3), tc("I", 3),
  // Col I e col K — flanqueiam col J vertical nos DOIS lados (4 slots)
  tc("I", 4),                           // esq de J4 e acima de I5 (canto duplo)
  tc("K", 3), tc("K", 4),              // dir de J3 e J4
  // Linha 6 — abaixo do caminho da linha 5, AMBOS os lados do canto com col D (3 slots)
  tc("C", 6), tc("E", 6), tc("G", 6),  // C6 = esq de D6; E6 = dir de D6 e abaixo E5
  // Col C e col E — flanqueiam col D vertical nos DOIS lados (2 slots)
  tc("C", 7), tc("E", 7),
  // Linha 8 — acima do caminho da linha 9 (1 slot)
  tc("G", 8),
  // Linha 10 — abaixo do caminho da linha 9 (2 slots)
  tc("F", 10), tc("J", 10),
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
