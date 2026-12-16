"""JSON in on stdin, one JSON object out on stdout. Errors print {"error": ...}."""

import json
import sys

from .core import PlannerError, explain, plan, summarize


def handle(request):
    if not isinstance(request, dict):
        raise PlannerError("Send a JSON object.")
    mode = request.get("mode")
    if mode == "plan":
        return plan(request.get("messages"), locked=request.get("locked") or None)
    if mode == "explain":
        results = request.get("results")
        if not isinstance(results, list) or not results:
            raise PlannerError("explain needs computed results.")
        summary = summarize(results, request.get("receptor_box") or None)
        reply = explain(request.get("question") or "", summary)
        return {**reply, "summary": summary}
    raise PlannerError("mode must be 'plan' or 'explain'.")


def main():
    try:
        output = handle(json.load(sys.stdin))
    except PlannerError as error:
        output = {"error": str(error)}
    except json.JSONDecodeError:
        output = {"error": "The planner request was not valid JSON."}
    except Exception as error:  # Never crash the dev server route.
        output = {"error": f"Planner failed: {type(error).__name__}: {error}"}
    print(json.dumps(output, allow_nan=False))


if __name__ == "__main__":
    main()
