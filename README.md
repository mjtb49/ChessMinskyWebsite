# Infinite-chess Minsky machine viewer

Build and explore the infinite-chess construction that simulates a three-register
Minsky machine. The project includes machine playback, deviation audits, and
interactive component tools.

Run `npm run web` from the project root to serve the existing `dist/` website at
[http://127.0.0.1:4173/](http://127.0.0.1:4173/). It uses Node.js built-in modules;
no package installation is needed. This command serves the website without
rebuilding its data. Press **Ctrl+C** to stop the server.

| Web GUI | Purpose |
| --- | --- |
| [Machine viewer](http://127.0.0.1:4173/) | Open examples or create a machine, inspect the full position, play moves, follow the main line, and enable automatic Black or White replies. |
| [White deviations](http://127.0.0.1:4173/white-deviation-review.html) | Inspect White deviations and Black responses; play component examples, author capture trees, and review or export annotations. |
| [Black deviation review](http://127.0.0.1:4173/black-deviation-review.html) | Inspect capture and queen-release results, replay retained witnesses, and read the archived pipe-crossing evidence. |
| [Black deviation sandbox](http://127.0.0.1:4173/black-deviation-sandbox.html) | Experiment with Black moves and White's local responses, with exterior queen placement, Undo/Redo, and entrance/interior overlays. |
| [White guardian inspector](http://127.0.0.1:4173/white-guardian-review.html) | Inspect White roles, direct and reserve support, capture priority, restrictions, and the guardians of any piece. |
