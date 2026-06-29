export type MapWaypoint = { x: number; y: number };

export interface MapLayout {
  worldW: number;
  worldH: number;
  pathHalfWidth: number;
  slotSize: number;
  entrance: MapWaypoint;
  tower: MapWaypoint;
  /** Centerline points the path follows — bugs walk from index 0 to the last. */
  waypoints: MapWaypoint[];
  /** 16 positions where the player can place plants. */
  plantSlots: MapWaypoint[];
}

export const FLOOR_1_MAP: MapLayout = {
  worldW: 960,
  worldH: 600,
  pathHalfWidth: 25,
  slotSize: 44,

  entrance: { x: 40, y: 140 },
  tower: { x: 920, y: 460 },

  // S-shaped path: right → down → left → down → right
  waypoints: [
    { x: 40,  y: 140 },
    { x: 800, y: 140 },
    { x: 800, y: 310 },
    { x: 160, y: 310 },
    { x: 160, y: 460 },
    { x: 920, y: 460 },
  ],

  plantSlots: [
    // Above top segment (path y=140, top edge y=115)
    { x: 200, y: 75 },
    { x: 340, y: 75 },
    { x: 490, y: 75 },
    { x: 640, y: 75 },
    // Below top segment (path bottom edge y=165)
    { x: 200, y: 200 },
    { x: 340, y: 200 },
    { x: 490, y: 200 },
    // Left of right vertical (path x=800, left edge x=775)
    { x: 715, y: 200 },
    { x: 715, y: 255 },
    // Above middle segment (path y=310, top edge y=285)
    { x: 280, y: 255 },
    { x: 430, y: 255 },
    { x: 580, y: 255 },
    // Below middle segment (path bottom edge y=335)
    { x: 300, y: 375 },
    { x: 450, y: 375 },
    // Right of left vertical (path x=160, right edge x=185)
    { x: 230, y: 375 },
    { x: 230, y: 405 },
  ],
};
