# Simulation separate from rendering

The world (Villagers, Resources, time, threats) is a module of its own that advances in fixed steps, knows nothing about Three.js or the browser, and takes all randomness from a seeded generator. Rendering only draws the state the simulation exposes. We chose this so that the rules can be tested automatically without a browser, game speed is just more steps per frame, and the same seed always gives the same map.

## Considered Options

- **Logic inside the 3D objects.** Faster to write at first, but hard to test and to optimise with 300 Villagers at 4x speed.
- **Simulation in a parallel worker from day one.** Rejected for now: it adds data-exchange complexity before any measurement shows it is needed. The separation keeps this door open.

## Consequences

- Anything the Player can see must pass through a defined simulation state; rendering never holds game facts of its own.
- The seeded, fixed-step design gives repeatable runs for tests. It is not a promise of multiplayer (see ADR 0004).
