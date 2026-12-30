import type { LevelDef } from './types.ts';

export const LEVEL_PENTHOUSE: LevelDef = {
  id: 6,
  name: 'THE EXECUTIVE CITADEL',
  subtitle: 'Sector 06 — High Command',
  bounds: { min: [-24, 0, -24], max: [24, 9, 24] },
  sunDir: [0.36, 0.85, -0.38],
  maxFireTokens: 3,
  playerSpawn: { pos: [0, 0, 20], yaw: 0 },
  playerWeapon: 'pistol',
  boxes: [
    // Main floor
    { min: [-24, -0.5, -24], max: [24, 0, 24], kind: 'floor', finish: 'concrete' },
    // Perimeter walls
    { min: [-24.6, 0, -24.6], max: [24.6, 8.5, -24], kind: 'wall', finish: 'white' },
    { min: [-24.6, 0, 24], max: [24.6, 8.5, 24.6], kind: 'wall', finish: 'white' },
    { min: [-24.6, 0, -24], max: [-24, 8.5, 24], kind: 'wall', finish: 'white' },
    { min: [24, 0, -24], max: [24.6, 8.5, 24], kind: 'wall', finish: 'white' },

    // Dark baseboard trim
    { min: [-24, 0, -24], max: [24, 0.22, -23.92], kind: 'trim', finish: 'dark' },
    { min: [-24, 0, 23.92], max: [24, 0.22, 24], kind: 'trim', finish: 'dark' },

    // Armory display table right in front of player spawn (AK-47, RPG-7, Katana)
    { min: [-3.2, 0, 15.8], max: [3.2, 0.92, 17.0], kind: 'cover', finish: 'concrete' },
    { min: [-3.25, 0.88, 15.75], max: [3.25, 0.94, 17.05], kind: 'trim', finish: 'dark' },

    // Elevated north gallery (y = 3.1..3.4)
    { min: [-24, 3.1, -24], max: [24, 3.4, -17.5], kind: 'floor', finish: 'white' },
    // Elevated central mezzanine bridge (y = 3.1..3.4, generous 3.1m clearance underneath!)
    { min: [-6.0, 3.1, -17.5], max: [6.0, 3.4, 3.5], kind: 'floor', finish: 'white' },
    { min: [-6.05, 3.06, -17.5], max: [-5.95, 3.42, 3.5], kind: 'trim', finish: 'dark' },
    { min: [5.95, 3.06, -17.5], max: [6.05, 3.42, 3.5], kind: 'trim', finish: 'dark' },
    // Support columns under mezzanine bridge & north gallery
    { min: [-5.8, 0, -16.8], max: [-4.8, 3.1, -15.8], kind: 'pillar', finish: 'white' },
    { min: [4.8, 0, -16.8], max: [5.8, 3.1, -15.8], kind: 'pillar', finish: 'white' },
    { min: [-5.8, 0, -6.5], max: [-4.8, 3.1, -5.5], kind: 'pillar', finish: 'white' },
    { min: [4.8, 0, -6.5], max: [5.8, 3.1, -5.5], kind: 'pillar', finish: 'white' },
    { min: [-5.8, 0, 2.2], max: [-4.8, 3.1, 3.2], kind: 'pillar', finish: 'white' },
    { min: [4.8, 0, 2.2], max: [5.8, 3.1, 3.2], kind: 'pillar', finish: 'white' },

    // Side wing glass bridge parapets
    { min: [-6.0, 3.4, -14.0], max: [-5.85, 4.5, -2.0], kind: 'glass', id: 'ph_br_g1' },
    { min: [5.85, 3.4, -14.0], max: [6.0, 4.5, -2.0], kind: 'glass', id: 'ph_br_g2' },
    { min: [-16.0, 3.4, -17.65], max: [-7.0, 4.5, -17.5], kind: 'glass', id: 'ph_ng1' },
    { min: [7.0, 3.4, -17.65], max: [16.0, 4.5, -17.5], kind: 'glass', id: 'ph_ng2' },

    // Cover monoliths on upper bridge & gallery
    { min: [-2.0, 3.4, -11.5], max: [2.0, 4.4, -10.5], kind: 'cover', finish: 'concrete' },
    { min: [-3.5, 3.4, -20.5], max: [-1.0, 4.4, -19.5], kind: 'cover', finish: 'concrete' },
    { min: [1.0, 3.4, -20.5], max: [3.5, 4.4, -19.5], kind: 'cover', finish: 'concrete' },

    // Ground-floor brutalist conference partitions & glass walls
    { min: [-16.0, 0, 4.0], max: [-12.0, 2.8, 5.2], kind: 'pillar', finish: 'white' },
    { min: [12.0, 0, 4.0], max: [16.0, 2.8, 5.2], kind: 'pillar', finish: 'white' },
    { min: [-11.8, 0, 4.52], max: [-7.5, 2.6, 4.68], kind: 'glass', id: 'ph_cg1' },
    { min: [7.5, 0, 4.52], max: [11.8, 2.6, 4.68], kind: 'glass', id: 'ph_cg2' },
    { min: [-14.0, 0, -8.5], max: [-10.0, 1.1, -7.2], kind: 'cover', finish: 'concrete' },
    { min: [10.0, 0, -8.5], max: [14.0, 1.1, -7.2], kind: 'cover', finish: 'concrete' },
    { min: [-2.5, 0, 9.5], max: [2.5, 1.05, 10.6], kind: 'cover', finish: 'concrete' },
    { min: [-15.0, 0, 12.0], max: [-13.0, 1.05, 14.0], kind: 'cover', finish: 'concrete' },
    { min: [13.0, 0, 12.0], max: [15.0, 1.05, 14.0], kind: 'cover', finish: 'concrete' },

    // Overhead skylight beams
    { min: [-24, 8.05, -14], max: [24, 8.5, -13.2], kind: 'beam', finish: 'white' },
    { min: [-24, 8.05, -4], max: [24, 8.5, -3.2], kind: 'beam', finish: 'white' },
    { min: [-24, 8.05, 6], max: [24, 8.5, 6.8], kind: 'beam', finish: 'white' },
    { min: [-24, 8.05, 16], max: [24, 8.5, 16.8], kind: 'beam', finish: 'white' },
  ],
  ramps: [
    // Twin grand ramps leading up onto the central mezzanine bridge (y = 0 -> 3.4)
    { min: [-5.6, 3.5], max: [-1.4, 13.5], y0: 3.4, y1: 0, axis: 'z' },
    { min: [1.4, 3.5], max: [5.6, 13.5], y0: 3.4, y1: 0, axis: 'z' },
    // Side ramps up to the north gallery (y = 0 -> 3.4)
    { min: [-24, -17.5], max: [-19.5, -5.5], y0: 3.4, y1: 0, axis: 'z' },
    { min: [19.5, -17.5], max: [24, -5.5], y0: 3.4, y1: 0, axis: 'z' },
  ],
  items: [
    // Weapons table directly in front of player spawn
    { type: 'ak47', pos: [-1.6, 1.18, 16.4] },
    { type: 'rpg', pos: [0.0, 1.22, 16.4] },
    { type: 'katana', pos: [1.8, 1.18, 16.4] },
    { type: 'bottle', pos: [-1.2, 1.32, 10.0] },
    { type: 'monitor', pos: [1.2, 1.36, 10.0] },
  ],
  enemies: [
    { pos: [-9.5, 0, 8.0], weapon: 'ak47', roleHint: 'flanker' },
    { pos: [9.5, 0, 8.0], weapon: 'shotgun', roleHint: 'pressurer' },
    { pos: [-11.5, 0, -2.5], weapon: 'smg', roleHint: 'flanker' },
    { pos: [11.5, 0, -2.5], weapon: 'pistol', roleHint: 'flanker' },
    { pos: [0.0, 0, -9.5], weapon: 'katana', roleHint: 'pressurer' },
    { pos: [-16.0, 0, -11.0], weapon: 'shotgun', roleHint: 'pressurer' },
    // Elevated mezzanine & north gallery command squad
    { pos: [0.0, 3.4, -7.5], weapon: 'ak47', roleHint: 'suppressor' },
    { pos: [-11.0, 3.4, -20.5], weapon: 'rpg', roleHint: 'suppressor' },
    { pos: [11.0, 3.4, -20.5], weapon: 'ak47', roleHint: 'suppressor' },
  ],
  reinforcements: {
    afterKills: 5,
    spawns: [
      { pos: [-21.0, 0, 8.0], weapon: 'ak47', roleHint: 'flanker' },
      { pos: [21.0, 0, 8.0], weapon: 'ak47', roleHint: 'flanker' },
      { pos: [0.0, 3.4, -21.5], weapon: 'rpg', roleHint: 'suppressor' },
      { pos: [15.5, 0, -12.0], weapon: 'katana', roleHint: 'pressurer' },
    ],
  },
};
