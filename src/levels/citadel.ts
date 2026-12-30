import type { LevelDef } from './types.ts';

export const LEVEL_CITADEL: LevelDef = {
  id: 10,
  name: 'CITADEL CORE',
  subtitle: 'Sector 10 — The Stillpoint Sanctum',
  bounds: { min: [-26, 0, -26], max: [26, 11, 26] },
  sunDir: [0.38, 0.84, -0.38],
  maxFireTokens: 3,
  playerSpawn: { pos: [0, 0, 21.5], yaw: 0 },
  playerWeapon: 'ak47',
  boxes: [
    // Main sanctum floor
    { min: [-26, -0.5, -26], max: [26, 0, 26], kind: 'floor', finish: 'concrete' },
    // Perimeter walls
    { min: [-26.6, 0, -26.6], max: [26.6, 10.5, -26], kind: 'wall', finish: 'white' },
    { min: [-26.6, 0, 26], max: [26.6, 10.5, 26.6], kind: 'wall', finish: 'white' },
    { min: [-26.6, 0, -26], max: [-26, 10.5, 26], kind: 'wall', finish: 'white' },
    { min: [26, 0, -26], max: [26.6, 10.5, 26], kind: 'wall', finish: 'white' },

    // Armory display table right ahead of player spawn
    { min: [-3.4, 0, 17.0], max: [3.4, 0.96, 18.2], kind: 'cover', finish: 'concrete' },
    { min: [-3.46, 0.9, 16.95], max: [3.46, 0.98, 18.25], kind: 'trim', finish: 'dark' },

    // Tier 2: East & West Bastion Balconies (y = 2.1..2.4)
    { min: [-26, 2.1, -10.0], max: [-18.0, 2.4, 12.0], kind: 'floor', finish: 'white' },
    { min: [18.0, 2.1, -10.0], max: [26, 2.4, 12.0], kind: 'floor', finish: 'white' },
    { min: [-18.8, 0, -9.5], max: [-18.0, 2.1, -8.5], kind: 'pillar', finish: 'white' },
    { min: [-18.8, 0, 10.5], max: [-18.0, 2.1, 11.5], kind: 'pillar', finish: 'white' },
    { min: [18.0, 0, -9.5], max: [18.8, 2.1, -8.5], kind: 'pillar', finish: 'white' },
    { min: [18.0, 0, 10.5], max: [18.8, 2.1, 11.5], kind: 'pillar', finish: 'white' },

    // Tier 3: Northern High Altar (y = 4.3..4.6)
    { min: [-26, 4.3, -26], max: [26, 4.6, -18.0], kind: 'floor', finish: 'white' },
    { min: [-14.0, 0, -18.8], max: [-13.0, 4.3, -18.0], kind: 'pillar', finish: 'white' },
    { min: [-1.0, 0, -18.8], max: [1.0, 4.3, -18.0], kind: 'pillar', finish: 'white' },
    { min: [13.0, 0, -18.8], max: [14.0, 4.3, -18.0], kind: 'pillar', finish: 'white' },
    { min: [-11.0, 4.6, -18.16], max: [-3.5, 5.8, -18.0], kind: 'glass', id: 'ct_g1' },
    { min: [3.5, 4.6, -18.16], max: [11.0, 5.8, -18.0], kind: 'glass', id: 'ct_g2' },

    // Central ground sanctum cover + flanking SE/SW cover blocks
    { min: [-2.8, 0, 11.0], max: [2.8, 1.1, 12.2], kind: 'cover', finish: 'concrete' },
    { min: [-15.2, 0, 17.8], max: [-11.6, 1.1, 19.0], kind: 'cover', finish: 'concrete' },
    { min: [11.6, 0, 17.8], max: [15.2, 1.1, 19.0], kind: 'cover', finish: 'concrete' },
    { min: [-15.5, 0, -1.5], max: [-12.5, 1.1, 0.0], kind: 'cover', finish: 'concrete' },
    { min: [12.5, 0, -1.5], max: [15.5, 1.1, 0.0], kind: 'cover', finish: 'concrete' },
    { min: [-4.5, 0, -13.5], max: [4.5, 1.15, -12.3], kind: 'cover', finish: 'concrete' },
    { min: [-4.5, 4.6, -21.5], max: [-1.5, 5.6, -20.5], kind: 'cover', finish: 'concrete' },
    { min: [1.5, 4.6, -21.5], max: [4.5, 5.6, -20.5], kind: 'cover', finish: 'concrete' },

    // Mirror-Steel Ricochet Alcoves behind East/West sniper bastions & north altar flank
    { min: [-16.6, 0, -16.5], max: [-15.9, 3.8, -10.5], kind: 'ricochet' },
    { min: [15.9, 0, -16.5], max: [16.6, 3.8, -10.5], kind: 'ricochet' },
    { min: [-14.0, 4.6, -25.6], max: [-6.0, 7.6, -24.9], kind: 'ricochet' },
    { min: [6.0, 4.6, -25.6], max: [14.0, 7.6, -24.9], kind: 'ricochet' },

    // Overhead skylight beams
    { min: [-26, 9.8, -14], max: [26, 10.4, -13.2], kind: 'beam', finish: 'white' },
    { min: [-26, 9.8, 0], max: [26, 10.4, 0.8], kind: 'beam', finish: 'white' },
    { min: [-26, 9.8, 14], max: [26, 10.4, 14.8], kind: 'beam', finish: 'white' },
  ],
  ramps: [
    // Tier 1 (0) -> Tier 2 (2.4) South ramps
    { min: [-26, 12.0], max: [-18.0, 20.0], y0: 2.4, y1: 0, axis: 'z' },
    { min: [18.0, 12.0], max: [26, 20.0], y0: 2.4, y1: 0, axis: 'z' },
    // Tier 2 (2.4) -> Tier 3 (4.6) North ramps
    { min: [-26, -18.0], max: [-18.0, -10.0], y0: 4.6, y1: 2.4, axis: 'z' },
    { min: [18.0, -18.0], max: [26, -10.0], y0: 4.6, y1: 2.4, axis: 'z' },
  ],
  hazards: [
    { id: 'ct_hz1', pos: [-5.5, 0, -4.5], blastRadius: 5.2 },
    { id: 'ct_hz2', pos: [5.5, 0, -4.5], blastRadius: 5.2 },
    { id: 'ct_hz3', pos: [-11.5, 0, -12.5], blastRadius: 5.2 },
    { id: 'ct_hz4', pos: [11.5, 0, -12.5], blastRadius: 5.2 },
    { id: 'ct_hz5', pos: [-7.5, 4.6, -21.2], blastRadius: 5.0 },
    { id: 'ct_hz6', pos: [7.5, 4.6, -21.2], blastRadius: 5.0 },
  ],
  jumpPads: [
    // Launch up toward rideable aerial sky-platforms & bastions
    { id: 'ct_jp_s1', pos: [-8.5, 0, 13.8], boost: [0, 11.4, -3.5] },
    { id: 'ct_jp_s2', pos: [8.5, 0, 13.8], boost: [0, 11.4, -3.5] },
    { id: 'ct_jp_n1', pos: [-12.5, 0, -14.0], boost: [0, 13.6, -5.0] },
    { id: 'ct_jp_n2', pos: [12.5, 0, -14.0], boost: [0, 13.6, -5.0] },
  ],
  movers: [
    // 2 Rideable Aerial Sky-Platforms gliding smoothly across the sanctum
    {
      id: 'sky_plat_w',
      size: [3.4, 0.36, 3.4],
      from: [-8.5, 2.6, 10.0],
      to: [-8.5, 2.6, -10.0],
      period: 6.5,
      phase: 0.0,
      mode: 'pingpong',
      rideable: true,
    },
    {
      id: 'sky_plat_e',
      size: [3.4, 0.36, 3.4],
      from: [8.5, 2.6, -10.0],
      to: [8.5, 2.6, 10.0],
      period: 6.5,
      phase: 0.5,
      mode: 'pingpong',
      rideable: true,
    },
    // 2 Reciprocating Sanctum Blast Gates guarding central altar sightline
    {
      id: 'ct_gate_l',
      size: [3.0, 2.6, 0.5],
      from: [-5.6, 1.3, -10.5],
      to: [-1.8, 1.3, -10.5],
      period: 4.2,
      phase: 0.0,
      mode: 'pingpong',
    },
    {
      id: 'ct_gate_r',
      size: [3.0, 2.6, 0.5],
      from: [5.6, 1.3, -10.5],
      to: [1.8, 1.3, -10.5],
      period: 4.2,
      phase: 0.5,
      mode: 'pingpong',
    },
  ],
  items: [
    { type: 'railgun', pos: [-2.4, 1.26, 17.6] },
    { type: 'revolver', pos: [-1.0, 1.24, 17.6] },
    { type: 'rpg', pos: [0.2, 1.28, 17.6] },
    { type: 'dual', pos: [1.4, 1.24, 17.6] },
    { type: 'shuriken', pos: [2.6, 1.24, 17.6] },
    { type: 'bottle', pos: [-1.4, 1.36, 11.6] },
    { type: 'monitor', pos: [1.4, 1.4, 11.6] },
  ],
  enemies: [
    { pos: [-13.8, 0, 7.0], weapon: 'ak47', roleHint: 'flanker' },
    { pos: [13.8, 0, 7.0], weapon: 'shotgun', roleHint: 'pressurer' },
    { pos: [-14.0, 0, -5.0], weapon: 'smg', roleHint: 'flanker' },
    { pos: [14.0, 0, -5.0], weapon: 'pistol', roleHint: 'flanker' },
    { pos: [0.0, 0, -3.5], weapon: 'katana', roleHint: 'pressurer' },
    { pos: [-22.0, 2.4, 1.0], weapon: 'ak47', roleHint: 'suppressor' },
    { pos: [22.0, 2.4, 1.0], weapon: 'ak47', roleHint: 'suppressor' },
    // Northern High Altar Command Squad
    { pos: [-9.5, 4.6, -22.5], weapon: 'rpg', roleHint: 'suppressor' },
    { pos: [9.5, 4.6, -22.5], weapon: 'rpg', roleHint: 'suppressor' },
    { pos: [0.0, 4.6, -22.5], weapon: 'ak47', roleHint: 'suppressor' },
  ],
  reinforcements: {
    afterKills: 6,
    spawns: [
      { pos: [-22.0, 0, 4.0], weapon: 'ak47', roleHint: 'flanker' },
      { pos: [22.0, 0, 4.0], weapon: 'shotgun', roleHint: 'pressurer' },
      { pos: [0.0, 4.6, -24.0], weapon: 'rpg', roleHint: 'suppressor' },
      { pos: [-15.0, 0, -2.5], weapon: 'katana', roleHint: 'pressurer' },
    ],
  },
};
