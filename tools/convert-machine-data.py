"""One-time migration helper for the original Python machine-description files."""

import ast
import json
import pathlib
import sys


def decode(node):
    if isinstance(node, ast.Constant):
        return node.value
    if isinstance(node, (ast.List, ast.Tuple)):
        return [decode(item) for item in node.elts]
    if isinstance(node, ast.Dict):
        return [[decode(key), decode(value)] for key, value in zip(node.keys, node.values)]
    if isinstance(node, ast.Attribute) and isinstance(node.value, ast.Name) and node.value.id == "State":
        state_values = {
            "WHITE_IO": "readwhite",
            "JZ_DEC": "jump if zero & decrement",
            "INC": "increment",
            "BLACK_IO": "readblack",
            "HALT": "halt",
            "DEC": "decrement",
            "JZ": "jump if zero",
        }
        return state_values[node.attr]
    raise ValueError(f"Unsupported expression in machine description: {ast.dump(node)}")


def convert(source_path):
    tree = ast.parse(source_path.read_text(encoding="utf-8"), filename=str(source_path))
    assignment = next(
        node for node in tree.body
        if isinstance(node, (ast.Assign, ast.AnnAssign))
    )
    value = assignment.value
    if not isinstance(value, ast.Call) or not isinstance(value.func, ast.Name) or value.func.id != "MinskyMachine":
        raise ValueError(f"Expected a MinskyMachine assignment in {source_path}")

    variable = assignment.targets[0].id if isinstance(assignment, ast.Assign) else assignment.target.id
    states = decode(value.args[0])
    keywords = {keyword.arg: decode(keyword.value) for keyword in value.keywords}
    return {
        "name": variable,
        "states": [{"name": str(name), "instruction": instruction} for name, instruction in states],
        "start": str(keywords["start"]),
        "registers": [[str(name), initial] for name, initial in keywords["registers"]],
        "defaultInputRegister": str(keywords.get("default_input_register", 0)),
    }


def main():
    source_dir = pathlib.Path(sys.argv[1])
    output_dir = pathlib.Path(sys.argv[2])
    output_dir.mkdir(parents=True, exist_ok=True)
    for source_path in sorted(source_dir.glob("*.txt")):
        data = convert(source_path)
        target = output_dir / f"{source_path.stem}.json"
        target.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8")
        print(target.name)


if __name__ == "__main__":
    main()
