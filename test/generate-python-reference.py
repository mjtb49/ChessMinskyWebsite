"""Generate non-SVG fixtures with the Python builder and current component templates."""

import argparse
import os
import pathlib
import sys
import types


drawsvg = types.ModuleType("drawsvg")
sys.modules["drawsvg"] = drawsvg
spatial = types.ModuleType("scipy.spatial")
spatial.ConvexHull = lambda points: types.SimpleNamespace(points=points, vertices=[])
scipy = types.ModuleType("scipy")
scipy.spatial = spatial
sys.modules["scipy"] = scipy
sys.modules["scipy.spatial"] = spatial


def prime(index):
    candidate = 2
    found = 0
    while True:
        if all(candidate % divisor for divisor in range(2, int(candidate ** 0.5) + 1)):
            found += 1
            if found == index:
                return candidate
        candidate += 1


sympy = types.ModuleType("sympy")
sympy.prime = prime
sys.modules["sympy"] = sympy

WORKSPACE = pathlib.Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument(
    "--source-root",
    type=pathlib.Path,
    default=WORKSPACE.parent,
    help="Directory containing MachineBuilder.py and Minsky Machines (default: parent of this checkout)",
)
ROOT = parser.parse_args().source_root.resolve()
if not (ROOT / "MachineBuilder.py").is_file():
    parser.error("MachineBuilder.py was not found; pass --source-root pointing to the Python checkout")
sys.path.insert(0, str(ROOT))

# Both implementations must use this checkout's current component templates.
os.environ["MINSKY_COMPONENT_ROOT"] = str(WORKSPACE / "data" / "components")

from MachineBuilder import PipeMode, StateMachineBuilder  # noqa: E402
from MinskyMachine import MinskyMachine  # noqa: E402
from State import State  # noqa: E402


def load_machine(name):
    namespace = {}
    source = (ROOT / "Minsky Machines" / f"{name}.txt").read_text(encoding="utf-8")
    exec(source, {"MinskyMachine": MinskyMachine, "State": State}, namespace)
    return next(iter(namespace.values()))


def main():
    output = pathlib.Path(__file__).parent / "reference"
    output.mkdir(exist_ok=True)
    cases = [
        ("Simple INC", "small_example_inc", True),
        ("Simple JZDEC", "small_example_dec", True),
        ("Simple BLACK_IO", "small_example_black_io", True),
        ("Simple WHITE_IO", "small_example_white_io", True),
        ("Nice machine", "nice_machine", False),
        ("Nice machine small", "nice_machine_small", False),
    ]
    previous = pathlib.Path.cwd()
    try:
        os.chdir(ROOT)
        for machine_name, output_name, fifty_move_rule in cases:
            builder = StateMachineBuilder(load_machine(machine_name))
            builder.build(pipe_mode=PipeMode.BUILD, fifty_move_rule=fifty_move_rule)
            builder.save_over(output / f"{output_name}.txt")
    finally:
        os.chdir(previous)


if __name__ == "__main__":
    main()
