#!/usr/bin/env python3
"""Exercise Todos against a NeoCloud node; writes test lists and cleans them up."""
import argparse
import json
from urllib.error import HTTPError
from urllib.request import Request, urlopen
from uuid import uuid4


def check(base):
    def call(path, method="GET", data=None, status=200):
        request = Request(
            f"{base.rstrip('/')}/apps/todos/api/{path}",
            data=None if data is None else json.dumps(data).encode(),
            headers={"content-type": "application/json"},
            method=method,
        )
        try:
            with urlopen(request, timeout=12) as response:
                assert response.status == status, (path, response.status, status)
                return json.load(response)
        except HTTPError as error:
            result = json.load(error)
            assert error.code == status, (path, error.code, status, result)
            return result

    assert call("health") == {"status": "ok"}
    initial = call("board")
    temporary = "Todos check " + uuid4().hex[:12]
    if not initial["lists"]:
        # The product keeps the last list. A scratch node can keep this empty list.
        call("lists", "POST", {"name": "Personal", "colour": "blue"}, status=201)
    list_id = call("lists", "POST", {"name": temporary, "colour": "orange"}, status=201)["id"]
    try:
        result = call("lists", "POST", {"name": temporary.upper(), "colour": "red"}, status=409)
        assert result["error"] == "A list with this name already exists."
        result = call("todos", "POST", {"title": "Impossible date", "list": list_id, "due": "2026-02-30"}, status=400)
        assert result["error"] == "A day is written like 2026-06-09."
        result = call("todos", "POST", {"title": "", "list": list_id}, status=400)
        assert result["error"] == "A todo needs a title."
        task = call("todos", "POST", {"title": "Keep both copies", "list": list_id, "due": "2026-12-03", "flagged": True}, status=201)["id"]

        def item(board):
            return next((todo for todo in board["todos"] if todo["id"] == task), None)

        assert item(call("board"))["due"] == "2026-12-03"
        updated = call(f"todos/{task}", "PUT", {"title": "Keep the original", "notes": "Compare versions", "due": "", "flagged": False})
        assert item(updated)["title"] == "Keep the original" and not item(updated)["due"]
        completed = item(call(f"todos/{task}/complete", "POST"))
        assert completed["completed"]
        assert item(call(f"todos/{task}/complete", "POST"))["completed"] == completed["completed"]
        assert item(call(f"todos/{task}/restore", "POST"))["completed"] is None
        token = call(f"todos/{task}", "DELETE")["undo"]
        assert item(call("board")) is None
        restored = item(call("todos/undo", "POST", {"undo": token}))
        assert restored["notes"] == "Compare versions" and restored["id"] == task
        assert call("todos/undo", "POST", {"undo": token}, status=404)["error"] == "This todo can no longer be restored."
    finally:
        remaining = call(f"lists/{list_id}", "DELETE")
        assert all(todo["list"] != list_id for todo in remaining["todos"])
        assert all(group["id"] != list_id for group in remaining["lists"])
    print("Todos passed list validation, calendar days, editing, completion, restoration, Undo and list deletion.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url", help="Base URL of the NeoCloud node running Todos")
    check(parser.parse_args().url)
