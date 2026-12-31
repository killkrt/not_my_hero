/**
 * The Simulation: every game fact and every rule.
 *
 * Its interface has four parts and nothing else:
 *
 * 1. Create a world from a seed and settings: `createWorld`.
 * 2. Submit an Intervention: `world.submit(intervention)`.
 * 3. Advance by exactly one fixed step: `world.advance()`.
 * 4. Read the state, read-only: `world.state`.
 *
 * Rules for everything in this folder (ADR 0002):
 *
 * - No Three.js, no DOM, no system clock, no `Math.random`. All randomness
 *   comes from the generator seeded in `createWorld`.
 * - Every tuning number lives in `Settings`, with a default.
 * - The other modules and the tests import from this file only.
 */
export { createWorld } from './world';
export type { World } from './world';
export { defaultSettings } from './settings';
export type {
  BuildingSettings,
  BuildingsSettings,
  CampSettings,
  ClockSettings,
  ConstructionSettings,
  DeepPartial,
  HutSettings,
  JobSettings,
  MapSettings,
  MovementSettings,
  NeedSettings,
  PlantSettings,
  Settings,
  ShortageSettings,
  SitePreferences,
  TrailSettings,
  VillagerSettings,
} from './settings';
export { terrainHeightAt } from './terrain';
export type {
  BerryBush,
  Building,
  BuildingType,
  Clock,
  Position,
  Resource,
  ResourceCounts,
  Terrain,
  Trails,
  Tree,
  Villager,
  VillagerActivity,
  WorldState,
} from './state';
export { NO_ZONE, zoneCodes, zoneTypeAt, zoneTypes } from './zones';
export type { ZoneField, ZoneType } from './zones';
export type { EraseZone, Intervention, PaintZone } from './interventions';
