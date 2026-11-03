# White queen release results

The current audit is being regenerated after the final policy and criterion
changes. Its results will be inserted here when collection and replay finish.

- [White response priorities](white-guardian-roles.md) gives the exact response order.
- [Square and piece exceptions](white-guardian-exceptions.md) lists the authored rules.
- [Black deviation testing](black-deviations.md) defines regions, arrival criteria,
  fixture types, outcomes and search limits.

A release branch ends at the first actual move by a non-state queen or a terminal
king capture. The audit checks local Black replies in its supplied geometry;
missing context and unfinished frontiers are not successful proofs. The two JZ conditions are both critical pawns present and both absent.

The preserved extended pipe-crossing archive is unchanged and is not part of
this refresh.
