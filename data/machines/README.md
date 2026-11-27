# Machine catalogue

Each directory pairs an executable JSON program with a guide to its starting
position, instructions and outcome. For a first example, try the **four-state
machine**. One short run shows how a register test lets Black and White each
enter a number before the machine halts.

### Instructions and small positions

| Machine | What to follow | States / registers |
| --- | --- | ---: |
| [INC state](inc_state/README.md) | One counter increases forever. | 1 / 3 |
| [JZDEC state](jzdec_state/README.md) | A countdown returns to the same test on both branches. | 1 / 3 |
| [WHITE state](white_state/README.md) | White repeatedly adds a positive input. | 1 / 3 |
| [BLACK state](black_state/README.md) | Black repeatedly replaces a register's value. | 1 / 3 |
| [Four-state machine](four_state_machine/README.md) | Black sets R1, then White adds to it before the countdown reaches HALT. | 4 / 3 |
| [Example Machine 1](example_machine_1/README.md) | White adds to one counter, while a test on another decides whether Black gets a turn. | 5 / 3 |
| [Example Machine 2](example_machine_2/README.md) | White adds to R2. The countdown starts empty, so Black gets no turn in the supplied position. | 4 / 3 |
| [Example Machine 3](example_machine_3/README.md) | R2 counts increments, and R3 counts Black inputs. The White input state has no incoming jump. | 6 / 3 |

### Number and board games

| Machine | What determines the outcome | States / registers |
| --- | --- | ---: |
| [Number game](number_game/README.md) | White's number must be at least Black's for the machine to halt. | 9 / 3 |
| [Collatz conjecture true](collatz_true/README.md) | Black chooses the starting number. White needs its trajectory to reach 1. | 13 / 3 |
| [Collatz conjecture false](collatz_false/README.md) | White enters a candidate on R1. The machine saves it before Black enters the inspection budget on R1. | 18 / 3 |
| [Tic-tac-toe, Andreas](tic_tac_toe_andreas/README.md) | Each board square has its own register. | 207 / 11 |
| [Tic-tac-toe, Earth](tic_tac_toe_earth/README.md) | A single integer stores the board using nine ternary digits. | 5,459 / 5 |
| [Game value ω to the ω](game_value_omega_to_the_omega/README.md) | Black chooses how many smaller tasks replace a task at the next level up. | 27 / 4 |

### Universal constructions

| Machine | What it simulates | States / registers in the JSON |
| --- | --- | ---: |
| [Universal Minsky Machine](universal_minsky_machine/README.md) | A three-register simulation of a 15-state, two-symbol universal Turing machine. | 393 / 3 |
| [Halting Game Simulator](halting_game_simulator/README.md) | A game program receives the players' inputs and tests for a finite win. The chess construction compiles this source to 521 states and three registers. | 49 / 8 |

## Reading a definition

Start at the state named by `start`. The `registers` list supplies its initial
counter values. A transition such as `["5"]` refers to the **state name** in
the JSON. The bundled chess positions label states Z1, Z2 and so on in
physical board order, which can differ from the order of the JSON states.
The viewer calls the default input register R1, then numbers the remaining registers
in their listed order. Each guide identifies the convention it uses.

- **Increment** adds one and follows its single target.
- **Jump if zero & decrement** takes the first target if the counter is zero.
  Otherwise it subtracts one and takes the second target.
- **White input** adds a positive integer chosen by White to the named
  register. **Black input** replaces the input register with a nonnegative
  integer chosen by Black. The short Black instruction uses
  `defaultInputRegister`.
- **Halt** ends the computation. In the manuscript's abstract halting
  game, White wins if the machine halts and Black wins if it runs forever.
  In the corresponding chess position, reaching HALT gives White a winning
  continuation. Black can draw by keeping the computation running.
- Some source programs also use a **zero test** that branches without
  changing its counter, or a **decrement** that subtracts one from a
  positive counter and leaves zero at zero. The
  [machine compiler](../../src/construction/minsky-machine.js) translates
  these instructions when building a three-register program.

## Finding the chess positions

The [viewer](https://mjtb49.github.io/ChessMinskyWebsite/) offers the four
one-state examples, both clock settings of the four-state machine, the two
Collatz games and the two universal constructions. Example Machines 1–3
and Number Game also have named targets in the
[construction CLI](../../tools/construction/build-chess-machines.js).
The remaining guides describe source programs outside the preset menu.
Machine definitions with more than three registers need a suitable reduction
before the chess builder can use them.

From the repository root the following command builds compact copies
of the three numbered examples in `chess_machines/`.

```sh
npm run build -- --compact-only --only example_machine_1,example_machine_2,example_machine_3
```

Run `npm run verify:full` from the repository root to reproduce the piece
counts for both fifty-move-rule settings of the Collatz and universal
constructions. The [project overview](../../docs/overview.md) lists the other
build and playback commands.
