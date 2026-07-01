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
//
//      A    B    C    D    E    F    G    H    I    J    K    L    M
//  1   ·    ·    ·    ·    ·    ·    ·    ·    ·    ·    ·    ·    ·
//  2   ·    ·   [S]   ·   [S]   ·   [S]   ·   [S]   ·    ·    ·    ·
//  3  ENT  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>   ·
//  4   ·    ·   [S]   ·   [S]   ·   [S]   ·    ·    ·    ·   vvv   ·
//  5   ·    ·    ·    ·    ·    ·    ·    ·    ·    ·   [S]  vvv   ·
//  6   ·    ·    ·   [S]   ·   [S]   ·   [S]   ·    ·   [S]  vvv   ·
//  7   ·   <<<  <<<  <<<  <<<  <<<  <<<  <<<  <<<  <<<  <<<  <<<   ·
//  8   ·   vvv  [S]  [S]   ·   [S]   ·   [S]   ·    ·    ·    ·    ·
//  9   ·   vvv  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  >>>  [T]
// 10   ·    ·    ·    ·    ·    ·    ·    ·    ·    ·    ·    ·    ·
//
// ENT = entrada dos bugs (borda esquerda)
// [S] = slot de plantio (grama)
// >>> / <<< / vvv = caminho (terra)
// [T] = TORRE

const WAYPOINTS: MapWaypoint[] = [
  tc("A", 3),  // entrada → canto superior esquerdo do caminho
  tc("L", 3),  // vira para baixo
  tc("L", 7),  // vira para esquerda
  tc("B", 7),  // vira para baixo
  tc("B", 9),  // vira para direita
  tc("M", 9),  // TORRE
];

const PLANT_SLOTS: MapWaypoint[] = [
  // Acima do caminho superior (linha 2)
  tc("C", 2), tc("E", 2), tc("G", 2), tc("I", 2),
  // Abaixo do caminho superior (linha 4)
  tc("C", 4), tc("E", 4), tc("G", 4),
  // À esquerda do vertical direito (col K, linhas 5-6)
  tc("K", 5), tc("K", 6),
  // Acima do caminho do meio (linha 6)
  tc("D", 6), tc("F", 6), tc("H", 6),
  // Abaixo do caminho do meio (linha 8)
  tc("C", 8), tc("D", 8), tc("F", 8), tc("H", 8),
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

  // Visual indicators — outside the 13×10 grid, in the left/right margins.
  // Gameplay: bugs spawn at waypoints[0] (A3) and reach the tower at waypoints[last] (M9).
  entrance: { x: OX / 2,                y: OY + 2 * TS + TS / 2 }, // center of left margin, row 3
  tower:    { x: OX + 13 * TS + OXR / 2, y: OY + 8 * TS + TS / 2 }, // center of right margin, row 9

  waypoints: WAYPOINTS,
  pathTiles: computePathTiles(WAYPOINTS, TS, OX, OY),
  plantSlots: PLANT_SLOTS,
};
