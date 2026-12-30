import type { LevelDef } from './types.ts';

export const LEVEL_SUBWAY: LevelDef = {
  id: 2,
  name: 'THE SUBWAY CORRIDOR',
  subtitle: 'Sector 02 — Transit Concourse',
  bounds: { min: [-14, 0, -30], max: [14, 5, 30] },
  sunDir: [0.32, 0.88, -0.34],
  maxFireTokens: 2,
  playerSpawn: { pos: [0, 0, 27], yaw: 0 },
  playerWeapon: null,
  boxes: [
    // Main floor
    { min: [-14, -0.5, -30], max: [14, 0, 30], kind: 'floor', finish: 'concrete' },

    // North & South end walls
    { min: [-5.6, 0, -30.6], max: [5.6, 4.5, -30], kind: 'wall', finish: 'white' },
    { min: [-5.6, 0, 30], max: [5.6, 4.5, 30.6], kind: 'wall', finish: 'white' },

    // West wall with doorway at z = -12 (gap -16..-8) leading to left room x -13..-5
    { min: [-5.6, 0, -30], max: [-5.0, 4.5, -16], kind: 'wall', finish: 'white' },
    { min: [-5.6, 0, -8], max: [-5.0, 4.5, 30], kind: 'wall', finish: 'white' },
    // Left side room (-13..-5, z -16..-8)
    { min: [-13.6, 0, -16.6], max: [-5.0, 4.5, -16], kind: 'wall', finish: 'white' },
    { min: [-13.6, 0, -8], max: [-5.0, 4.5, -7.4], kind: 'wall', finish: 'white' },
    { min: [-13.6, 0, -16.6], max: [-13.0, 4.5, -7.4], kind: 'wall', finish: 'white' },
    // Cover inside left room
    { min: [-10.0, 0, -13.0], max: [-8.6, 1.0, -11.0], kind: 'cover', finish: 'concrete' },

    // East wall with doorway at z = +8 (gap 4..12) leading to right room, and doorway at z = -22 (gap -24.5..-19.5)
    { min: [5.0, 0, -30], max: [5.6, 4.5, -24.5], kind: 'wall', finish: 'white' },
    { min: [5.0, 0, -19.5], max: [5.6, 4.5, 4], kind: 'wall', finish: 'white' },
    { min: [5.0, 0, 12], max: [5.6, 4.5, 30], kind: 'wall', finish: 'white' },
    // Right side room (5..13, z 4..12)
    { min: [5.0, 0, 3.4], max: [13.6, 4.5, 4], kind: 'wall', finish: 'white' },
    { min: [5.0, 0, 12], max: [13.6, 4.5, 12.6], kind: 'wall', finish: 'white' },
    { min: [13.0, 0, 3.4], max: [13.6, 4.5, 12.6], kind: 'wall', finish: 'white' },
    // Cover inside right room
    { min: [8.8, 0, 7.0], max: [10.2, 1.0, 9.0], kind: 'cover', finish: 'concrete' },
    // Small alcove off right doorway at z = -22
    { min: [5.0, 0, -25.1], max: [10.6, 4.5, -24.5], kind: 'wall', finish: 'white' },
    { min: [5.0, 0, -19.5], max: [10.6, 4.5, -18.9], kind: 'wall', finish: 'white' },
    { min: [10.0, 0, -25.1], max: [10.6, 4.5, -18.9], kind: 'wall', finish: 'white' },

    // Raised 0.5m platform strip along east side (with clear ramp access at south & north ends)
    { min: [2.2, 0, -18.0], max: [5.0, 0.5, 2.0], kind: 'cover', finish: 'concrete' },
    // Platform edge dark safety stripe
    { min: [2.16, 0.45, -18.0], max: [2.24, 0.51, 2.0], kind: 'trim', finish: 'dark' },

    // Offset asymmetric columns along x = -1.5 every 8m
    { min: [-1.95, 0, -24.45], max: [-1.05, 4.5, -23.55], kind: 'pillar', finish: 'white' },
    { min: [-1.95, 0, -16.45], max: [-1.05, 4.5, -15.55], kind: 'pillar', finish: 'white' },
    { min: [-1.95, 0, -8.45], max: [-1.05, 4.5, -7.55], kind: 'pillar', finish: 'white' },
    { min: [-1.95, 0, -0.45], max: [-1.05, 4.5, 0.45], kind: 'pillar', finish: 'white' },
    { min: [-1.95, 0, 7.55], max: [-1.05, 4.5, 8.45], kind: 'pillar', finish: 'white' },
    { min: [-1.95, 0, 15.55], max: [-1.05, 4.5, 16.45], kind: 'pillar', finish: 'white' },

    // Staggered transit benches (low cover)
    { min: [-4.6, 0, 12.0], max: [-3.9, 0.55, 14.4], kind: 'cover', finish: 'concrete' },
    { min: [-4.6, 0, -3.2], max: [-3.9, 0.55, -0.8], kind: 'cover', finish: 'concrete' },
    { min: [3.2, 0.5, -10.5], max: [3.9, 1.05, -8.1], kind: 'cover', finish: 'concrete' },
    { min: [3.2, 0.5, -3.5], max: [3.9, 1.05, -1.1], kind: 'cover', finish: 'concrete' },
    { min: [-4.6, 0, -20.8], max: [-3.9, 0.55, -18.4], kind: 'cover', finish: 'concrete' },

    // Turnstile line at z = +18 (0.95m high, 1m gaps for movement)
    { min: [-4.8, 0, 17.65], max: [-2.8, 0.95, 18.35], kind: 'cover', finish: 'dark' },
    { min: [-1.8, 0, 17.65], max: [-0.5, 0.95, 18.35], kind: 'cover', finish: 'dark' },
    { min: [0.5, 0, 17.65], max: [1.8, 0.95, 18.35], kind: 'cover', finish: 'dark' },
    { min: [2.8, 0, 17.65], max: [4.8, 0.95, 18.35], kind: 'cover', finish: 'dark' },

    // Ceiling skylight beams
    { min: [-5.6, 4.15, -26], max: [5.6, 4.5, -25.4], kind: 'beam', finish: 'white' },
    { min: [-5.6, 4.15, -18], max: [5.6, 4.5, -17.4], kind: 'beam', finish: 'white' },
    { min: [-5.6, 4.15, -10], max: [5.6, 4.5, -9.4], kind: 'beam', finish: 'white' },
    { min: [-5.6, 4.15, -2], max: [5.6, 4.5, -1.4], kind: 'beam', finish: 'white' },
    { min: [-5.6, 4.15, 6], max: [5.6, 4.5, 6.6], kind: 'beam', finish: 'white' },
    { min: [-5.6, 4.15, 14], max: [5.6, 4.5, 14.6], kind: 'beam', finish: 'white' },
    { min: [-5.6, 4.15, 22], max: [5.6, 4.5, 22.6], kind: 'beam', finish: 'white' },
    // Longitudinal trim strip
    { min: [-5.0, 0, -30], max: [-4.92, 0.2, 30], kind: 'trim', finish: 'dark' },
    { min: [4.92, 0, -30], max: [5.0, 0.2, 30], kind: 'trim', finish: 'dark' },
  ],
  ramps: [
    // South ramp onto the 0.5m east platform
    { min: [2.2, 2.0], max: [5.0, 4.0], y0: 0.5, y1: 0, axis: 'z' },
    // North ramp down from the 0.5m east platform
    { min: [2.2, -20.0], max: [5.0, -18.0], y0: 0, y1: 0.5, axis: 'z' },
  ],
  items: [
    { type: 'katana', pos: [0.0, 0.2, 25.0] },
    { type: 'pistol', pos: [-3.4, 0.25, 10.2] },
    { type: 'bottle', pos: [-4.2, 0.78, 13.0] },
    { type: 'bottle', pos: [3.5, 1.28, -2.3] },
  ],
  enemies: [
    { pos: [0.8, 0, 12.5], weapon: 'pistol', roleHint: 'suppressor' },
    { pos: [-3.2, 0, 4.0], weapon: null, roleHint: 'pressurer' },
    { pos: [3.6, 0.5, -5.8], weapon: 'pistol', roleHint: 'flanker' },
    { pos: [-2.8, 0, -11.5], weapon: 'shotgun', roleHint: 'pressurer' },
    { pos: [0.5, 0, -21.0], weapon: 'smg', roleHint: 'suppressor' },
    { pos: [2.8, 0, -26.0], weapon: 'pistol', roleHint: 'flanker' },
  ],
  reinforcements: {
    afterKills: 4,
    spawns: [
      { pos: [-10.8, 0, -14.2], weapon: 'pistol', roleHint: 'flanker' },
      { pos: [10.8, 0, 10.2], weapon: 'katana', roleHint: 'pressurer' },
    ],
  },
};
