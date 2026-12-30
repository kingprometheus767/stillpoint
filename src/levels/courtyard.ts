import type { LevelDef } from './types.ts';

export const LEVEL_COURTYARD: LevelDef = {
  id: 5,
  name: 'MONOLITH COURTYARD',
  subtitle: 'Sector 05 — Sunken Cloister',
  bounds: { min: [-22, 0, -22], max: [22, 8, 22] },
  sunDir: [-0.38, 0.84, 0.38],
  maxFireTokens: 3,
  playerSpawn: { pos: [0, 2.0, 19], yaw: 0 },
  playerWeapon: 'rpg',
  boxes: [
    // Sunken central courtyard floor (y = 0)
    { min: [-22, -0.5, -22], max: [22, 0, 22], kind: 'floor', finish: 'concrete' },
    // Perimeter walls
    { min: [-22.6, 0, -22.6], max: [22.6, 7.5, -22], kind: 'wall', finish: 'white' },
    { min: [-22.6, 0, 22], max: [22.6, 7.5, 22.6], kind: 'wall', finish: 'white' },
    { min: [-22.6, 0, -22], max: [-22, 7.5, 22], kind: 'wall', finish: 'white' },
    { min: [22, 0, -22], max: [22.6, 7.5, 22], kind: 'wall', finish: 'white' },

    // Raised 2.0m colonnade ring on all 4 sides (5.5m wide ring)
    { min: [-22, 0, -22], max: [22, 2.0, -16.5], kind: 'floor', finish: 'white' },
    { min: [-22, 0, 16.5], max: [22, 2.0, 22], kind: 'floor', finish: 'white' },
    { min: [-22, 0, -16.5], max: [-16.5, 2.0, 16.5], kind: 'floor', finish: 'white' },
    { min: [16.5, 0, -16.5], max: [22, 2.0, 16.5], kind: 'floor', finish: 'white' },
    // Dark colonnade rim fascia
    { min: [-16.55, 1.94, -16.55], max: [16.55, 2.02, -16.45], kind: 'trim', finish: 'dark' },
    { min: [-16.55, 1.94, 16.45], max: [16.55, 2.02, 16.55], kind: 'trim', finish: 'dark' },
    { min: [-16.55, 1.94, -16.5], max: [-16.45, 2.02, 16.5], kind: 'trim', finish: 'dark' },
    { min: [16.45, 1.94, -16.5], max: [16.55, 2.02, 16.5], kind: 'trim', finish: 'dark' },

    // Tall colonnade corner pillars + rhythmic side pillars
    { min: [-17.4, 2.0, -17.4], max: [-16.2, 7.5, -16.2], kind: 'pillar', finish: 'white' },
    { min: [16.2, 2.0, -17.4], max: [17.4, 7.5, -16.2], kind: 'pillar', finish: 'white' },
    { min: [-17.4, 2.0, 16.2], max: [-16.2, 7.5, 17.4], kind: 'pillar', finish: 'white' },
    { min: [16.2, 2.0, 16.2], max: [17.4, 7.5, 17.4], kind: 'pillar', finish: 'white' },
    { min: [-8.5, 2.0, -17.4], max: [-7.5, 7.5, -16.5], kind: 'pillar', finish: 'white' },
    { min: [7.5, 2.0, -17.4], max: [8.5, 7.5, -16.5], kind: 'pillar', finish: 'white' },
    { min: [-17.4, 2.0, -8.5], max: [-16.5, 7.5, -7.5], kind: 'pillar', finish: 'white' },
    { min: [-17.4, 2.0, 7.5], max: [-16.5, 7.5, 8.5], kind: 'pillar', finish: 'white' },
    { min: [16.5, 2.0, -8.5], max: [17.4, 7.5, -7.5], kind: 'pillar', finish: 'white' },
    { min: [16.5, 2.0, 7.5], max: [17.4, 7.5, 8.5], kind: 'pillar', finish: 'white' },

    // Breakable glass balustrade panels along colonnade sides
    { min: [-15.8, 2.0, -16.65], max: [-9.0, 3.1, -16.5], kind: 'glass', id: 'cy_g1' },
    { min: [9.0, 2.0, -16.65], max: [15.8, 3.1, -16.5], kind: 'glass', id: 'cy_g2' },
    { min: [-16.65, 2.0, -7.0], max: [-16.5, 3.1, -2.5], kind: 'glass', id: 'cy_g3' },
    { min: [16.5, 2.0, -7.0], max: [16.65, 3.1, -2.5], kind: 'glass', id: 'cy_g4' },

    // Sunken pit sculpture obelisk + low brutalist cover walls
    { min: [-2.0, 0, -2.0], max: [2.0, 3.8, 2.0], kind: 'pillar', finish: 'white' },
    { min: [-2.08, 0, -2.08], max: [2.08, 0.25, 2.08], kind: 'trim', finish: 'dark' },
    { min: [-8.5, 0, -8.0], max: [-5.5, 1.05, -6.8], kind: 'cover', finish: 'concrete' },
    { min: [5.5, 0, -8.0], max: [8.5, 1.05, -6.8], kind: 'cover', finish: 'concrete' },
    { min: [-8.5, 0, 6.8], max: [-5.5, 1.05, 8.0], kind: 'cover', finish: 'concrete' },
    { min: [5.5, 0, 6.8], max: [8.5, 1.05, 8.0], kind: 'cover', finish: 'concrete' },
    // Glass cross partitions inside pit
    { min: [-5.2, 0, -0.08], max: [-2.1, 2.4, 0.08], kind: 'glass', id: 'cy_pg1' },
    { min: [2.1, 0, -0.08], max: [5.2, 2.4, 0.08], kind: 'glass', id: 'cy_pg2' },

    // Overhead skylight lattice beams
    { min: [-22, 7.1, -16.8], max: [22, 7.5, -16.2], kind: 'beam', finish: 'white' },
    { min: [-22, 7.1, 16.2], max: [22, 7.5, 16.8], kind: 'beam', finish: 'white' },
    { min: [-16.8, 7.1, -22], max: [-16.2, 7.5, 22], kind: 'beam', finish: 'white' },
    { min: [16.2, 7.1, -22], max: [16.8, 7.5, 22], kind: 'beam', finish: 'white' },
  ],
  ramps: [
    // 4 wide ramps connecting colonnade (y=2.0) to sunken pit (y=0)
    { min: [-2.2, 10.5], max: [2.2, 16.5], y0: 0, y1: 2.0, axis: 'z' },
    { min: [-2.2, -16.5], max: [2.2, -10.5], y0: 2.0, y1: 0, axis: 'z' },
    { min: [-16.5, -2.2], max: [-10.5, 2.2], y0: 2.0, y1: 0, axis: 'x' },
    { min: [10.5, -2.2], max: [16.5, 2.2], y0: 0, y1: 2.0, axis: 'x' },
  ],
  items: [
    { type: 'ak47', pos: [-3.5, 2.25, 18.8] },
    { type: 'shotgun', pos: [3.5, 2.25, 18.8] },
    { type: 'bottle', pos: [-7.0, 1.3, 7.4] },
    { type: 'bottle', pos: [7.0, 1.3, -7.4] },
    { type: 'monitor', pos: [-19.2, 2.4, 0.0] },
  ],
  enemies: [
    { pos: [-7.0, 0, 2.5], weapon: 'ak47', roleHint: 'flanker' },
    { pos: [7.0, 0, 2.5], weapon: 'shotgun', roleHint: 'pressurer' },
    { pos: [-6.5, 0, -5.0], weapon: 'pistol', roleHint: 'flanker' },
    { pos: [6.5, 0, -5.0], weapon: 'smg', roleHint: 'flanker' },
    { pos: [0.0, 0, -7.5], weapon: 'katana', roleHint: 'pressurer' },
    // Elevated colonnade defenders
    { pos: [-12.0, 2.0, -19.2], weapon: 'ak47', roleHint: 'suppressor' },
    { pos: [12.0, 2.0, -19.2], weapon: 'rpg', roleHint: 'suppressor' },
    { pos: [19.2, 2.0, -4.0], weapon: 'pistol', roleHint: 'suppressor' },
  ],
  reinforcements: {
    afterKills: 4,
    spawns: [
      { pos: [-19.2, 2.0, -10.0], weapon: 'ak47', roleHint: 'flanker' },
      { pos: [19.2, 2.0, 10.0], weapon: 'shotgun', roleHint: 'pressurer' },
      { pos: [0.0, 2.0, -19.8], weapon: 'rpg', roleHint: 'suppressor' },
    ],
  },
};
