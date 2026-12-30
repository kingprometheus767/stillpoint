import { LEVEL_ATRIUM } from './atrium.ts';
import { LEVEL_CITADEL } from './citadel.ts';
import { LEVEL_COURTYARD } from './courtyard.ts';
import { LEVEL_GALLERY } from './gallery.ts';
import { LEVEL_PENTHOUSE } from './penthouse.ts';
import { LEVEL_PRISM } from './prism.ts';
import { LEVEL_REACTOR } from './reactor.ts';
import { LEVEL_ROOFTOP } from './rooftop.ts';
import { LEVEL_SUBWAY } from './subway.ts';
import { LEVEL_TRANSIT } from './transit.ts';
import type { LevelDef } from './types.ts';

export const LEVELS: LevelDef[] = [
  LEVEL_ATRIUM,
  LEVEL_SUBWAY,
  LEVEL_GALLERY,
  LEVEL_ROOFTOP,
  LEVEL_COURTYARD,
  LEVEL_PENTHOUSE,
  LEVEL_TRANSIT,
  LEVEL_PRISM,
  LEVEL_REACTOR,
  LEVEL_CITADEL,
];

export function getLevel(id: number): LevelDef {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}
