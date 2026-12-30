import type { LevelDef } from './types.ts';

export const LEVEL_ROOFTOP: LevelDef = {
  id: 4,
  name: 'SKYLINE HELIPAD',
  subtitle: 'Sector 04 — Upper Deck',
  bounds: { min: [-22, 0, -22], max: [22, 9, 22] },
  sunDir: [0.48, 0.78, 0.4],
  maxFireTokens: 3,
  playerSpawn: { pos: [0, 0, 18], yaw: 0 },
  playerWeapon: 'ak47',
  boxes: [
    // Main roof deck
    { min: [-22, -0.5, -22], max: [22, 0, 22], kind: 'floor', finish: 'concrete' },
    // Low architectural parapet walls
    { min: [-22.6, 0, -22.6], max: [22.6, 1.8, -22], kind: 'wall', finish: 'white' },
    { min: [-22.6, 0, 22], max: [22.6, 1.8, 22.6], kind: 'wall', finish: 'white' },
    { min: [-22.6, 0, -22], max: [-22, 1.8, 22], kind: 'wall', finish: 'white' },
    { min: [22, 0, -22], max: [22.6, 1.8, 22], kind: 'wall', finish: 'white' },
    // Glass windscreens atop perimeter parapets
    { min: [-20, 1.8, -22.2], max: [20, 3.2, -22.05], kind: 'glass', id: 'rf_g1' },
    { min: [-22.2, 1.8, -14], max: [-22.05, 3.2, 14], kind: 'glass', id: 'rf_g2' },
    { min: [22.05, 1.8, -14], max: [22.2, 3.2, 14], kind: 'glass', id: 'rf_g3' },

    // Raised central helipad platform (1.2m high)
    { min: [-6.5, 0, -6.5], max: [6.5, 1.2, 6.5], kind: 'floor', finish: 'white' },
    { min: [-6.55, 1.15, -6.55], max: [6.55, 1.22, -6.45], kind: 'trim', finish: 'dark' },
    { min: [-6.55, 1.15, 6.45], max: [6.55, 1.22, 6.55], kind: 'trim', finish: 'dark' },
    { min: [-6.55, 1.15, -6.5], max: [-6.45, 1.22, 6.5], kind: 'trim', finish: 'dark' },
    { min: [6.45, 1.15, -6.5], max: [6.55, 1.22, 6.5], kind: 'trim', finish: 'dark' },
    // Low tactical cover blocks around helipad rim
    { min: [-4.5, 1.2, -5.8], max: [-1.5, 2.15, -5.0], kind: 'cover', finish: 'concrete' },
    { min: [1.5, 1.2, 5.0], max: [4.5, 2.15, 5.8], kind: 'cover', finish: 'concrete' },
    { min: [-5.8, 1.2, 1.5], max: [-5.0, 2.15, 4.5], kind: 'cover', finish: 'concrete' },
    { min: [5.0, 1.2, -4.5], max: [5.8, 2.15, -1.5], kind: 'cover', finish: 'concrete' },

    // North control catwalk (y = 3.1..3.4) spanning full width to form seamless landings for both ramps
    { min: [-22, 3.1, -22], max: [22, 3.4, -17.5], kind: 'floor', finish: 'white' },
    { min: [-12, 0, -18.2], max: [-11, 3.1, -17.4], kind: 'pillar', finish: 'white' },
    { min: [-0.5, 0, -18.2], max: [0.5, 3.1, -17.4], kind: 'pillar', finish: 'white' },
    { min: [11, 0, -18.2], max: [12, 3.1, -17.4], kind: 'pillar', finish: 'white' },
    { min: [-8, 3.4, -17.65], max: [-2, 4.5, -17.5], kind: 'glass', id: 'rf_cat_g1' },
    { min: [2, 3.4, -17.65], max: [8, 4.5, -17.5], kind: 'glass', id: 'rf_cat_g2' },

    // Rooftop HVAC units (full & half cover around deck perimeter)
    { min: [-16.5, 0, 8.0], max: [-12.5, 2.4, 11.2], kind: 'pillar', finish: 'white' },
    { min: [12.5, 0, 8.0], max: [16.5, 2.4, 11.2], kind: 'pillar', finish: 'white' },
    { min: [-16.5, 0, -8.5], max: [-13.0, 2.3, -5.5], kind: 'pillar', finish: 'white' },
    { min: [13.0, 0, -8.5], max: [16.5, 2.3, -5.5], kind: 'pillar', finish: 'white' },
    { min: [-3.0, 0, 13.8], max: [3.0, 1.0, 14.8], kind: 'cover', finish: 'concrete' },
    { min: [-11.5, 0, -1.5], max: [-9.8, 1.05, 1.5], kind: 'cover', finish: 'concrete' },
    { min: [9.8, 0, -1.5], max: [11.5, 1.05, 1.5], kind: 'cover', finish: 'concrete' },
    // South-west & south-east flanking cover blocks so flankers can pinch across wide deck angles
    { min: [-16.0, 0, 15.8], max: [-12.5, 1.05, 17.0], kind: 'cover', finish: 'concrete' },
    { min: [12.5, 0, 15.8], max: [16.0, 1.05, 17.0], kind: 'cover', finish: 'concrete' },
    { min: [-19.2, 0, 11.5], max: [-18.0, 1.05, 14.5], kind: 'cover', finish: 'concrete' },
    { min: [18.0, 0, 11.5], max: [19.2, 1.05, 14.5], kind: 'cover', finish: 'concrete' },

    // Subtle overhead steel frame beam accents
    { min: [-18, 7.6, -18], max: [18, 8.0, -17.2], kind: 'beam', finish: 'white' },
    { min: [-18, 7.6, 17.2], max: [18, 8.0, 18], kind: 'beam', finish: 'white' },
  ],
  ramps: [
    // 4 ramps onto central 1.2m helipad
    { min: [-2.2, 6.5], max: [2.2, 10.5], y0: 1.2, y1: 0, axis: 'z' },
    { min: [-2.2, -10.5], max: [2.2, -6.5], y0: 0, y1: 1.2, axis: 'z' },
    { min: [-10.5, -2.2], max: [-6.5, 2.2], y0: 0, y1: 1.2, axis: 'x' },
    { min: [6.5, -2.2], max: [10.5, 2.2], y0: 1.2, y1: 0, axis: 'x' },
    // West ramp up to the north 3.4m control catwalk
    { min: [-22, -17.5], max: [-18, -5.5], y0: 3.4, y1: 0, axis: 'z' },
    // East ramp up to the north 3.4m control catwalk
    { min: [18, -17.5], max: [22, -5.5], y0: 3.4, y1: 0, axis: 'z' },
  ],
  items: [
    { type: 'rpg', pos: [0.0, 1.45, 0.0] },
    { type: 'shotgun', pos: [-10.6, 1.28, 0.0] },
    { type: 'katana', pos: [10.6, 1.28, 0.0] },
    { type: 'bottle', pos: [-1.5, 1.24, 14.3] },
    { type: 'monitor', pos: [1.6, 1.3, 14.3] },
  ],
  enemies: [
    { pos: [0.0, 1.2, -2.0], weapon: 'ak47', roleHint: 'suppressor' },
    { pos: [-10.0, 0, -4.0], weapon: 'pistol', roleHint: 'flanker' },
    { pos: [10.0, 0, -4.0], weapon: 'smg', roleHint: 'flanker' },
    { pos: [-14.0, 0, 5.0], weapon: 'shotgun', roleHint: 'pressurer' },
    { pos: [14.0, 0, 5.0], weapon: null, roleHint: 'pressurer' },
    // Catwalk RPG & rifle suppressors
    { pos: [-6.0, 3.4, -19.5], weapon: 'rpg', roleHint: 'suppressor' },
    { pos: [7.0, 3.4, -19.5], weapon: 'ak47', roleHint: 'suppressor' },
  ],
  reinforcements: {
    afterKills: 4,
    spawns: [
      { pos: [-16.0, 0, -14.0], weapon: 'ak47', roleHint: 'flanker' },
      { pos: [16.0, 0, -14.0], weapon: 'shotgun', roleHint: 'pressurer' },
      { pos: [0.0, 3.4, -20.0], weapon: 'rpg', roleHint: 'suppressor' },
    ],
  },
};
