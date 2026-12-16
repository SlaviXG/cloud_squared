"""Regenerate the four preview results from their checked-in experiment requests."""

import json
from pathlib import Path

from physics import run_experiments

OUTPUT = Path(__file__).parent / "fixtures"


def main():
    requests = [
        OUTPUT / f"{level}{suffix}.spec.json"
        for level in (850, 700)
        for suffix in (".forward", "")
    ]
    specs = [json.loads(path.read_text()) for path in requests]
    for path, result in zip(requests, run_experiments(specs), strict=True):
        if result["status"] != "complete" or result["data_kind"] != "synthetic":
            raise RuntimeError(
                f"Unexpected preview result for {path}: {result['warnings']}"
            )
        # Committed examples are reproducible. Live CLI runs retain measured timings.
        result["timing"] = {"load_s": None, "compute_s": None}
        output = path.with_name(path.name.replace(".spec.", ".result."))
        output.write_text(json.dumps(result, allow_nan=False) + "\n")


if __name__ == "__main__":
    main()
