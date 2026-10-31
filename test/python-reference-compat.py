"""Adapt the original Python builder to the website's current component layout.

The original geometry, pipe construction, machine conversion, and serialization
stay in the external Python implementation. This compatibility layer supplies
renamed template paths, manuscript Bishop Lock placement, shared boundary pawns,
and the Black input block's two ports.
It never reads generated JavaScript positions or imports JavaScript code.
"""

import builtins
import importlib.util
import inspect
import pathlib
import re
import sys
import textwrap


def load_python_builder(source_root, component_root):
    aliases = {
        "BLACK State Top.txt": "black_input_state_top.txt",
        "BLACK State Middle.txt": "black_input_state_middle.txt",
        "BLACK State Bottom.txt": "black_input_state_bottom.txt",
        "Black Input Block.txt": "black_input_gate.txt",
        "JZ Block.txt": "jz.txt",
        "Critical Pipe Crossing L.txt": "pipe_l_leak.txt",
        "Safe Pipe Crossing L.txt": "pipe_l_no_leak.txt",
        "Critical Pipe Crossing R.txt": "pipe_r_leak.txt",
        "Safe Pipe Crossing R.txt": "pipe_r_no_leak.txt",
        "50-Move-Rule Gate.txt": "fifty_move_rule_gate.txt",
        # The legacy door spacer is replaced by the Bishop Lock in the adapter below.
        "Transition Exit Pipe.txt": "bishop_lock.txt",
    }
    templates = {path.name.casefold(): path for path in component_root.rglob("*.txt")}

    def open_template(filename, *args, **kwargs):
        path = pathlib.Path(filename)
        if path.parts[0] == "Chess Components":
            # External Python sources retain their historical template names.
            stem = pathlib.Path(aliases.get(path.name, path.name)).stem.casefold().replace("50", "fifty")
            name = re.sub(r"[^a-z]+", "_", stem).strip("_") + ".txt"
            if name not in templates:
                raise FileNotFoundError(f"No current component for {filename}")
            filename = templates[name]
        return builtins.open(filename, *args, **kwargs)

    spec = importlib.util.spec_from_file_location("MachinePieces", source_root / "MachinePieces.py")
    pieces = importlib.util.module_from_spec(spec)
    pieces.open = open_template
    sys.modules["MachinePieces"] = pieces
    spec.loader.exec_module(pieces)
    if not hasattr(pieces, "BISHOP_LOCK"):
        pieces.BISHOP_LOCK = pieces.load_machine_piece_type_from_file(
            str(component_root / "transitions" / "bishop_lock.txt")
        )
    if pieces.FIFTY_MOVE_RULE_START.mark is None:
        starts = [
            point for point, piece in pieces.FIFTY_MOVE_RULE_START.pieces.items()
            if piece == "queensW" and pieces.FIFTY_MOVE_RULE.pieces.get(point) != "queensW"
        ]
        if len(starts) != 1:
            raise ValueError("Expected one starting queen in the 50-move START gate")
        pieces.FIFTY_MOVE_RULE_START.mark_point(*starts[0])

    import MachineBuilder as builder

    # Join the two outside BLACK segments explicitly so the generated pipe
    # does not run through the input gate's interior.
    source = textwrap.dedent(inspect.getsource(builder.StateMachineBuilder.make_pipes))
    before = """            top_pipe = segment(top_start, middle_top)
            bottom_pipe = segment(middle_bot, bottom_stop)
            point = top_pipe.intersection_point(self.register_diagonals[instruction][0])"""
    after = """            if instruction == DiagonalType.S:
                gate = next(part for part in self.parts
                            if part.type is BLACK_IO_STATE_BLOCK
                            and part.get_path('pathEntrance', S)[1][0] == top_start[0])
                top_pipes = [segment(top_start, gate.get_path('pathEntrance', S)[1]),
                             segment(gate.get_path('pathExit', S)[1], middle_top)]
            else:
                top_pipes = [segment(top_start, middle_top)]
            bottom_pipe = segment(middle_bot, bottom_stop)
            point = next((point for pipe in top_pipes
                          if (point := pipe.intersection_point(self.register_diagonals[instruction][0])) is not None), None)"""
    before = textwrap.indent(before, "        ")
    after = textwrap.indent(after, "        ")
    if source.count(before) != 1:
        raise ValueError("Unsupported Python make_pipes implementation: missing BLACK pipe anchor")
    source = source.replace(before, after, 1)
    source = source.replace("                    self.pipes.append(top_pipe)", "                    self.pipes.extend(top_pipes)", 1)
    namespace = dict(vars(builder))
    exec(compile(source, "<current Black input block port adapter>", "exec"), namespace)
    builder.StateMachineBuilder.make_pipes = namespace["make_pipes"]

    # Keep the door adapter's source explicit and independent of JS generation.
    builder.StateMachineBuilder.add_transition_doors = make_transition_doors(builder)
    install_shared_pawn_adapter(builder, pieces)
    return builder


def install_shared_pawn_adapter(builder, pieces):
    """Count and serialize shared transition seam pawns only once."""
    junctions = set()
    for name in ("TRANSITION_ENTRANCES", "TRANSITION_ENTRANCES_WHITE_IO", "TRANSITION_EXITS", "TRANSITION_EXITS_WHITE_IO"):
        junctions.update(getattr(builder, name).values())
    junctions.update(getattr(builder, name) for name in ("CROSSING", "TURN_LEFT", "TURN_RIGHT", "MERGE_LEFT", "MERGE_RIGHT"))
    original_add_piece = builder.StateMachineBuilder.add_piece
    original_serialize = pieces.MachinePiece.to_naviary_string

    def add_piece(self, piece, precise_intersection_check=False):
        shared = set()
        if piece.type in junctions:
            if not hasattr(self, "_transition_boundary_pawns"):
                self._transition_boundary_pawns = {}
            for (x, y), name in piece.type.pieces.items():
                if x not in (0, piece.width - 1) and y not in (0, piece.height - 1):
                    continue
                square = (x + piece.min_x, y + piece.min_y)
                if square in self._transition_boundary_pawns:
                    assert name in ("pawnsW", "pawnsB") and self._transition_boundary_pawns[square] == name
                    shared.add(f"{square[0]},{square[1]}")
                else:
                    self._transition_boundary_pawns[square] = name
        piece._shared_boundary_coordinates = shared
        original_add_piece(self, piece, precise_intersection_check)
        self.piece_count -= len(shared)

    def serialize(self):
        text = original_serialize(self)
        shared = getattr(self, "_shared_boundary_coordinates", None)
        return "|".join(token for token in text.split("|") if token[1:] not in shared) if shared else text

    builder.StateMachineBuilder.add_piece = add_piece
    pieces.MachinePiece.to_naviary_string = serialize


def make_transition_doors(module):
    p = module
    N, S, E = p.N, p.S, p.E

    def add_transition_doors(self, transition_entrances, transition_exits):
        entrance_type = p.TRANSITION_ENTRANCES_WHITE_IO[True]
        exit_type = p.TRANSITION_EXITS_WHITE_IO[3]
        horizontal_height = entrance_type.get_path("pathExit", E)[1][1] - entrance_type.get_path("pathEntrance", N)[1][1]
        exit_offset = horizontal_height - (exit_type.get_path("pathEntrance", E)[1][1] - exit_type.get_path("pathExit", S)[1][1])
        lock_ports = p.BISHOP_LOCK.paths["path"][N]
        assert len(lock_ports) == 2 and lock_ports[0][0] == lock_ports[1][0]
        north = max(range(2), key=lambda index: lock_ports[index][1])
        south = 1 - north
        lock_height = lock_ports[north][1] - lock_ports[south][1] + 1
        gate_height = max(gate.get_path("pathEntrance", S)[1][1] - gate.get_path("pathExit", S)[1][1] + 1
                          for gate in (p.FIFTY_MOVE_RULE, p.FIFTY_MOVE_RULE_START))
        exit_height = lock_height + gate_height if self.fifty_move_rule else lock_height
        corridor_clearance = (p.TRANSITION_HORIZONTAL_WHITE_IO.get_path("pathEntrance", E)[1][1] - horizontal_height
                              if any(state[0] == p.State.WHITE_IO for state in self.states) else 0)
        entrance_y = max(top.max_y for top in self.top_blocks.values()) + max(lock_height, exit_height - exit_offset, corridor_clearance)

        def add_lock(part, path_type, direction):
            x, y = part.get_path(path_type, direction)[1]
            lock = p.BISHOP_LOCK.make_with_path_at_point(x, y - 1, "path", N, north)
            self.add_piece(lock)
            return lock.get_path("path", N, south)[1]

        def add_door(index, kind, direction, path_index=None):
            upward = direction == N
            path_type = "pathEntrance" if upward else "pathExit"
            top_port = self.top_blocks[index].get_path("pathExit" if upward else "pathEntrance", direction, path_index)[1]
            door = kind.make_with_path_at_point(top_port[0], entrance_y + (0 if upward else exit_offset), path_type, direction)
            self.add_piece(door)
            south_port = add_lock(door, path_type, direction)
            if not upward and self.fifty_move_rule:
                gate_type = p.FIFTY_MOVE_RULE_START if index == self.start_index else p.FIFTY_MOVE_RULE
                gate = gate_type.make_with_path_at_point(south_port[0], south_port[1] - 1, "pathEntrance", S)
                self.add_piece(gate)
                if index == self.start_index:
                    self.white_queen_start_pos = gate.get_mark()
                south_port = gate.get_path("pathExit", S)[1]
            assert south_port[0] == top_port[0] and south_port[1] > top_port[1]
            if south_port[1] > top_port[1] + 1:
                self.pipes.append(p.segment(top_port, south_port) if upward else p.segment(south_port, top_port))
            return door

        exit_types = [0] * len(self.states)
        for index, state in enumerate(self.states):
            if state[0] == p.State.JZ_DEC:
                exit_types[state[2][0]] |= 1 if index < state[2][0] else 2
                exit_types[state[3][0]] |= 1 if index <= state[3][0] else 2
            elif state[0] in (p.State.INC, p.State.WHITE_IO):
                exit_types[state[2][0]] |= 1 if index <= state[2][0] else 2
            elif state[0] == p.State.BLACK_IO:
                exit_types[state[1][0]] |= 1 if index <= state[1][0] else 2

        for index, state in enumerate(self.states):
            exits = p.TRANSITION_EXITS_WHITE_IO if state[0] == p.State.WHITE_IO else p.TRANSITION_EXITS
            output = add_door(index, exits[exit_types[index]], S)
            if state[0] == p.State.HALT:
                inputs = []
            elif state[0] == p.State.JZ_DEC:
                zero, positive = state[2][0], state[3][0]
                input_zero = add_door(index, p.TRANSITION_ENTRANCES[zero > index], N, 1)
                input_positive = add_door(index, p.TRANSITION_ENTRANCES[positive >= index], N, 0)
                inputs = [(input_zero, zero, zero > index), (input_positive, positive, positive >= index)]
            else:
                target = state[1][0] if state[0] == p.State.BLACK_IO else state[2][0]
                entrances = p.TRANSITION_ENTRANCES_WHITE_IO if state[0] == p.State.WHITE_IO else p.TRANSITION_ENTRANCES
                entry = add_door(index, entrances[target >= index], N)
                inputs = [(entry, target, target >= index)]
                if state[0] == p.State.WHITE_IO:
                    h1 = entry.attach_to_path(p.TRANSITION_HORIZONTAL_WHITE_IO, "pathExit", E)
                    h2 = h1.attach_to_path(p.TRANSITION_HORIZONTAL_WHITE_IO, "pathExit", E)
                    self.add_piece(h1)
                    self.add_piece(h2)
            transition_entrances.append(inputs)
            transition_exits.append(output)
        if not self.fifty_move_rule:
            self.white_queen_start_pos = transition_exits[self.start_index].get_mark()
            self.add_piece(p.WHITE_QUEEN.make(*self.white_queen_start_pos), precise_intersection_check=True)

    return add_transition_doors
