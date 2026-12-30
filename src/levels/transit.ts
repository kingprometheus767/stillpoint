import type { LevelDef } from './types.ts';

export const LEVEL_TRANSIT: LevelDef = {
  id: 7,
  name: 'HYPERLOOP TERMINAL',
  subtitle: 'Sector 07 — Express Rail Line',
  bounds: { min: [-24, 0, -24], max: [24, 9.5, 24] },
  sunDir: [0.42, 0.8, 0.42],
  maxFireTokens: 3,
  playerSpawn: { pos: [0, 1.2, 18.5], yaw: 0 },
  playerWeapon: 'smg',
  boxes: [
    // Sunken rail trench bed (y = 0)
    { min: [-24, -0.5, -24], max: [24, 0, 24], kind: 'floor', finish: 'concrete' },
    // Twin raised station platforms (y = 1.2)
    { min: [-24, 0, 5.5], max: [24, 1.2, 24], kind: 'floor', finish: 'white' },
    { min: [-24, 0, -24], max: [24, 1.2, -5.5], kind: 'floor', finish: 'white' },
    // Dark platform edge safety trims
    { min: [-24, 1.15, 5.45], max: [24, 1.22, 5.65], kind: 'trim', finish: 'dark' },
    { min: [-24, 1.15, -5.65], max: [24, 1.22, -5.45], kind: 'trim', finish: 'dark' },
    // Central rail divider curb
    { min: [-24, 0, -0.25], max: [24, 0.25, 0.25], kind: 'trim', finish: 'dark' },

    // Perimeter walls (leaving east/west track openings visually framed by dark portals)
    { min: [-24.6, 0, -24.6], max: [24.6, 9.0, -24], kind: 'wall', finish: 'white' },
    { min: [-24.6, 0, 24], max: [24.6, 9.0, 24.6], kind: 'wall', finish: 'white' },
    { min: [-24.6, 0, -24], max: [-24, 9.0, -5.5], kind: 'wall', finish: 'white' },
    { min: [-24.6, 0, 5.5], max: [-24, 9.0, 24], kind: 'wall', finish: 'white' },
    { min: [-24.6, 3.0, -5.5], max: [-24, 9.0, 5.5], kind: 'wall', finish: 'white' },
    { min: [24, 0, -24], max: [24.6, 9.0, -5.5], kind: 'wall', finish: 'white' },
    { min: [24, 0, 5.5], max: [24.6, 9.0, 24], kind: 'wall', finish: 'white' },
    { min: [24, 3.0, -5.5], max: [24.6, 9.0, 5.5], kind: 'wall', finish: 'white' },
    // Dark tunnel portal collars framing tracks
    { min: [-24.2, 0, -5.5], max: [-23.7, 3.0, 5.5], kind: 'trim', finish: 'dark' },
    { min: [23.7, 0, -5.5], max: [24.2, 3.0, 5.5], kind: 'trim', finish: 'dark' },

    // East & West Pedestrian Skybridges spanning over the lethal rail trench (y = 3.1..3.4)
    { min: [-24, 3.1, -9.5], max: [-18.5, 3.4, 9.5], kind: 'floor', finish: 'white' },
    { min: [18.5, 3.1, -9.5], max: [24, 3.4, 9.5], kind: 'floor', finish: 'white' },
    // Skybridge support columns placed on platforms (outside rail clearance)
    { min: [-19.3, 1.2, -6.6], max: [-18.5, 3.1, -5.8], kind: 'pillar', finish: 'white' },
    { min: [-19.3, 1.2, 5.8], max: [-18.5, 3.1, 6.6], kind: 'pillar', finish: 'white' },
    { min: [18.5, 1.2, -6.6], max: [19.3, 3.1, -5.8], kind: 'pillar', finish: 'white' },
    { min: [18.5, 1.2, 5.8], max: [19.3, 3.1, 6.6], kind: 'pillar', finish: 'white' },
    // Breakable glass parapets on skybridges
    { min: [-18.65, 3.4, -4.5], max: [-18.5, 4.5, 4.5], kind: 'glass', id: 'tr_bg1' },
    { min: [18.5, 3.4, -4.5], max: [18.65, 4.5, 4.5], kind: 'glass', id: 'tr_bg2' },

    // South platform ticketing kiosks & flanking cover (allows >60° pincer flanking)
    { min: [-3.2, 1.2, 13.8], max: [3.2, 2.25, 14.8], kind: 'cover', finish: 'concrete' },
    { min: [-14.2, 1.2, 16.5], max: [-11.0, 2.25, 17.6], kind: 'cover', finish: 'concrete' },
    { min: [11.0, 1.2, 16.5], max: [14.2, 2.25, 17.6], kind: 'cover', finish: 'concrete' },
    { min: [-15.8, 1.2, 10.5], max: [-14.5, 2.25, 13.8], kind: 'cover', finish: 'concrete' },
    { min: [14.5, 1.2, 10.5], max: [15.8, 2.25, 13.8], kind: 'cover', finish: 'concrete' },
    { min: [-11.5, 1.2, 7.6], max: [-8.5, 3.6, 9.2], kind: 'pillar', finish: 'white' },
    { min: [8.5, 1.2, 7.6], max: [11.5, 3.6, 9.2], kind: 'pillar', finish: 'white' },

    // North platform sniper desks, pillars & glass waiting shelters
    { min: [-12.0, 1.2, -9.8], max: [-8.6, 2.25, -8.6], kind: 'cover', finish: 'concrete' },
    { min: [8.6, 1.2, -9.8], max: [12.0, 2.25, -8.6], kind: 'cover', finish: 'concrete' },
    { min: [-3.6, 1.2, -13.5], max: [3.6, 2.3, -12.3], kind: 'cover', finish: 'concrete' },
    { min: [-14.5, 1.2, -18.5], max: [-11.8, 4.2, -16.2], kind: 'pillar', finish: 'white' },
    { min: [11.8, 1.2, -18.5], max: [14.5, 4.2, -16.2], kind: 'pillar', finish: 'white' },
    { min: [-8.0, 1.2, -17.0], max: [-3.0, 3.5, -16.82], kind: 'glass', id: 'tr_ng1' },
    { min: [3.0, 1.2, -17.0], max: [8.0, 3.5, -16.82], kind: 'glass', id: 'tr_ng2' },

    // Station canopy overhead beams
    { min: [-24, 7.6, -14], max: [24, 8.1, -13.2], kind: 'beam', finish: 'white' },
    { min: [-24, 7.6, 0], max: [24, 8.1, 0.8], kind: 'beam', finish: 'white' },
    { min: [-24, 7.6, 13.2], max: [24, 8.1, 14], kind: 'beam', finish: 'white' },
  ],
  ramps: [
    // West skybridge ramps (y = 1.2 <-> 3.4)
    { min: [-24, 9.5], max: [-18.5, 17.5], y0: 3.4, y1: 1.2, axis: 'z' },
    { min: [-24, -17.5], max: [-18.5, -9.5], y0: 1.2, y1: 3.4, axis: 'z' },
    // East skybridge ramps (y = 1.2 <-> 3.4)
    { min: [18.5, 9.5], max: [24, 17.5], y0: 3.4, y1: 1.2, axis: 'z' },
    { min: [18.5, -17.5], max: [24, -9.5], y0: 1.2, y1: 3.4, axis: 'z' },
  ],
  hazards: [
    { id: 'tr_hz1', pos: [-9.8, 1.2, -11.5], blastRadius: 5.4 },
    { id: 'tr_hz2', pos: [9.8, 1.2, -11.5], blastRadius: 5.4 },
    { id: 'tr_hz3', pos: [0.0, 1.2, -15.2], blastRadius: 5.4 },
    { id: 'tr_hz4', pos: [14.5, 1.2, -11.0], blastRadius: 4.8 },
  ],
  jumpPads: [
    // Cross-track vault pads launching smoothly over express trains
    { id: 'tr_jp_s1', pos: [-5.8, 1.2, 6.8], boost: [0, 9.6, -11.6] },
    { id: 'tr_jp_s2', pos: [5.8, 1.2, 6.8], boost: [0, 9.6, -11.6] },
    { id: 'tr_jp_n1', pos: [-5.8, 1.2, -6.8], boost: [0, 9.6, 11.6] },
    { id: 'tr_jp_n2', pos: [5.8, 1.2, -6.8], boost: [0, 9.6, 11.6] },
  ],
  movers: [
    {
      id: 'train_west_east',
      size: [8.2, 2.5, 2.4],
      from: [-30, 1.3, -2.5],
      to: [30, 1.3, -2.5],
      period: 4.8,
      phase: 0.1,
      mode: 'loop',
      lethal: true,
    },
    {
      id: 'train_east_west',
      size: [8.2, 2.5, 2.4],
      from: [30, 1.3, 2.5],
      to: [-30, 1.3, 2.5],
      period: 4.8,
      phase: 0.6,
      mode: 'loop',
      lethal: true,
    },
  ],
  items: [
    { type: 'ak47', pos: [-1.8, 2.45, 14.3] },
    { type: 'katana', pos: [1.8, 2.45, 14.3] },
    { type: 'shuriken', pos: [-0.2, 2.45, 14.3] },
    { type: 'dual', pos: [-21.2, 3.65, 0.0] },
    { type: 'railgun', pos: [0.0, 2.55, -12.9] },
    { type: 'revolver', pos: [21.2, 3.7, 0.0] },
  ],
  enemies: [
    { pos: [-13.5, 1.2, 7.5], weapon: 'pistol', roleHint: 'flanker' },
    { pos: [13.5, 1.2, 7.5], weapon: 'smg', roleHint: 'flanker' },
    { pos: [-21.2, 3.4, -3.5], weapon: 'ak47', roleHint: 'flanker' },
    { pos: [21.2, 3.4, -3.5], weapon: 'shotgun', roleHint: 'pressurer' },
    { pos: [-10.5, 1.2, -14.5], weapon: 'ak47', roleHint: 'suppressor' },
    { pos: [10.5, 1.2, -14.5], weapon: 'smg', roleHint: 'suppressor' },
    { pos: [0.0, 1.2, -19.5], weapon: 'rpg', roleHint: 'suppressor' },
  ],
  reinforcements: {
    afterKills: 4,
    spawns: [
      { pos: [-16.0, 1.2, -21.0], weapon: 'ak47', roleHint: 'flanker' },
      { pos: [16.0, 1.2, -21.0], weapon: 'shotgun', roleHint: 'pressurer' },
      { pos: [0.0, 1.2, -22.0], weapon: 'katana', roleHint: 'pressurer' },
    ],
  },
};
