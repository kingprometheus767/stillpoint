import type { LevelDef } from './types.ts';

export const LEVEL_PRISM: LevelDef = {
  id: 8,
  name: 'PRISM LABS',
  subtitle: 'Sector 08 — Ballistic Optics Chamber',
  bounds: { min: [-22, 0, -22], max: [22, 8.5, 22] },
  sunDir: [-0.45, 0.78, 0.42],
  maxFireTokens: 3,
  playerSpawn: { pos: [0, 0, 18], yaw: 0 },
  playerWeapon: 'pistol',
  boxes: [
    { min: [-22, -0.5, -22], max: [22, 0, 22], kind: 'floor', finish: 'concrete' },
    // Perimeter walls
    { min: [-22.6, 0, -22.6], max: [22.6, 8.0, -22], kind: 'wall', finish: 'white' },
    { min: [-22.6, 0, 22], max: [22.6, 8.0, 22.6], kind: 'wall', finish: 'white' },
    { min: [-22.6, 0, -22], max: [-22, 8.0, 22], kind: 'wall', finish: 'white' },
    { min: [22, 0, -22], max: [22.6, 8.0, 22], kind: 'wall', finish: 'white' },

    // Elevated East & West Observation Galleries (y = 2.1..2.4)
    { min: [-22, 2.1, -15.5], max: [-17.5, 2.4, 9.5], kind: 'floor', finish: 'white' },
    { min: [17.5, 2.1, -15.5], max: [22, 2.4, 9.5], kind: 'floor', finish: 'white' },
    { min: [-18.2, 0, -14.8], max: [-17.5, 2.1, -13.8], kind: 'pillar', finish: 'white' },
    { min: [-18.2, 0, 7.8], max: [-17.5, 2.1, 8.8], kind: 'pillar', finish: 'white' },
    { min: [17.5, 0, -14.8], max: [18.2, 2.1, -13.8], kind: 'pillar', finish: 'white' },
    { min: [17.5, 0, 7.8], max: [18.2, 2.1, 8.8], kind: 'pillar', finish: 'white' },
    // Glass gallery balustrades
    { min: [-17.65, 2.4, -10], max: [-17.5, 3.5, 4], kind: 'glass', id: 'pr_gg1' },
    { min: [17.5, 2.4, -10], max: [17.65, 3.5, 4], kind: 'glass', id: 'pr_gg2' },

    // Iconic Mirror-Steel Ricochet Deflector Walls (bank bullets around cover & bunkers!)
    { min: [-13.8, 0, -14.5], max: [-13.1, 3.4, -3.5], kind: 'ricochet' },
    { min: [13.1, 0, -14.5], max: [13.8, 3.4, -3.5], kind: 'ricochet' },
    { min: [-9.5, 0, -19.8], max: [9.5, 3.6, -19.1], kind: 'ricochet' },
    { min: [-15.8, 0, 5.5], max: [-15.2, 3.0, 11.5], kind: 'ricochet' },
    { min: [15.2, 0, 5.5], max: [15.8, 3.0, 11.5], kind: 'ricochet' },

    // Frontal concrete bunker shields (inviting bank shots off the mirror walls!)
    { min: [-1.4, 0, -5.2], max: [1.4, 2.6, -3.8], kind: 'pillar', finish: 'white' },
    { min: [-8.5, 0, -11.5], max: [-4.5, 1.15, -10.3], kind: 'cover', finish: 'concrete' },
    { min: [4.5, 0, -11.5], max: [8.5, 1.15, -10.3], kind: 'cover', finish: 'concrete' },
    { min: [-2.8, 0, 12.2], max: [2.8, 1.05, 13.2], kind: 'cover', finish: 'concrete' },
    // South-East / South-West flanking cover blocks for >60° pincer flanking
    { min: [-14.0, 0, 15.8], max: [-10.6, 1.1, 17.0], kind: 'cover', finish: 'concrete' },
    { min: [10.6, 0, 15.8], max: [14.0, 1.1, 17.0], kind: 'cover', finish: 'concrete' },
    { min: [-10.0, 0, 2.5], max: [-7.0, 1.1, 3.7], kind: 'cover', finish: 'concrete' },
    { min: [7.0, 0, 2.5], max: [10.0, 1.1, 3.7], kind: 'cover', finish: 'concrete' },

    // Overhead skylight lattice
    { min: [-22, 7.6, -12], max: [22, 8.0, -11.2], kind: 'beam', finish: 'white' },
    { min: [-22, 7.6, 2], max: [22, 8.0, 2.8], kind: 'beam', finish: 'white' },
  ],
  ramps: [
    // Wide ramps connecting South floor (y=0) to West/East Observation Galleries (y=2.4)
    { min: [-22, 9.5], max: [-17.5, 17.5], y0: 2.4, y1: 0, axis: 'z' },
    { min: [17.5, 9.5], max: [22, 17.5], y0: 2.4, y1: 0, axis: 'z' },
    // North descent ramps connecting galleries back down to North deck
    { min: [-22, -21.5], max: [-17.5, -15.5], y0: 0, y1: 2.4, axis: 'z' },
    { min: [17.5, -21.5], max: [22, -15.5], y0: 0, y1: 2.4, axis: 'z' },
  ],
  hazards: [
    { id: 'pr_hz1', pos: [-6.5, 0, -13.4], blastRadius: 5.2 },
    { id: 'pr_hz2', pos: [6.5, 0, -13.4], blastRadius: 5.2 },
    { id: 'pr_hz3', pos: [0.0, 0, -15.8], blastRadius: 5.4 },
    { id: 'pr_hz4', pos: [-10.5, 0, -6.8], blastRadius: 4.8 },
    { id: 'pr_hz5', pos: [10.5, 0, -6.8], blastRadius: 4.8 },
  ],
  jumpPads: [
    { id: 'pr_jp1', pos: [-14.2, 0, 1.5], boost: [-4.2, 10.2, -3.5] },
    { id: 'pr_jp2', pos: [14.2, 0, 1.5], boost: [4.2, 10.2, -3.5] },
  ],
  movers: [
    {
      id: 'shutter_l',
      size: [3.2, 2.8, 0.5],
      from: [-6.4, 1.4, -4.5],
      to: [-2.8, 1.4, -4.5],
      period: 3.8,
      phase: 0.0,
      mode: 'pingpong',
    },
    {
      id: 'shutter_r',
      size: [3.2, 2.8, 0.5],
      from: [6.4, 1.4, -4.5],
      to: [2.8, 1.4, -4.5],
      period: 3.8,
      phase: 0.5,
      mode: 'pingpong',
    },
  ],
  items: [
    { type: 'revolver', pos: [-1.8, 1.32, 12.7] },
    { type: 'railgun', pos: [0.0, 1.32, 12.7] },
    { type: 'dual', pos: [1.8, 1.32, 12.7] },
    { type: 'shuriken', pos: [-12.2, 1.35, 16.4] },
    { type: 'shotgun', pos: [-19.8, 2.65, -2.5] },
    { type: 'rpg', pos: [19.8, 2.65, -2.5] },
  ],
  enemies: [
    { pos: [-8.5, 0, -1.0], weapon: 'pistol', roleHint: 'flanker' },
    { pos: [8.5, 0, -1.0], weapon: 'smg', roleHint: 'flanker' },
    { pos: [-19.8, 2.4, -6.0], weapon: 'ak47', roleHint: 'suppressor' },
    { pos: [19.8, 2.4, -6.0], weapon: 'ak47', roleHint: 'suppressor' },
    { pos: [-6.0, 0, -16.2], weapon: 'shotgun', roleHint: 'pressurer' },
    { pos: [6.0, 0, -16.2], weapon: 'smg', roleHint: 'pressurer' },
    { pos: [0.0, 0, -11.5], weapon: 'katana', roleHint: 'pressurer' },
  ],
  reinforcements: {
    afterKills: 4,
    spawns: [
      { pos: [-15.5, 0, -19.0], weapon: 'ak47', roleHint: 'flanker' },
      { pos: [15.5, 0, -19.0], weapon: 'shotgun', roleHint: 'pressurer' },
      { pos: [0.0, 0, -18.0], weapon: 'rpg', roleHint: 'suppressor' },
    ],
  },
};
