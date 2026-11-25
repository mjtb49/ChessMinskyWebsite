# Infinite-chess Minsky machine viewer

Build and explore the infinite-chess construction that simulates a three-register
Minsky machine. The project includes machine playback, deviation audits, and
interactive component tools.

Run `npm run web` from the project root to serve the existing `dist/` website at
[http://127.0.0.1:4173/](http://127.0.0.1:4173/). It uses Node.js built-in modules;
no package installation is needed. This command serves the website without
rebuilding its data. Press **Ctrl+C** to stop the server.

Opening the default machine through its first move downloads **0.120 MB with
gzip**, or **0.471 MB** from an uncompressed host. The review tools load on
demand. [Download measurements](docs/lazy-generation.md#main-viewer-download)

| Web GUI | Purpose |
| --- | --- |
| [Machine viewer](http://127.0.0.1:4173/) | Open examples or create a machine, inspect the full position, and use unified manual or automatic playback on the main line and supported deviation responses. |
| [White deviations](http://127.0.0.1:4173/white-deviation-review.html) | Inspect White deviations and Black responses; play component examples, author capture trees, and review or export annotations. |
| [Black deviation review](http://127.0.0.1:4173/black-deviation-review.html) | Inspect capture and queen-release results, replay retained witnesses, inspect White capture restrictions, and read the archived pipe-crossing evidence. |
| [Black deviation sandbox](http://127.0.0.1:4173/black-deviation-sandbox.html) | Experiment with Black moves or passes and White's local responses, with exterior queen placement, Undo/Redo, region overlays and White capture restrictions. |
| [White guardian inspector](http://127.0.0.1:4173/white-guardian-review.html) | Inspect White roles, direct and reserve support, capture priority, restrictions, and the guardians of any piece. |
| [Victory march replays](http://127.0.0.1:4173/victory-march-review.html) | Inspect the first king capture on either branch of a two-HALT machine, or jump to Black’s blocks and interceptions in games with up to 20 states. |

Start with the [project overview](docs/overview.md) for architecture, commands and
the test matrix. The current policy references are [White deviations and Black
responses](docs/white-deviations.md), [White guardian roles](docs/white-guardian-roles.md)
and [authored exceptions](docs/white-guardian-exceptions.md). [Black deviations](docs/black-deviations.md)
defines test regions, criteria and audit workflows; the [standard](docs/black-deviation-results.md)
and [queen-release](docs/white-queen-release-results.md) results record their saved
evidence and remaining limits.
