"""Turn plain-language questions into ExperimentSpecs and explain computed summaries.

Claude proposes experiments through one tool and interprets summaries that the
Python solver computed. It never produces trajectories. Every proposed spec is
checked against the shared schema and the local-run limits before it is shown.
"""

import json
import math
import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

from physics.engine import SCHEMA, validator

ROOT = Path(__file__).resolve().parents[1]
# Sonnet 5.5 plans as reliably here, explains its choice, and answers about 2 s sooner.
DEFAULT_MODEL = "claude-sonnet-5-5"
MAX_TOKENS = 4096
EFFORT = "low"
# Server-side refusal fallback (beta). Only sent for models that accept it.
FALLBACK_BETA = "server-side-fallback-2026-07-01"
FALLBACK_MODELS = {"claude-opus-5-5", "claude-opus-5", "claude-fable-5-1", "claude-fable-5-2"}


def _limit(name, default):
    """Prefer a limit exported by physics/experiments.py, else use our default."""
    try:
        from physics import experiments

        return getattr(experiments, name, default)
    except Exception:  # pragma: no cover - the module is being edited elsewhere
        return default


LEVELS = (850, 700)
MIN_STEP_MINUTES, MAX_STEP_MINUTES = 1, 60
MAX_DURATION_HOURS = _limit("MAX_DURATION_HOURS", 75)
MAX_PARCELS_PER_LEVEL = _limit("MAX_PARCELS", 225)
MAX_SAMPLES = _limit("MAX_SAMPLES", 250_000)

DATASETS = {
    "era5-easter-2024-global": {
        "kind": "historical",
        "start": "2024-03-27T14:00:00Z",
        "end": "2024-03-30T17:00:00Z",
        "box": (-180.0, -90.0, 180.0, 90.0),
        "label": "Historical ERA5 reanalysis, hourly u/v, whole globe",
    },
    "era5-easter-2024-regional": {
        "kind": "historical",
        "start": "2024-03-27T14:00:00Z",
        "end": "2024-03-30T17:00:00Z",
        "box": (-20.0, 20.0, 25.0, 55.0),  # west, south, east, north
        "label": "Historical ERA5 reanalysis, hourly u/v",
    },
    "synthetic-playback": {
        "kind": "synthetic",
        "start": "2024-03-28T12:00:00Z",
        "end": "2024-03-30T12:00:00Z",
        "box": (-30.0, 15.0, 35.0, 60.0),
        "label": "SYNTHETIC analytic winds for UI demos, not observations",
    },
}


class PlannerError(Exception):
    """A failure the caller should show as an error state."""


# ---------------------------------------------------------------- tool schema

_BOX = {
    "type": "object",
    "required": ["west", "south", "east", "north"],
    "properties": {
        "west": {"type": "number", "minimum": -180, "maximum": 180},
        "south": {"type": "number", "minimum": -90, "maximum": 90},
        "east": {"type": "number", "minimum": -180, "maximum": 180},
        "north": {"type": "number", "minimum": -90, "maximum": 90},
        "name": {"type": "string"},
    },
}


def tool_definition():
    """Build the propose_experiments tool from contracts/ExperimentSpec.schema.json."""
    spec_schema = json.loads(SCHEMA.read_text())
    props = json.loads(json.dumps(spec_schema["properties"]))
    props["pressure_hpa"] = {"enum": list(LEVELS)}
    props["dataset_id"] = {"enum": list(DATASETS)}
    props["duration_hours"] = {
        "type": "number",
        "exclusiveMinimum": 0,
        "maximum": MAX_DURATION_HOURS,
    }
    props["step_minutes"] = {
        "type": "number",
        "minimum": MIN_STEP_MINUTES,
        "maximum": MAX_STEP_MINUTES,
    }
    props["release_time_utc"]["description"] = "Required for forward runs."
    props["arrival_time_utc"]["description"] = "Required for backward runs."
    props["initial_particles"]["description"] = (
        "Explicit parcels. Use only for a few named points; otherwise use release_area."
    )
    props["release_area"] = {
        **_BOX,
        "description": "Lon/lat box filled with an even grid of parcel_count parcels.",
        "required": [*_BOX["required"], "parcel_count"],
        "properties": {
            **_BOX["properties"],
            "parcel_count": {
                "type": "integer",
                "minimum": 1,
                "maximum": MAX_PARCELS_PER_LEVEL,
            },
        },
    }
    required = [
        "experiment_id",
        "pressure_hpa",
        "direction",
        "dataset_id",
        "duration_hours",
        "step_minutes",
    ]
    return {
        "name": "propose_experiments",
        "description": (
            "Propose one local batch: one ExperimentSpec per pressure level (one or "
            "two levels) sharing dataset, direction, duration, step and anchor time. "
            "The local solver runs it only after the user presses Run. Give each "
            "experiment either release_area (preferred) or initial_particles."
        ),
        "input_schema": {
            "type": "object",
            "required": ["experiments"],
            "properties": {
                "experiments": {
                    "type": "array",
                    "minItems": 1,
                    "maxItems": 2,
                    "items": {"type": "object", "required": required, "properties": props},
                },
                "receptor_box": {
                    **_BOX,
                    "description": "Optional target region used to score final positions.",
                },
            },
        },
    }


def system_prompt(locked=None):
    lines = [
        "You plan experiments for Cloud², a fixed-pressure parcel trajectory lab.",
        "You turn research questions into ExperimentSpec objects with the "
        "propose_experiments tool. The project's own Python solver computes every "
        "trajectory after the user presses Run. You never produce trajectories, "
        "positions or results yourself, and you never claim an outcome before it "
        "is computed.",
        "",
        "Datasets:",
        "- era5-easter-2024-global: historical ERA5 reanalysis, hourly u/v winds "
        "at 850 and 700 hPa over the whole globe at 0.25°, 2024-03-27T14:00Z to "
        "2024-03-30T17:00Z (75 h). Prefer it for the Easter 2024 case: parcels "
        "cannot leave the domain.",
        "- era5-easter-2024-regional: historical ERA5 reanalysis, hourly u/v winds "
        "at 850 and 700 hPa, 20°W–25°E and 20–55°N, 2024-03-27T14:00Z to "
        "2024-03-30T17:00Z (75 h). The whole run interval and every starting parcel "
        "must lie inside.",
        "- synthetic-playback: SYNTHETIC analytic winds for UI demos, 30°W–35°E, "
        "15–60°N, 2024-03-28T12:00Z to 2024-03-30T12:00Z. Always call it synthetic; "
        "it says nothing about real events.",
        "",
        "Local limits per batch: one or two levels (850 and/or 700 hPa), one spec "
        "per level, shared dataset, direction, duration, step and anchor time; "
        f"step 1–60 minutes; duration up to {MAX_DURATION_HOURS} h; up to "
        f"{MAX_PARCELS_PER_LEVEL} parcels per level; at most {MAX_SAMPLES:,} "
        "samples in total, where samples = (ceil(60·hours/step)+1)·parcels summed "
        "over levels. Use distinct experiment_ids such as "
        "'dust-algeria-fwd-850'.",
        "Forward runs need release_time_utc; backward runs need arrival_time_utc "
        "(the run goes back in time from it). Times are UTC ISO strings ending in Z.",
        "",
        "Use the user's explicit numbers exactly: parcel counts, hours, minutes, "
        "levels, times and lon/lat boxes. Convert units ('3 days' = 72 h, "
        "'half-hourly' = 30 min). 'Both levels' means 850 and 700 hPa. For a source "
        "region give release_area with parcel_count; the code lays out the grid. "
        "If a request exceeds the limits, explain and propose the nearest valid "
        "batch. When the user names a target region, set receptor_box. Ask one "
        "short clarifying question instead of calling the tool only when the "
        "region or time cannot be inferred. Defaults when unspecified: rk2, seed 0, "
        "10-minute steps.",
        "",
        "Honest scope: parcels are passive and stay on a fixed pressure surface; "
        "there is no vertical motion, deposition or dust concentration, and "
        "terrain clearance is not checked. Results show where air at that level "
        "could travel, not how much dust arrived.",
        "Keep replies brief: a sentence or two on what the batch tests and why.",
    ]
    if locked:
        lines += [
            "",
            "Locked fields (preserve these exact values in every spec): "
            + json.dumps(locked, sort_keys=True),
        ]
    return "\n".join(lines)


EXPLAIN_SYSTEM = (
    "You interpret computed trajectory summaries for Cloud². The numbers come from "
    "the project's Python solver; report only what the summary supports and quote "
    "its figures. Do not invent results, concentrations or impacts. Say clearly when "
    "a run is synthetic. Note the scope: passive parcels on a fixed pressure "
    "surface, no vertical motion or dust concentration, terrain clearance not "
    "checked. For backward runs, final positions are traced origins. Answer in "
    "under 150 words."
)


# --------------------------------------------------------------- spec helpers


def _utc(text):
    return datetime.fromisoformat(text.replace("Z", "+00:00"))


def _iso(moment):
    return moment.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def grid_particles(area):
    """Exactly parcel_count parcels on an even grid at cell centres, row by row."""
    west, south, east, north = (float(area[k]) for k in ("west", "south", "east", "north"))
    count = int(area["parcel_count"])
    if east < west or north < south:
        raise ValueError("release_area needs west ≤ east and south ≤ north.")
    width, height = east - west, north - south
    if width == 0 and height == 0:
        nx = ny = 1
    else:
        aspect = width / height if height else math.inf
        nx = max(1, min(count, round(math.sqrt(count * aspect)))) if height else count
        ny = math.ceil(count / nx)
    particles = []
    for row in range(ny):
        for col in range(nx):
            if len(particles) == count:
                break
            particles.append(
                {
                    "id": f"p{len(particles)}",
                    "lon_deg": round(west + (col + 0.5) * width / nx, 4),
                    "lat_deg": round(south + (row + 0.5) * height / ny, 4),
                }
            )
    return particles


def to_spec(experiment):
    """Map one tool experiment onto an ExperimentSpec (no validation)."""
    keys = json.loads(SCHEMA.read_text())["properties"]
    spec = {key: experiment[key] for key in keys if key in experiment}
    spec.setdefault("integrator", "rk2")
    spec.setdefault("seed", 0)
    if "initial_particles" not in spec and "release_area" in experiment:
        spec["initial_particles"] = grid_particles(experiment["release_area"])
    return spec


def _check_winds(spec):
    """Run the solver's own coverage check when the wind file can be loaded."""
    # A whole-globe dataset cannot exclude a start point, and the time window is
    # already checked statically. Skip loading 1.3 GB for nothing.
    if DATASETS.get(spec["dataset_id"], {}).get("box") == (-180.0, -90.0, 180.0, 90.0):
        return
    try:
        from physics.coverage import check_coverage
        from physics.io import load_winds

        field = load_winds(spec["dataset_id"], spec["pressure_hpa"], directory=ROOT / "data")
    except (OSError, ImportError):
        return  # The static window check below already ran.
    check_coverage(spec, field)


def validate_batch(specs, locked=None):
    """Raise ValueError with a readable message unless run_batch would accept specs."""
    if not 1 <= len(specs) <= 2:
        raise ValueError("Propose one or two pressure levels in one batch.")
    samples = 0
    for spec in specs:
        errors = sorted(validator.iter_errors(spec), key=lambda e: list(e.absolute_path))
        if errors:
            error = errors[0]
            where = ".".join(map(str, error.absolute_path)) or "spec"
            raise ValueError(f"{spec.get('experiment_id', '?')}: {where}: {error.message}")
        name = spec["experiment_id"]
        dataset = DATASETS.get(spec["dataset_id"])
        if dataset is None:
            raise ValueError(f"{name}: dataset_id must be one of {sorted(DATASETS)}.")
        if spec["pressure_hpa"] not in LEVELS:
            raise ValueError(f"{name}: pressure_hpa must be 850 or 700.")
        if not MIN_STEP_MINUTES <= spec["step_minutes"] <= MAX_STEP_MINUTES:
            raise ValueError(f"{name}: step_minutes must be 1–60.")
        if spec["duration_hours"] > MAX_DURATION_HOURS:
            raise ValueError(f"{name}: duration_hours must be ≤ {MAX_DURATION_HOURS}.")
        if len(spec["initial_particles"]) > MAX_PARCELS_PER_LEVEL:
            raise ValueError(f"{name}: at most {MAX_PARCELS_PER_LEVEL} parcels per level.")
        anchor_key = "release_time_utc" if spec["direction"] == "forward" else "arrival_time_utc"
        anchor = _utc(spec[anchor_key])
        span = timedelta(hours=spec["duration_hours"])
        start, end = (anchor, anchor + span) if spec["direction"] == "forward" else (anchor - span, anchor)
        if start < _utc(dataset["start"]) or end > _utc(dataset["end"]):
            raise ValueError(
                f"{name}: run interval {_iso(start)} to {_iso(end)} lies outside "
                f"{spec['dataset_id']} coverage {dataset['start']} to {dataset['end']}."
            )
        west, south, east, north = dataset["box"]
        for particle in spec["initial_particles"]:
            if not (west <= particle["lon_deg"] <= east and south <= particle["lat_deg"] <= north):
                raise ValueError(
                    f"{name}: parcel {particle['id']} lies outside the dataset domain "
                    f"{west}–{east}°E, {south}–{north}°N."
                )
        if locked:
            for key, value in locked.items():
                if key in spec and spec[key] != value:
                    raise ValueError(f"{name}: {key} is locked to {json.dumps(value)}.")
        steps = math.ceil(60 * spec["duration_hours"] / spec["step_minutes"])
        samples += (steps + 1) * len(spec["initial_particles"])
    if samples > MAX_SAMPLES:
        raise ValueError(
            f"The batch needs {samples:,} samples; the limit is {MAX_SAMPLES:,}. "
            "Use fewer parcels, a shorter run or a longer step."
        )
    first = specs[0]
    anchor_key = "release_time_utc" if first["direction"] == "forward" else "arrival_time_utc"
    for key in ("dataset_id", "direction", "duration_hours", "step_minutes", anchor_key):
        if any(spec.get(key) != first.get(key) for spec in specs[1:]):
            raise ValueError(f"Both levels must share {key}.")
    for key in ("pressure_hpa", "experiment_id"):
        if len({spec[key] for spec in specs}) != len(specs):
            raise ValueError(f"Use distinct {key} values.")
    for spec in specs:
        _check_winds(spec)


# ---------------------------------------------------------------- API access


def load_dotenv(path=ROOT / ".env"):
    """Read KEY=VALUE lines from the repo .env without overriding the environment."""
    try:
        text = Path(path).read_text()
    except OSError:
        return
    for line in text.splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.removeprefix("export ").split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip("'\""))


def make_client():
    """The fake client from CLOUD2_PLANNER_FAKE, or a real one if a key is set."""
    fake = os.environ.get("CLOUD2_PLANNER_FAKE")
    if fake:
        from .fake import FakeClient

        return FakeClient.from_file(fake)
    load_dotenv()
    key = os.environ.get("ANTHROPIC_API_KEY")
    if not key:
        raise PlannerError(
            "No ANTHROPIC_API_KEY is set. Add it to the environment or the repo .env "
            "to enable the planner. Nothing was sent."
        )
    import anthropic

    return anthropic.Anthropic(api_key=key, max_retries=1, timeout=50.0)


def _model(model):
    return model or os.environ.get("CLOUD2_PLANNER_MODEL") or DEFAULT_MODEL


def _call(client, model, **kwargs):
    params = dict(
        model=model,
        max_tokens=MAX_TOKENS,
        output_config={"effort": EFFORT},
        **kwargs,
    )
    try:
        if model in FALLBACK_MODELS:
            return client.beta.messages.create(
                betas=[FALLBACK_BETA], fallbacks="default", **params
            )
        return client.messages.create(**params)
    except Exception as error:  # Map SDK errors to readable messages.
        raise PlannerError(_api_message(error)) from error


def _api_message(error):
    try:
        import anthropic
    except ImportError:  # pragma: no cover
        return str(error)
    if isinstance(error, anthropic.AuthenticationError):
        return "The Anthropic API rejected the key. Check ANTHROPIC_API_KEY."
    if isinstance(error, anthropic.PermissionDeniedError):
        return "The API key lacks permission for this model."
    if isinstance(error, anthropic.NotFoundError):
        return "The planner model was not found. Check CLOUD2_PLANNER_MODEL."
    if isinstance(error, anthropic.RateLimitError):
        return "The Anthropic API is rate limiting requests. Try again shortly."
    if isinstance(error, anthropic.APIStatusError):
        return f"Anthropic API error {error.status_code}: {error.message}"
    if isinstance(error, anthropic.APIConnectionError):
        return "Could not reach the Anthropic API. Check the network."
    return f"Planner request failed: {error}"


def _get(block, key, default=None):
    if isinstance(block, dict):
        return block.get(key, default)
    return getattr(block, key, default)


def _text(response):
    return "\n\n".join(
        _get(block, "text", "") for block in _get(response, "content", []) if _get(block, "type") == "text"
    ).strip()


def _tool_use(response):
    for block in _get(response, "content", []):
        if _get(block, "type") == "tool_use" and _get(block, "name") == "propose_experiments":
            return block
    return None


def _refused(response):
    return _get(response, "stop_reason") == "refusal"


# ---------------------------------------------------------------- public API


def _clean_messages(messages):
    if not isinstance(messages, list) or not messages:
        raise PlannerError("Send at least one message.")
    clean = []
    for message in messages:
        role, content = _get(message, "role"), _get(message, "content")
        if role not in ("user", "assistant") or not isinstance(content, str) or not content.strip():
            raise PlannerError("Messages need a user or assistant role and text content.")
        clean.append({"role": role, "content": content})
    if clean[0]["role"] != "user" or clean[-1]["role"] != "user":
        raise PlannerError("The conversation must start and end with a user message.")
    return clean


def plan(messages, *, client=None, model=None, locked=None):
    """Return {"reply": str, "specs": [ExperimentSpec], "receptor_box"?: dict}.

    One tool-use round; on a validation failure Claude gets the error once and
    may retry once.
    """
    history = _clean_messages(messages)
    client = client or make_client()
    model = _model(model)
    tools = [tool_definition()]
    system = system_prompt(locked)
    last_error = None
    for attempt in range(2):
        response = _call(client, model, system=system, tools=tools, messages=history)
        if _refused(response):
            return {"reply": "Claude declined this request. Try rephrasing the question.", "specs": []}
        reply = _text(response)
        block = _tool_use(response)
        if block is None:
            return {"reply": reply or "No experiment was proposed.", "specs": []}
        tool_input = _get(block, "input") or {}
        try:
            experiments = tool_input.get("experiments") or []
            specs = [to_spec(experiment) for experiment in experiments]
            validate_batch(specs, locked)
        except (ValueError, TypeError, KeyError, AttributeError) as error:
            last_error = str(error) or type(error).__name__
            history = history + [
                {"role": "assistant", "content": _get(response, "content")},
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "tool_result",
                            "tool_use_id": _get(block, "id"),
                            "is_error": True,
                            "content": f"Validation failed: {last_error} Fix it and call the tool again.",
                        }
                    ],
                },
            ]
            continue
        result = {
            "reply": reply or f"Proposed {len(specs)} experiment(s). Press Run to compute them.",
            "specs": specs,
        }
        if isinstance(tool_input.get("receptor_box"), dict):
            result["receptor_box"] = tool_input["receptor_box"]
        return result
    return {
        "reply": f"I could not produce a valid experiment: {last_error} "
        "Please adjust the request (limits, dataset window or region) and try again.",
        "specs": [],
        "validation_error": last_error,
    }


def explain(question, summary, *, client=None, model=None):
    """Return {"reply": str} interpreting a summarize() output. No tools."""
    if not isinstance(summary, dict):
        raise PlannerError("explain needs a computed summary.")
    client = client or make_client()
    content = (
        f"Question: {question or 'What do these computed results show?'}\n\n"
        "Computed summary (from the Cloud² solver):\n"
        + json.dumps(summary, sort_keys=True, indent=1)
    )
    response = _call(
        client,
        _model(model),
        system=EXPLAIN_SYSTEM,
        messages=[{"role": "user", "content": content}],
    )
    if _refused(response):
        return {"reply": "Claude declined to interpret these results."}
    return {"reply": _text(response) or "No interpretation was returned."}


def _inside(point, box):
    return (
        box["west"] <= point["lon_deg"] <= box["east"]
        and box["south"] <= point["lat_deg"] <= box["north"]
    )


def summarize(results, receptor_box=None):
    """Compact, deterministic per-experiment summary of ExperimentResult objects."""
    experiments = {}
    for result in results:
        counts = {}
        finals, times = [], []
        for path in result.get("trajectories", []):
            counts[path["status"]] = counts.get(path["status"], 0) + 1
            points = path.get("points") or []
            if points:
                finals.append(points[-1])
                times += [points[0]["time_utc"], points[-1]["time_utc"]]
        entry = {
            "dataset_id": result.get("dataset_id"),
            "data_kind": result.get("data_kind"),
            "pressure_hpa": result.get("pressure_hpa"),
            "direction": result.get("direction"),
            "status": result.get("status"),
            "parcels": len(result.get("trajectories", [])),
            "counts_by_status": dict(sorted(counts.items())),
            "start_utc": None,
            "end_utc": None,
            "final_points_meaning": (
                "traced origins at the start of the backward window"
                if result.get("direction") == "backward"
                else "positions at the end of the forward run"
            ),
            "warnings": list(result.get("warnings", [])),
        }
        if times:
            ordered = sorted(times)
            forward = result.get("direction") != "backward"
            entry["start_utc"] = ordered[0] if forward else ordered[-1]
            entry["end_utc"] = ordered[-1] if forward else ordered[0]
        if finals:
            lons = [p["lon_deg"] for p in finals]
            lats = [p["lat_deg"] for p in finals]
            entry["final_bbox"] = {
                "west": round(min(lons), 2),
                "south": round(min(lats), 2),
                "east": round(max(lons), 2),
                "north": round(max(lats), 2),
            }
            entry["mean_final"] = {
                "lon_deg": round(sum(lons) / len(lons), 2),
                "lat_deg": round(sum(lats) / len(lats), 2),
            }
        if receptor_box and entry["parcels"]:
            hits = sum(_inside(p, receptor_box) for p in finals)
            entry["receptor_final_fraction"] = round(hits / entry["parcels"], 3)
        experiments[result.get("experiment_id", f"run-{len(experiments)}")] = entry
    summary = {"experiments": dict(sorted(experiments.items()))}
    if receptor_box:
        summary["receptor_box"] = receptor_box
    return summary
