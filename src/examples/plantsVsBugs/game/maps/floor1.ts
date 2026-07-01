export type MapWaypoint = { x: number; y: number };

export interface MapLayout {
  worldW: number;
  worldH: number;
  tileSize: number;
  pathHalfWidth: number;
  slotSize: number;
  entrance: MapWaypoint;
  tower: MapWaypoint;
  waypoints: MapWaypoint[];
  plantSlots: MapWaypoint[];
  pathTiles: MapWaypoint[];
}

function computePathTiles(waypoints: MapWaypoint[], tileSize: number): MapWaypoint[] {
  const seen = new Set<string>();
  const tiles: MapWaypoint[] = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.sqrt(dx * dx + dy * dy);
    const steps = Math.ceil(len / (tileSize * 0.4));
    for (let j = 0; j <= steps; j++) {
      const t  = j / steps;
      const px = a.x + dx * t;
      const py = a.y + dy * t;
      const tx = Math.floor(px / tileSize) * tileSize + tileSize / 2;
      const ty = Math.floor(py / tileSize) * tileSize + tileSize / 2;
      const key = `${tx},${ty}`;
      if (!seen.has(key)) { seen.add(key); tiles.push({ x: tx, y: ty }); }
    }
  }
  return tiles;
}

const TILE_SIZE = 40;

const WAYPOINTS: MapWaypoint[] = [
  { x: 40,  y: 140 },
  { x: 800, y: 140 },
  { x: 800, y: 310 },
  { x: 160, y: 310 },
  { x: 160, y: 460 },
  { x: 920, y: 460 },
];

export const FLOOR_1_MAP: MapLayout = {
  worldW: 960,
  worldH: 600,
  tileSize: TILE_SIZE,
  pathHalfWidth: TILE_SIZE / 2,
  slotSize: 44,

  entrance: { x: 40, y: 140 },
  tower: { x: 920, y: 460 },

  waypoints: WAYPOINTS,
  pathTiles: computePathTiles(WAYPOINTS, TILE_SIZE),

  plantSlots: [
    // Above top segment (path y=140)
    { x: 200, y: 75 },
    { x: 340, y: 75 },
    { x: 490, y: 75 },
    { x: 640, y: 75 },
    // Below top segment
    { x: 200, y: 200 },
    { x: 340, y: 200 },
    { x: 490, y: 200 },
    // Left of right vertical (path x=800)
    { x: 715, y: 200 },
    { x: 715, y: 255 },
    // Above middle segment (path y=310)
    { x: 280, y: 255 },
    { x: 430, y: 255 },
    { x: 580, y: 255 },
    // Below middle segment
    { x: 300, y: 375 },
    { x: 450, y: 375 },
    // Right of left vertical (path x=160)
    { x: 230, y: 375 },
    { x: 230, y: 405 },
  ],
};
