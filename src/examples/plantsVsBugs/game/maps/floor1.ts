export type MapWaypoint = { x: number; y: number };

export interface MapLayout {
  worldW: number;
  worldH: number;
  tileSize: number;
  /** Grid dimensions */
  cols: number;
  rows: number;
  /** Left/top pixel offset where the grid starts (space for coord labels) */
  gridOffsetX: number;
  gridOffsetY: number;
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
  if (rangeTiles <= 0) return [];

  // Step 1: find anchor (nearest tile; highest path-index wins on equal distance)
  let minD = Infinity;
  let anchorIdx = 0;
  for (let i = 0; i < pathTiles.length; i++) {
    const dx = pathTiles[i].x - plantX;
    const dy = pathTiles[i].y - plantY;
    const d  = dx * dx + dy * dy;
    if (d < minD || (d === minD && i > anchorIdx)) { minD = d; anchorIdx = i; }
  }

  // Step 2: expand ±rangeTiles steps along the road (follows curves correctly)
  const start = Math.max(0, anchorIdx - rangeTiles);
  const end   = Math.min(pathTiles.length - 1, anchorIdx + rangeTiles);
  const indices: number[] = [];
  for (let i = start; i <= end; i++) indices.push(i);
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

const TS  = 60;   // tile size in world pixels
const OX  = 80;   // left margin: row-number labels + room for SPAWN indicator
const OXR = 80;   // right margin: room for TORRE indicator
const OY  = 30;   // top margin (space for column-letter labels)

// Helper: tile center by letter (A-M) + row (1-10, 1-indexed display)
function tc(col: string, row: number): MapWaypoint {
  const c = GRID_COLS.indexOf(col);
  const r = row - 1; // convert to 0-indexed
  return tileCenter(c, r, TS, OX, OY);
}

//
// S-SHAPED PATH  (display coordinates A-M, rows 1-10)
// Bugs entram pela margem esquerda (linha 1) e saem pela margem direita (linha 10).
//
//        A    B    C    D    E    F    G    H    I    J    K    L    M
//  1  [ENT] >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  vvv
//  2    V    V   [S]   V   [S]   V   [S]   V   [S]   V    V   [S]  vvv
//  3    V    V   [S]   V   [S]   V   [S]   V   [S]   V    V   [S]  vvv
//  4    V    V   [S]   V   [S]   V   [S]   V    V    V    V   [S]  vvv
//  5  <<<  <<<  <<<  <<<  <<<  <<<  <<<  <<<  <<<  <<<  <<<  <<<  vvv
//  6  vvv  [S]   V   [S]   V   [S]   V    V    V    V    V    V    V
//  7  vvv  [S]   V    V    V    V    V    V    V    V    V    V    V
//  8  vvv  [S]   V    V    V    V    V    V    V    V    V    V    V
//  9  vvv   V    V   [S]   V   [S]   V   [S]   V    V    V    V    V
// 10  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  [T]
//
// [ENT] = SPAWN na margem esquerda (fora do grid)
// [T]   = TORRE na margem direita  (fora do grid)
// [S] = slot de plantio  V = vazio  >>> / <<< / vvv = caminho

// First and last waypoints are OUTSIDE the grid (in the left/right margins).
// computePathTiles filters out-of-grid coords, so pathTiles remains grid-only.
const WAYPOINTS: MapWaypoint[] = [
  { x: OX / 2,                    y: OY + 0 * TS + TS / 2 }, // SPAWN (margem esq, linha 1)
  tc("A",  1),  // entrada no grid
  tc("M",  1),  // curva → vertical direita ↓
  tc("M",  5),  // curva → horizontal meio ←
  tc("A",  5),  // curva → vertical esquerda ↓
  tc("A", 10),  // curva → horizontal baixo →
  tc("M", 10),  // saída do grid
  { x: OX + 13 * TS + OXR / 2, y: OY + 9 * TS + TS / 2 }, // TORRE (margem dir, linha 10)
];

const PLANT_SLOTS: MapWaypoint[] = [
  // Abaixo do caminho superior (linhas 2-4), cols C/E/G/I
  tc("C", 2), tc("E", 2), tc("G", 2), tc("I", 2),
  tc("C", 3), tc("E", 3), tc("G", 3), tc("I", 3),
  tc("C", 4), tc("E", 4), tc("G", 4),
  // À esquerda do vertical direito (col L, linhas 2-4)
  tc("L", 2), tc("L", 3), tc("L", 4),
  // Abaixo do caminho do meio / à direita do vertical esquerdo (linhas 6-8)
  tc("B", 6), tc("D", 6), tc("F", 6),   // B6 é estratégico: entre linha 5 e vertical A
  tc("B", 7), tc("B", 8),
  // Acima do caminho inferior (linha 9)
  tc("D", 9), tc("F", 9), tc("H", 9),
];

export const FLOOR_1_MAP: MapLayout = {
  worldW: OX + 13 * TS + OXR,  // 80 + 780 + 80 = 940
  worldH: OY + 10 * TS,         // 30 + 600      = 630
  tileSize: TS,
  cols: 13,
  rows: 10,
  gridOffsetX: OX,
  gridOffsetY: OY,
  slotSize: 46,

  // Entrance/tower mirror WAYPOINTS[0] and WAYPOINTS[last] (outside the grid).
  entrance: { x: OX / 2,                    y: OY + 0 * TS + TS / 2 }, // linha 1, margem esq
  tower:    { x: OX + 13 * TS + OXR / 2, y: OY + 9 * TS + TS / 2 }, // linha 10, margem dir

  waypoints: WAYPOINTS,
  pathTiles: computePathTiles(WAYPOINTS, TS, OX, OY),
  plantSlots: PLANT_SLOTS,
};
