# Villager AI: urgency scores plus Traces, no reinforcement learning

The concept left the AI approach open between reinforcement learning, pheromones, ant-colony algorithms, or a mix. We decided: each Villager picks the action whose Need is most urgent (a hand-tuned score), collective information travels as Traces and Trails left on the ground, and each People shares one Known World that every Villager updates at once. We chose this because behaviour stays readable, can be tuned by hand, can explain itself in the inspection panel, and is cheap enough for 300 Villagers in a browser.

## Considered Options

- **Reinforcement learning.** Rejected: it needs long training outside the game, every rule change means retraining, and the result cannot explain why a Villager did something, which the indirect-control design depends on.
- **Traces only (pure ant colony).** Rejected: personal Needs, family, and Jobs are hard to express, and Villagers stop feeling human.
- **Per-Villager knowledge.** Rejected: heavy with hundreds of Villagers, and the Player cannot tell why one of them "does not know" something.

## Consequences

- Every behaviour is designed and scored by hand, and must be able to state its reason.
- News travels instantly inside a People. This is a known loss of realism, accepted for simplicity.
