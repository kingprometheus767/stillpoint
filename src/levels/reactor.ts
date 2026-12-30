import type { LevelDef } from './types.ts';

export const LEVEL_REACTOR: LevelDef = {
  id: 9,
  name: 'REACTOR VERTIGO',
  subtitle: 'Sector 09 — Vertical Cooling Tower',
  bounds: { min: [-23, 0, -23], max: [23, 12, 23] },
  sunDir: [0.35, 0.88, 0.32],
  maxFireTokens: 3,
  playerSpawn: { pos: [0, 0, 19], yaw: 0 },
  playerWeapon: null, // Unarmed start: grab katana, pistol, or bottle immediately!
  boxes: [
    // Main cooling tower basin (y = 0)
    { min: [-23, -0.5, -23], max: [23, 0, 23], kind: 'floor', finish: 'concrete' },
    // Tall brutalist perimeter walls
    { min: [-23.6, 0, -23.6], max: [23.6, 11.5, -23], kind: 'wall', finish: 'white' },
    { min: [-23.6, 0, 23], max: [23.6, 11.5, 23.6], kind: 'wall', finish: 'white' },
    { min: [-23.6, 0, -23], max: [-23, 11.5, 23], kind: 'wall', finish: 'white' },
    { min: [23, 0, -23], max: [23.6, 11.5, 23], kind: 'wall', finish: 'white' },

    // Towering central reactor core monolith
    { min: [-2.5, 0, -2.5], max: [2.5, 11.5, 2.5], kind: 'pillar', finish: 'white' },
    { min: [-2.6, 0, -2.6], max: [2.6, 0.55, 2.6], kind: 'trim', finish: 'dark' },
    { min: [-2.6, 5.2, -2.6], max: [2.6, 5.7, 2.6], kind: 'trim', finish: 'dark' },

    // Tier 2: East & West Turbine Galleries (y = 2.1..2.4)
    { min: [-23, 2.1, -9.0], max: [-16.5, 2.4, 10.0], kind: 'floor', finish: 'white' },
    { min: [16.5, 2.1, -9.0], max: [23, 2.4, 10.0], kind: 'floor', finish: 'white' },
    // Sleek concrete ramp stringer walls preventing sideways snags off South ramps
    { min: [-16.5, 0, 10.0], max: [-16.25, 2.8, 18.0], kind: 'wall', finish: 'concrete' },
    { min: [16.25, 0, 10.0], max: [16.5, 2.8, 18.0], kind: 'wall', finish: 'concrete' },
    { min: [-17.3, 0, -8.5], max: [-16.5, 2.1, -7.5], kind: 'pillar', finish: 'white' },
    { min: [-17.3, 0, 8.5], max: [-16.5, 2.1, 9.5], kind: 'pillar', finish: 'white' },
    { min: [16.5, 0, -8.5], max: [17.3, 2.1, -7.5], kind: 'pillar', finish: 'white' },
    { min: [16.5, 0, 8.5], max: [17.3, 2.1, 9.5], kind: 'pillar', finish: 'white' },

    // Tier 3: North Overwatch Deck (y = 4.5..4.8)
    { min: [-23, 4.5, -23], max: [23, 4.8, -17.0], kind: 'floor', finish: 'white' },
    { min: [-12.0, 0, -17.8], max: [-11.0, 4.5, -17.0], kind: 'pillar', finish: 'white' },
    { min: [-0.5, 0, -17.8], max: [0.5, 4.5, -17.0], kind: 'pillar', finish: 'white' },
    { min: [11.0, 0, -17.8], max: [12.0, 4.5, -17.0], kind: 'pillar', finish: 'white' },
    { min: [-9.0, 4.8, -17.16], max: [-3.0, 6.0, -17.0], kind: 'glass', id: 'rc_g1' },
    { min: [3.0, 4.8, -17.16], max: [9.0, 6.0, -17.0], kind: 'glass', id: 'rc_g2' },

    // Weapon console directly ahead of spawn
    { min: [-2.8, 0, 15.2], max: [2.8, 0.96, 16.4], kind: 'cover', finish: 'concrete' },
    { min: [-2.86, 0.9, 15.15], max: [2.86, 0.98, 16.45], kind: 'trim', finish: 'dark' },

    // Ground flanking cover + perimeter Mirror-Steel Ricochet deflector plates
    { min: [-13.8, 0, 15.8], max: [-10.4, 1.1, 17.0], kind: 'cover', finish: 'concrete' },
    { min: [10.4, 0, 15.8], max: [13.8, 1.1, 17.0], kind: 'cover', finish: 'concrete' },
    { min: [-10.5, 0, 6.5], max: [-7.5, 1.1, 7.8], kind: 'cover', finish: 'concrete' },
    { min: [7.5, 0, 6.5], max: [10.5, 1.1, 7.8], kind: 'cover', finish: 'concrete' },
    { min: [-10.5, 0, -8.8], max: [-7.5, 1.1, -7.5], kind: 'cover', finish: 'concrete' },
    { min: [7.5, 0, -8.8], max: [10.5, 1.1, -7.5], kind: 'cover', finish: 'concrete' },
    { min: [-4.0, 4.8, -20.5], max: [-1.0, 5.8, -19.5], kind: 'cover', finish: 'concrete' },
    { min: [1.0, 4.8, -20.5], max: [4.0, 5.8, -19.5], kind: 'cover', finish: 'concrete' },

    // Ricochet panels flanking the central reactor ring
    { min: [-14.2, 0, -3.5], max: [-13.5, 3.6, 3.5], kind: 'ricochet' },
    { min: [13.5, 0, -3.5], max: [14.2, 3.6, 3.5], kind: 'ricochet' },

    // Overhead cooling ring beams
    { min: [-23, 10.8, -11], max: [23, 11.4, -10.2], kind: 'beam', finish: 'white' },
    { min: [-23, 10.8, 10.2], max: [23, 11.4, 11], kind: 'beam', finish: 'white' },
  ],
  ramps: [
    // Tier 1 (0) -> Tier 2 (2.4) South ramps
    { min: [-23, 10.0], max: [-16.5, 18.0], y0: 2.4, y1: 0, axis: 'z' },
    { min: [16.5, 10.0], max: [23, 18.0], y0: 2.4, y1: 0, axis: 'z' },
    // Tier 2 (2.4) -> Tier 3 (4.8) North ramps
    { min: [-23, -17.0], max: [-16.5, -9.0], y0: 4.8, y1: 2.4, axis: 'z' },
    { min: [16.5, -17.0], max: [23, -9.0], y0: 4.8, y1: 2.4, axis: 'z' },
  ],
  // Hexagonal ring of 6 chain-reacting Volatile Fusion Cores around central reactor column!
  hazards: [
    { id: 'rc_hz1', pos: [4.6, 0, 0.0], blastRadius: 5.2 },
    { id: 'rc_hz2', pos: [2.3, 0, 3.98], blastRadius: 5.2 },
    { id: 'rc_hz3', pos: [-2.3, 0, 3.98], blastRadius: 5.2 },
    { id: 'rc_hz4', pos: [-4.6, 0, 0.0], blastRadius: 5.2 },
    { id: 'rc_hz5', pos: [-2.3, 0, -3.98], blastRadius: 5.2 },
    { id: 'rc_hz6', pos: [2.3, 0, -3.98], blastRadius: 5.2 },
  ],
  jumpPads: [
    // High-impulse vertical pads launching straight into Hold-Space aerial slow-mo combat
    { id: 'rc_jp_s1', pos: [-8.5, 0, 11.8], boost: [0, 12.2, -5.0] },
    { id: 'rc_jp_s2', pos: [8.5, 0, 11.8], boost: [0, 12.2, -5.0] },
    { id: 'rc_jp_w', pos: [-14.2, 0, -10.5], boost: [3.2, 13.8, -5.8] },
    { id: 'rc_jp_e', pos: [14.2, 0, -10.5], boost: [-3.2, 13.8, -5.8] },
  ],
  items: [
    { type: 'revolver', pos: [-1.6, 1.24, 15.8] },
    { type: 'katana', pos: [0.0, 1.24, 15.8] },
    { type: 'shuriken', pos: [1.6, 1.24, 15.8] },
    { type: 'dual', pos: [-19.8, 2.65, 1.5] },
    { type: 'railgun', pos: [19.8, 2.65, 1.5] },
    { type: 'rpg', pos: [0.0, 5.05, -19.8] },
  ],
  enemies: [
    { pos: [-9.0, 0, 3.0], weapon: 'pistol', roleHint: 'flanker' },
    { pos: [9.0, 0, 3.0], weapon: 'smg', roleHint: 'flanker' },
    { pos: [-8.5, 0, -11.5], weapon: 'shotgun', roleHint: 'pressurer' },
    { pos: [8.5, 0, -11.5], weapon: 'katana', roleHint: 'pressurer' },
    { pos: [-19.8, 2.4, -3.5], weapon: 'ak47', roleHint: 'suppressor' },
    { pos: [19.8, 2.4, -3.5], weapon: 'ak47', roleHint: 'suppressor' },
    // Tier 3 Overwatch snipers
    { pos: [-6.5, 4.8, -20.5], weapon: 'rpg', roleHint: 'suppressor' },
    { pos: [6.5, 4.8, -20.5], weapon: 'ak47', roleHint: 'suppressor' },
  ],
  reinforcements: {
    afterKills: 5,
    spawns: [
      { pos: [-15.0, 0, -14.0], weapon: 'ak47', roleHint: 'flanker' },
      { pos: [15.0, 0, -14.0], weapon: 'shotgun', roleHint: 'pressurer' },
      { pos: [0.0, 4.8, -21.2], weapon: 'rpg', roleHint: 'suppressor' },
    ],
  },
};
