"""A canned stand-in for the Anthropic client, for tests and offline demos.

CLOUD2_PLANNER_FAKE=path.json makes the planner use it. The file holds
{"responses": [{"content": [...], "stop_reason": "..."}, ...]}, returned in order
(the last one repeats). No network call is made.
"""

import json
from pathlib import Path


class _Messages:
    def __init__(self, owner):
        self.owner = owner

    def create(self, **kwargs):
        self.owner.calls.append(kwargs)
        responses = self.owner.responses
        index = min(len(self.owner.calls) - 1, len(responses) - 1)
        return responses[index]


class _Beta:
    def __init__(self, owner):
        self.messages = _Messages(owner)


class FakeClient:
    def __init__(self, responses):
        if not responses:
            raise ValueError("FakeClient needs at least one canned response.")
        self.responses = list(responses)
        self.calls = []
        self.messages = _Messages(self)
        self.beta = _Beta(self)

    @classmethod
    def from_file(cls, path):
        data = json.loads(Path(path).read_text())
        return cls(data["responses"] if isinstance(data, dict) else data)
