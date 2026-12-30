# Hidden fine grid under free-form terrain

The game must look free-form, like Foundation: no visible grid, Buildings and Villagers at any position and rotation, Zones painted with a brush. Underneath, we keep an invisible fine grid (cells of about 1 m) that holds terrain height, Zone Type, Trail wear, Traces, and walking cost, and pathfinding runs on it. We chose this because brush-painted Zones, Trails that grow from foot traffic, and terrain that Deities raise and lower are all simple and fast as per-cell fields, while the look stays organic.

## Considered Options

- **Visible square or hex grid.** Simplest of all, but rejected: the squared-off look is exactly what the game wants to avoid.
- **No grid at all** (Zones as curves, pathfinding on a triangle mesh). Rejected: the mesh has to be rebuilt whenever the terrain changes shape, and Trails and Traces would still need some field to live in.

## Consequences

- Rendering must smooth Zone and Trail edges so the cells do not show up close.
- Building placement is free, but a Building's footprint is stamped onto the cells to block walking and building.
