"""Run a local ExperimentSpec and emit an ExperimentResult on stdout."""

import argparse
import json
from functools import partial
from pathlib import Path

from . import load_winds, run_experiments


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("spec", type=Path)
    parser.add_argument("--data-dir", type=Path, default=Path("data"))
    args = parser.parse_args()
    spec = json.loads(args.spec.read_text())
    loader = partial(load_winds, directory=args.data_dir)
    result = next(run_experiments([spec], loader=loader))
    print(json.dumps(result, allow_nan=False))


if __name__ == "__main__":
    main()
