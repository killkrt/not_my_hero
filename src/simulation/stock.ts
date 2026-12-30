import type { Building, Resource } from './state';

/**
 * Take one unit of a Resource out of a Building. Returns false, and takes
 * nothing, when the Building holds none.
 */
export function takeResource(building: Building, resource: Resource): boolean {
  const resources: { [R in Resource]: number } = building.resources;
  if (resources[resource] < 1) return false;
  resources[resource] -= 1;
  return true;
}
