import type { LevelDef } from './types.ts';

export const LEVEL_GALLERY: LevelDef = {
  id: 3,
  name: 'THE BRUTALIST GALLERY',
  subtitle: 'Sector 03 — Pavilion Mezzanine',
  bounds: { min: [-20, 0, -20], max: [20, 8, 20] },
  sunDir: [-0.42, 0.80, 0.42],
  maxFireTokens: 3,
  playerSpawn: { pos: [0, 0, 16], yaw: 0 },
  playerWeapon: null,
  boxes: [
    // Ground floor
    { min: [-20, -0.5, -20], max: [20, 0, 20], kind: 'floor', finish: 'concrete' },

    // Perimeter walls (7.5m high)
    { min: [-20.6, 0, -20.6], max: [20.6, 7.5, -20], kind: 'wall', finish: 'white' },
    { min: [-20.6, 0, 20], max: [20.6, 7.5, 20.6], kind: 'wall', finish: 'white' },
    { min: [-20.6, 0, -20], max: [-20, 7.5, 20], kind: 'wall', finish: 'white' },
    { min: [20, 0, -20], max: [20.6, 7.5, 20], kind: 'wall', finish: 'white' },

    // Dark baseboard trim
    { min: [-20, 0, -20], max: [20, 0.22, -19.92], kind: 'trim', finish: 'dark' },
    { min: [-20, 0, 19.92], max: [20, 0.22, 20], kind: 'trim', finish: 'dark' },
    { min: [-20, 0, -20], max: [-19.92, 0.22, 20], kind: 'trim', finish: 'dark' },
    { min: [19.92, 0, -20], max: [20, 0.22, 20], kind: 'trim', finish: 'dark' },

    // Upper balcony slab (y = 3.2..3.5): North wing & East wing (4.5m deep)
    { min: [-20, 3.2, -20], max: [20, 3.5, -15.5], kind: 'floor', finish: 'white' },
    { min: [15.5, 3.2, -15.5], max: [20, 3.5, 10.0], kind: 'floor', finish: 'white' },
    // Dark edge fascia under balcony
    { min: [-20, 3.16, -15.55], max: [15.55, 3.52, -15.46], kind: 'trim', finish: 'dark' },
    { min: [15.46, 3.16, -15.5], max: [15.55, 3.52, 10.0], kind: 'trim', finish: 'dark' },

    // Support pillars under balcony
    { min: [-12.0, 0, -16.4], max: [-11.0, 3.2, -15.5], kind: 'pillar', finish: 'white' },
    { min: [-0.5, 0, -16.4], max: [0.5, 3.2, -15.5], kind: 'pillar', finish: 'white' },
    { min: [10.0, 0, -16.4], max: [11.0, 3.2, -15.5], kind: 'pillar', finish: 'white' },
    { min: [15.5, 0, -6.5], max: [16.4, 3.2, -5.5], kind: 'pillar', finish: 'white' },
    { min: [15.5, 0, 5.0], max: [16.4, 3.2, 6.0], kind: 'pillar', finish: 'white' },

    // Landing slab connecting west ramp top to north balcony
    { min: [-20, 3.2, -15.5], max: [-16.0, 3.5, -12.0], kind: 'floor', finish: 'white' },

    // Balcony glass parapets (1.1m high, breakable!)
    { min: [-15.8, 3.5, -15.65], max: [-6.0, 4.6, -15.5], kind: 'glass', id: 'parapet_n1' },
    { min: [-5.6, 3.5, -15.65], max: [5.6, 4.6, -15.5], kind: 'glass', id: 'parapet_n2' },
    { min: [6.0, 3.5, -15.65], max: [15.5, 4.6, -15.5], kind: 'glass', id: 'parapet_n3' },
    { min: [15.5, 3.5, -15.3], max: [15.65, 4.6, -3.5], kind: 'glass', id: 'parapet_e1' },
    { min: [15.5, 3.5, -3.1], max: [15.65, 4.6, 8.0], kind: 'glass', id: 'parapet_e2' },

    // Concrete balcony half-cover blocks so snipers can crouch/peek
    { min: [-10.0, 3.5, -17.8], max: [-8.0, 4.45, -17.0], kind: 'cover', finish: 'concrete' },
    { min: [2.0, 3.5, -17.8], max: [4.0, 4.45, -17.0], kind: 'cover', finish: 'concrete' },
    { min: [17.0, 3.5, -4.0], max: [17.8, 4.45, -2.0], kind: 'cover', finish: 'concrete' },

    // Ground-floor brutalist sculpture monoliths & plinths (full & half cover)
    { min: [-1.5, 0, 12.2], max: [1.5, 0.95, 13.4], kind: 'cover', finish: 'concrete' }, // spawn plinth (shotgun on it)
    { min: [-9.0, 0, 4.5], max: [-5.8, 1.15, 6.0], kind: 'cover', finish: 'concrete' },
    { min: [5.5, 0, 3.5], max: [8.0, 2.8, 5.2], kind: 'pillar', finish: 'white' },
    { min: [-4.5, 0, -5.0], max: [-2.0, 3.1, -3.0], kind: 'pillar', finish: 'white' },
    { min: [3.2, 0, -8.5], max: [7.0, 1.1, -7.0], kind: 'cover', finish: 'concrete' },
    { min: [-12.5, 0, -7.0], max: [-9.8, 1.1, -5.5], kind: 'cover', finish: 'concrete' },
    { min: [9.5, 0, -11.5], max: [11.5, 2.6, -9.8], kind: 'pillar', finish: 'white' },

    // Ground-floor glass partitions (2.5m high, 3.6m wide)
    { min: [-5.6, 0, 4.8], max: [-2.0, 2.5, 4.96], kind: 'glass', id: 'part_g1' },
    { min: [1.8, 0, -0.5], max: [5.4, 2.5, -0.34], kind: 'glass', id: 'part_g2' },
    { min: [-9.4, 0, -1.8], max: [-9.24, 2.5, 1.8], kind: 'glass', id: 'part_g3' },
    { min: [8.4, 0, -4.8], max: [12.0, 2.5, -4.64], kind: 'glass', id: 'part_g4' },

    // Overhead skylight beams
    { min: [-20, 7.05, -12], max: [20, 7.5, -11.2], kind: 'beam', finish: 'white' },
    { min: [-20, 7.05, -4], max: [20, 7.5, -3.2], kind: 'beam', finish: 'white' },
    { min: [-20, 7.05, 4], max: [20, 7.5, 4.8], kind: 'beam', finish: 'white' },
    { min: [-20, 7.05, 12], max: [20, 7.5, 12.8], kind: 'beam', finish: 'white' },
    { min: [-8, 7.05, -20], max: [-7.2, 7.5, 20], kind: 'beam', finish: 'white' },
    { min: [7.2, 7.05, -20], max: [8, 7.5, 20], kind: 'beam', finish: 'white' },
  ],
  ramps: [
    // West ramp rising from z=-1 (y=0) to z=-12 (y=3.5) up to west landing/north balcony
    { min: [-20, -12.0], max: [-16.0, -1.0], y0: 3.5, y1: 0, axis: 'z' },
    // East ramp rising from z=19 (y=0) to z=10 (y=3.5) up to east balcony
    { min: [15.5, 10.0], max: [20, 19.0], y0: 3.5, y1: 0, axis: 'z' },
  ],
  items: [
    { type: 'shotgun', pos: [0.0, 1.2, 12.8] },
    { type: 'dual', pos: [-5.6, 0.25, 11.2] },
    { type: 'shuriken', pos: [-7.4, 1.38, 5.2] },
    { type: 'monitor', pos: [5.0, 1.42, -7.8] },
    { type: 'revolver', pos: [-11.2, 1.32, -6.2] },
    { type: 'railgun', pos: [17.4, 4.68, -3.0] },
  ],
  enemies: [
    { pos: [-7.0, 0, 1.0], weapon: 'pistol', roleHint: 'flanker' },
    { pos: [4.2, 0, 2.0], weapon: 'shotgun', roleHint: 'pressurer' },
    { pos: [-1.5, 0, -9.5], weapon: 'pistol', roleHint: 'flanker' },
    { pos: [11.0, 0, -2.0], weapon: null, roleHint: 'pressurer' },
    { pos: [-11.0, 0, -12.0], weapon: 'smg', roleHint: 'suppressor' },
    // Two balcony suppressors
    { pos: [-5.0, 3.5, -17.5], weapon: 'smg', roleHint: 'suppressor' },
    { pos: [17.5, 3.5, -6.5], weapon: 'pistol', roleHint: 'suppressor' },
  ],
  reinforcements: {
    afterKills: 4,
    spawns: [
      { pos: [-17.5, 0, 12.0], weapon: 'pistol', roleHint: 'flanker' },
      { pos: [10.0, 3.5, -17.8], weapon: 'smg', roleHint: 'suppressor' },
      { pos: [-1.0, 0, -12.0], weapon: 'katana', roleHint: 'pressurer' },
    ],
  },
};
