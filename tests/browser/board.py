"""HTTP fixture for the public Todos board contract and the OS 27 Swift sample."""

import json
import re
from contextlib import contextmanager
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Event, Thread
from urllib.parse import urlsplit


MOUNT = "/apps/todos/"
TODAY = "2026-12-03"
REVIEW = "Review the rollout checklist"
DEPOSIT = "Send the venue deposit"
NOTES = "Confirm the release owner and check that the rollback steps are current."


def item(number, list_id, title, *, notes="", due="", flagged=False, completed=None):
    return dict(id=number, list=list_id, title=title, notes=notes, due=due,
                flagged=flagged, completed=completed)


class Board:
    def __init__(self):
        self.lists = [
            dict(id=1, name="Personal", colour="blue"),
            dict(id=2, name="Work", colour="purple"),
            dict(id=3, name="Home", colour="green"),
        ]
        self.todos = [
            item(1, 1, DEPOSIT, due="2026-12-02", flagged=True),
            item(2, 2, REVIEW, due=TODAY, notes=NOTES),
            item(3, 1, "Book the return train", due="2026-12-04", flagged=True),
            item(4, 2, "Share the meeting notes", completed=1),
            item(5, 3, "Sort the toolbox"),
        ]
        self.lists_created = len(self.lists)
        self.next_todo = len(self.todos) + 1
        self.removed = {}
        self.fail = None
        self.read_gate = None

    @contextmanager
    def hold_board_reads(self):
        """Allow writes while an independent board refresh is slow."""
        started, release = Event(), Event()
        self.read_gate = started, release
        try:
            yield started
        finally:
            self.read_gate = None
            release.set()

    def snapshot(self):
        return dict(lists=self.lists, todos=self.todos, listsCreated=self.lists_created)

    def request(self, method, path, data):
        if self.fail == (method, path):
            return 503, {"error": "The board is unavailable."}
        if (method, path) == ("GET", "board"):
            gate = self.read_gate
            if gate is not None:
                started, release = gate
                started.set()
                release.wait(10)
            return 200, self.snapshot()
        if (method, path) == ("POST", "lists"):
            if any(row["name"].casefold() == data["name"].casefold() for row in self.lists):
                return 409, {"error": "A list with this name already exists."}
            self.lists_created += 1
            self.lists.append(dict(id=self.lists_created, name=data["name"], colour=data["colour"]))
            return 201, {"id": self.lists_created}
        if (method, path) == ("POST", "todos"):
            target = next(row for row in self.lists if row["id"] == data.get("list", self.lists[0]["id"]))
            todo = item(self.next_todo, target["id"], data["title"],
                        notes=data.get("notes", ""), due=data.get("due", ""), flagged=data.get("flagged", False))
            self.next_todo += 1
            self.todos.append(todo)
            return 201, {"id": todo["id"], "list": target["name"]}
        if (method, path) == ("POST", "todos/undo") and data.get("undo") in self.removed:
            self.todos.append(self.removed.pop(data["undo"]))
            self.todos.sort(key=lambda t: t["id"])
            return 200, self.snapshot()
        if method == "DELETE" and re.fullmatch(r"lists/\d+", path) and len(self.lists) > 1:
            number = int(path.split("/")[1])
            self.lists = [row for row in self.lists if row["id"] != number]
            self.todos = [todo for todo in self.todos if todo["list"] != number]
            return 200, self.snapshot()
        match = re.fullmatch(r"todos/(\d+)(?:/(complete|restore))?", path)
        if match:
            number, action = match.groups()
            todo = next((t for t in self.todos if t["id"] == int(number)), None)
            if todo and method == "POST" and action in ("complete", "restore"):
                todo["completed"] = 2 if action == "complete" else None
                return 200, self.snapshot()
            if todo and method == "PUT" and not action:
                todo.update({k: data[k] for k in ("title", "notes", "due", "flagged")})
                return 200, self.snapshot()
            if todo and method == "DELETE" and not action:
                undo = f"00000000-0000-4000-8000-{todo['id']:012d}"
                self.todos.remove(todo)
                self.removed[undo] = todo
                return 200, {"undo": undo}
        return 404, {"error": f"Unknown fixture route {method} {path}"}


@contextmanager
def serve(public, board):
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=str(public), **kwargs)

        def log_message(self, *_):
            pass

        def handle_request(self):
            path = urlsplit(self.path).path
            if self.command == "GET" and path == MOUNT.rstrip("/"):
                path = MOUNT
            if not path.startswith(MOUNT):
                self.send_error(404)
                return
            path = path[len(MOUNT):]
            if path.startswith("api/"):
                body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
                status, data = board.request(self.command, path[4:], json.loads(body or b"{}"))
                payload = json.dumps(data).encode()
                self.send_response(status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                self.wfile.write(payload)
            elif self.command == "GET":
                self.path = "/" + path
                super().do_GET()
            else:
                self.send_error(405)

        do_GET = do_POST = do_PUT = do_DELETE = handle_request

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server:
        worker = Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}{MOUNT}"
        finally:
            server.shutdown()
            worker.join()
