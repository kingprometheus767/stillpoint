import type { BoxDef, LevelDef } from './types.ts';

function perimeter(
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  height: number,
  thickness = 0.6
): BoxDef[] {
  return [
    { min: [minX - thickness, 0, minZ - thickness], max: [maxX + thickness, height, minZ], kind: 'wall', finish: 'white' },
    { min: [minX - thickness, 0, maxZ], max: [maxX + thickness, height, maxZ + thickness], kind: 'wall', finish: 'white' },
    { min: [minX - thickness, 0, minZ], max: [minX, height, maxZ], kind: 'wall', finish: 'white' },
    { min: [maxX, 0, minZ], max: [maxX + thickness, height, maxZ], kind: 'wall', finish: 'white' },
    // Dark baseboard trim
    { min: [minX, 0, minZ], max: [maxX, 0.22, minZ + 0.08], kind: 'trim', finish: 'dark' },
    { min: [minX, 0, maxZ - 0.08], max: [maxX, 0.22, maxZ], kind: 'trim', finish: 'dark' },
    { min: [minX, 0, minZ], max: [minX + 0.08, 0.22, maxZ], kind: 'trim', finish: 'dark' },
    { min: [maxX - 0.08, 0, minZ], max: [maxX, 0.22, maxZ], kind: 'trim', finish: 'dark' },
  ];
}

export const LEVEL_ATRIUM: LevelDef = {
  id: 1,
  name: 'THE ATRIUM',
  subtitle: 'Sector 01 — Reception Hall',
  bounds: { min: [-18, 0, -14], max: [18, 7, 14] },
  sunDir: [0.45, 0.82, 0.35],
  maxFireTokens: 2,
  playerSpawn: { pos: [0, 0, 11], yaw: 0 },
  playerWeapon: 'pistol',
  boxes: [
    // Floor slab
    { min: [-18, -0.5, -14], max: [18, 0, 14], kind: 'floor', finish: 'concrete' },
    ...perimeter(-18, 18, -14, 14, 6.5),

    // Four central architectural pillars
    { min: [-5.6, 0, -3.6], max: [-4.4, 6.5, -2.4], kind: 'pillar', finish: 'white' },
    { min: [4.4, 0, -3.6], max: [5.6, 6.5, -2.4], kind: 'pillar', finish: 'white' },
    { min: [-5.6, 0, 2.4], max: [-4.4, 6.5, 3.6], kind: 'pillar', finish: 'white' },
    { min: [4.4, 0, 2.4], max: [5.6, 6.5, 3.6], kind: 'pillar', finish: 'white' },
    // Dark caps/collars on pillars
    { min: [-5.66, 0, -3.66], max: [-4.34, 0.25, -2.34], kind: 'trim', finish: 'dark' },
    { min: [4.34, 0, -3.66], max: [5.66, 0.25, -2.34], kind: 'trim', finish: 'dark' },
    { min: [-5.66, 0, 2.34], max: [-4.34, 0.25, 3.66], kind: 'trim', finish: 'dark' },
    { min: [4.34, 0, 2.34], max: [5.66, 0.25, 3.66], kind: 'trim', finish: 'dark' },

    // Reception counter (half cover) + backdrop wall segment
    { min: [-3.5, 0, -6.6], max: [3.5, 1.1, -5.4], kind: 'cover', finish: 'concrete' },
    { min: [-3.55, 1.06, -6.65], max: [3.55, 1.12, -5.35], kind: 'trim', finish: 'dark' },
    { min: [-2.8, 0, -9.8], max: [2.8, 3.0, -9.2], kind: 'wall', finish: 'white' },

    // Interior walls at x = ±12 creating flankable side corridors (doorways at z=-6 and z=+5, width 2.4)
    // West wall segments
    { min: [-12.3, 0, -11], max: [-11.7, 5.2, -7.2], kind: 'wall', finish: 'white' },
    { min: [-12.3, 0, -4.8], max: [-11.7, 5.2, 3.8], kind: 'wall', finish: 'white' },
    { min: [-12.3, 0, 6.2], max: [-11.7, 5.2, 11], kind: 'wall', finish: 'white' },
    // East wall segments
    { min: [11.7, 0, -11], max: [12.3, 5.2, -7.2], kind: 'wall', finish: 'white' },
    { min: [11.7, 0, -4.8], max: [12.3, 5.2, 3.8], kind: 'wall', finish: 'white' },
    { min: [11.7, 0, 6.2], max: [12.3, 5.2, 11], kind: 'wall', finish: 'white' },

    // Side corridor decorative lintels
    { min: [-12.3, 3.0, -7.2], max: [-11.7, 5.2, -4.8], kind: 'wall', finish: 'white' },
    { min: [-12.3, 3.0, 3.8], max: [-11.7, 5.2, 6.2], kind: 'wall', finish: 'white' },
    { min: [11.7, 3.0, -7.2], max: [12.3, 5.2, -4.8], kind: 'wall', finish: 'white' },
    { min: [11.7, 3.0, 3.8], max: [12.3, 5.2, 6.2], kind: 'wall', finish: 'white' },

    // Architectural concrete planters (half cover)
    { min: [-9.2, 0, 6.5], max: [-7.8, 0.92, 7.9], kind: 'cover', finish: 'concrete' },
    { min: [7.8, 0, 6.5], max: [9.2, 0.92, 7.9], kind: 'cover', finish: 'concrete' },
    { min: [-9.2, 0, -1.2], max: [-7.8, 0.92, 0.2], kind: 'cover', finish: 'concrete' },
    { min: [7.8, 0, -1.2], max: [9.2, 0.92, 0.2], kind: 'cover', finish: 'concrete' },
    { min: [-8.5, 0, -10.5], max: [-7.1, 0.92, -9.1], kind: 'cover', finish: 'concrete' },
    { min: [7.1, 0, -10.5], max: [8.5, 0.92, -9.1], kind: 'cover', finish: 'concrete' },

    // Low welcome desk cover near player flank
    { min: [-2.0, 0, 6.8], max: [2.0, 0.85, 7.6], kind: 'cover', finish: 'concrete' },

    // Skylight overhead beams (cast crisp striped shadows without blocking sun)
    { min: [-18, 6.1, -9.5], max: [18, 6.5, -8.8], kind: 'beam', finish: 'white' },
    { min: [-18, 6.1, -3.5], max: [18, 6.5, -2.8], kind: 'beam', finish: 'white' },
    { min: [-18, 6.1, 2.5], max: [18, 6.5, 3.2], kind: 'beam', finish: 'white' },
    { min: [-18, 6.1, 8.5], max: [18, 6.5, 9.2], kind: 'beam', finish: 'white' },
    { min: [-12.3, 6.1, -14], max: [-11.7, 6.5, 14], kind: 'beam', finish: 'white' },
    { min: [11.7, 6.1, -14], max: [12.3, 6.5, 14], kind: 'beam', finish: 'white' },
  ],
  ramps: [],
  items: [
    { type: 'bottle', pos: [-1.4, 1.32, -6.0] },
    { type: 'bottle', pos: [1.6, 1.32, -6.0] },
    { type: 'monitor', pos: [0.0, 1.4, -6.0] },
    { type: 'smg', pos: [15.0, 0.25, 0.5] },
    { type: 'revolver', pos: [-15.0, 0.25, 0.5] },
    { type: 'shuriken', pos: [0.0, 1.12, 7.2] },
    { type: 'bottle', pos: [-8.5, 1.15, 7.2] },
  ],
  enemies: [
    { pos: [-2.2, 0, -4.0], weapon: 'pistol', roleHint: 'suppressor' },
    { pos: [6.8, 0, -4.5], weapon: 'pistol', roleHint: 'flanker' },
    { pos: [0.0, 0, -11.5], weapon: 'smg', roleHint: 'suppressor' },
    { pos: [-8.8, 0, -4.2], weapon: 'shotgun', roleHint: 'pressurer' },
    { pos: [2.8, 0, 1.0], weapon: null, roleHint: 'pressurer' },
  ],
  reinforcements: {
    afterKills: 3,
    spawns: [
      { pos: [-15.0, 0, -11.5], weapon: 'pistol', roleHint: 'flanker' },
      { pos: [15.0, 0, -11.5], weapon: 'katana', roleHint: 'pressurer' },
    ],
  },
};
