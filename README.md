# Infinite chess and three-register Minsky machines

Interactive companion to *A Counter Machine in Infinite Chess with Finitely Many Pieces* by Matthew Bolan and Andreas Tsevas. Open a machine, step through its instructions on the chessboard, or inspect a recorded deviation. The review tools include the assumptions and search bounds for their examples.

[Read the paper (PDF)](https://mjtb49.github.io/ChessMinskyWebsite/paper/infinite-chess.pdf) · [Browse the source](papers/v1_26dec2026/) · [Download the full source with figures and bibliography (ZIP)](https://mjtb49.github.io/ChessMinskyWebsite/paper/infinite-chess-source.zip)

| Explore on GitHub Pages | What you can do |
| --- | --- |
| [Machine viewer](https://mjtb49.github.io/ChessMinskyWebsite/) | Play a preset or build a machine with your own states, inputs and registers. |
| [White deviations](https://mjtb49.github.io/ChessMinskyWebsite/white-deviation-review.html) | Inspect White departures, Black replies and capture approvals. |
| [Black deviations](https://mjtb49.github.io/ChessMinskyWebsite/black-deviation-review.html) | Inspect the bounded searches and replay witnesses. |
| [Black sandbox](https://mjtb49.github.io/ChessMinskyWebsite/black-deviation-sandbox.html) | Play Black moves or passes and examine White's replies. |
| [White guardians](https://mjtb49.github.io/ChessMinskyWebsite/white-guardian-review.html) | Inspect capture restrictions and the defenders of a square. |
| [Victory march](https://mjtb49.github.io/ChessMinskyWebsite/victory-march-review.html) | Follow a queen release through to a king capture or the first bishop lock. |

The [machine catalogue](data/machines/README.md) explains each program, from the single-instruction examples to the Collatz games and universal machines.

## Run locally

With Node.js 20 or later, run `npm run web` and open [localhost:4173](http://127.0.0.1:4173/). The checkout includes the playable positions and review evidence. No package installation is required.

The [project overview](docs/overview.md) covers the code layout, commands and deployment. See the [manuscript guide](docs/manuscript.md) for the correspondence with the paper, the [state-machine guide](docs/state-machines.md) for control flow, and the [performance measurements](docs/lazy-generation.md) for download sizes.
