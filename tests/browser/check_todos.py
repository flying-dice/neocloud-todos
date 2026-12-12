"""Exercise the packaged Todos UI in a browser. See README.md in this directory."""

import argparse
from datetime import datetime, timezone
from pathlib import Path
import re
import sys
import unittest
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from board import Board, DEPOSIT, NOTES, REVIEW, TODAY, item, serve


DEVICE = {"ipad-13": (1032, 1376), "ipad-11": (834, 1210), "iphone": (402, 874),
          "minimum": (360, 420), "below-minimum": (340, 400)}


class BrowserChecks(unittest.TestCase):
    def setUp(self):
        self.board = Board()
        self.url = self.enterContext(serve(public_dir, self.board))
        self.context = browser.new_context(timezone_id="UTC", locale="en-US", reduced_motion="reduce",
                                           has_touch=touch)
        self.addCleanup(self.context.close)
        self.page = self.context.new_page()
        self.page.clock.set_fixed_time(datetime(2026, 12, 3, 12, tzinfo=timezone.utc))
        self.page.set_default_timeout(3500)
        self.external = []
        self.errors = []
        origin = re.escape(f"http://{urlsplit(self.url).netloc}/")
        self.context.route(re.compile(rf"^(?!{origin})https?://"), self.reject_external)
        self.page.on("pageerror", lambda error: self.errors.append(str(error)))
        self.page.on("console", lambda message: self.errors.append(message.text)
                     if "[uikit-lit] No symbol" in message.text else None)
        self.page.on("response", lambda response: self.errors.append(f"{response.status} {response.url}")
                     if response.status >= 400 and "/api/" not in response.url else None)

    def tearDown(self):
        self.assertEqual(self.external, [], "The packaged UI requested external assets")
        self.assertEqual(self.errors, [], "The browser reported a script or asset error")

    def reject_external(self, route):
        self.external.append(route.request.url)
        route.abort()

    def open(self, device="ipad-13", theme="light"):
        self.resize(device)
        self.page.emulate_media(color_scheme=theme)
        self.page.goto(self.url)

    def test_slashless_mount_loads_packaged_assets(self):
        self.resize("ipad-13")
        query_and_fragment = "?from=mount-check#board-title"
        served_assets = set()
        request_paths = []
        self.page.on("request", lambda request: request_paths.append(urlsplit(request.url).path))
        self.page.on("response", lambda response: served_assets.add(response.url) if response.ok else None)
        with self.page.expect_response(lambda response: response.url == self.url + "api/board" and response.ok):
            response = self.page.goto(self.url.rstrip("/") + query_and_fragment)
        self.assertTrue(response.ok)
        expect(self.page).to_have_url(self.url + query_and_fragment)
        expect(self.page.get_by_test_id("todos-open-2")).to_be_visible()
        assets = {urlsplit(url).path.rsplit("/", 1)[-1] for url in served_assets if "/assets/" in url}
        self.assertTrue(any(name.endswith(".js") for name in assets) and any(name.endswith(".css") for name in assets), served_assets)
        mount = urlsplit(self.url).path
        self.assertEqual(request_paths[0], mount.rstrip("/"))
        self.assertTrue(all(path.startswith(mount) for path in request_paths[1:]), request_paths)

    def resize(self, device):
        width, height = DEVICE[device]
        self.page.set_viewport_size(dict(width=width, height=height))

    def button(self, name):
        return self.page.get_by_role("button", name=name, exact=isinstance(name, str))

    def textbox(self, name):
        return self.page.get_by_role("textbox", name=name, exact=True)

    def row(self, title):
        return self.button(re.compile("^" + re.escape(title)))

    def checkbox(self, title, done=False):
        return self.page.get_by_role("checkbox", name=("Restore " if done else "Complete ") + title)

    def scope(self, name):
        return self.button(re.compile(r"^(?:\d+\s+)?" + re.escape(name) + r"(?:\s+\d+)?$"))

    def activate(self, control):
        if touch:
            control.tap()
        else:
            control.click()

    def board_request(self, method, route, **fields):
        return self.page.expect_response(lambda r: r.url == self.url + "api/" + route
                                         and r.request.method == method and r.ok and
                                         all(r.request.post_data_json.get(key) == value for key, value in fields.items()))

    def capture(self, name):
        if screenshots:
            self.page.mouse.move(0, 0)
            self.page.evaluate("document.fonts.ready")
            self.page.screenshot(path=screenshots / (name + ".png"), animations="disabled")

    def assert_no_overflow(self):
        self.assertLessEqual(self.page.evaluate("document.documentElement.scrollWidth"), self.page.viewport_size["width"])

    def test_appearances_and_panes(self):
        for device, (width, height) in DEVICE.items():
            for theme in ("light", "dark"):
                with self.subTest(device=device, theme=theme):
                    self.open(device, theme)
                    expect(self.row(REVIEW)).to_be_visible()
                    check = self.checkbox(DEPOSIT).bounding_box()
                    self.assertGreaterEqual(min(check["width"], check["height"]), 44)
                    composer = self.textbox("New todo").bounding_box()
                    self.assertGreater(composer["y"], height * .80)
                    sidebar_control = self.scope("Scheduled")
                    expect(sidebar_control).to_have_count(1 if width >= 900 else 0)
                    if width < 900:
                        expect(self.button("Lists")).to_be_visible()
                    if width >= 700:
                        self.row(REVIEW).click()
                        expect(self.row(REVIEW)).to_have_attribute("aria-current", "true")
                        editor = self.textbox("Title")
                        expect(editor).to_have_value(REVIEW)
                        expect(self.textbox("Notes")).to_have_value(NOTES)
                        self.assertLess(check["x"] + check["width"], editor.bounding_box()["x"])
                        if width >= 900:
                            box = sidebar_control.bounding_box()
                            self.assertLessEqual(box["x"] + box["width"], check["x"])
                    else:
                        expect(self.textbox("Title")).to_have_count(0)
                    self.assert_no_overflow()
                    self.capture(device + "-" + theme)

    def test_reference_pane_and_completion_geometry(self):
        for name, width, height in (
            ("desktop", 1280, 900), ("ipad", 1032, 1352),
            ("tablet", 834, 1210), ("iphone", 402, 815), ("landscape", 874, 402),
        ):
            for theme in ("light", "dark"):
                with self.subTest(name=name, theme=theme):
                    self.page.set_viewport_size(dict(width=width, height=height))
                    self.page.emulate_media(color_scheme=theme)
                    self.page.goto(self.url)
                    control = self.page.get_by_test_id("todos-completion-1")
                    expect(control).to_be_visible()
                    target = control.bounding_box()
                    ring = self.page.get_by_test_id("todos-completion-mark-1").bounding_box()
                    self.assertEqual((target["width"], target["height"]), (44, 44))
                    for axis, side in (("x", "width"), ("y", "height")):
                        self.assertAlmostEqual(
                            target[axis] + target[side] / 2,
                            ring[axis] + ring[side] / 2,
                            delta=1,
                        )
                    if width < 900:
                        toggle = self.page.get_by_test_id("todos-show-lists")
                        icon = toggle.locator('[part="image"]')
                        target = toggle.bounding_box()
                        glyph = icon.bounding_box()
                        self.assertAlmostEqual(target["width"], 44, delta=1)
                        self.assertAlmostEqual(target["height"], 44, delta=1)
                        for axis, side in (("x", "width"), ("y", "height")):
                            self.assertAlmostEqual(
                                target[axis] + target[side] / 2,
                                glyph[axis] + glyph[side] / 2,
                                delta=2,
                            )
                    if width >= 700:
                        self.activate(self.page.get_by_test_id("todos-open-2"))
                        expect(self.textbox("Title")).to_have_value(REVIEW)
                    if name == "ipad":
                        library = self.page.get_by_test_id("todos-library").bounding_box()
                        board = self.page.get_by_test_id("todos-list").bounding_box()
                        self.assertAlmostEqual(library["width"], 270, delta=1)
                        self.assertAlmostEqual(board["width"], 390, delta=1)
                        # The card's Lists and Today panes share the plain surface beside the grouped Todo pane,
                        # and the smart lists sit on the canvas fill.
                        surface = lambda test_id: self.page.get_by_test_id(test_id).evaluate("e => getComputedStyle(e).backgroundColor")
                        self.assertEqual(surface("todos-library"), surface("todos-list"))
                        self.assertNotEqual(surface("todos-workspace"), surface("todos-list"))
                        tile = self.scope("Scheduled").evaluate("e => getComputedStyle(e).backgroundColor")
                        self.assertEqual(tile, surface("todos-workspace"))
                    elif name == "tablet":
                        # The card's 390 of 1032, scaled to the window (product owner, 13 December).
                        board = self.page.get_by_test_id("todos-list").bounding_box()
                        self.assertAlmostEqual(board["width"], width * 390 / 1032, delta=1)
                    self.assert_no_overflow()
                    self.capture(f"reference-{name}-{theme}")

    def test_keyboard_focus_follows_lists_across_breakpoint(self):
        self.open("ipad-11")
        expect(self.page.get_by_test_id("todos-open-2")).to_be_visible()
        opener = self.page.get_by_test_id("todos-show-lists")
        back = self.page.get_by_test_id("todos-library-back")
        heading = self.page.get_by_test_id("todos-library").get_by_role("heading", name="Lists", exact=True)

        opener.press("Enter")
        expect(heading).to_be_focused()
        back.press("Enter")
        expect(opener).to_be_focused()

        self.resize("ipad-13")
        expect(heading).to_be_focused()
        self.resize("ipad-11")
        expect(opener).to_be_focused()

        detail = self.page.get_by_test_id("todos-detail").get_by_role("heading", level=2)
        back = self.page.get_by_test_id("todos-detail-back")
        for destination in ("ipad-11", "ipad-13"):
            self.open("iphone")
            self.row(REVIEW).press("Enter")
            expect(detail).to_be_focused()
            back.focus()
            self.resize(destination)
            expect(detail).to_be_focused()

    def test_layout_breakpoints(self):
        self.open()
        self.row(REVIEW).click()
        for width in (900, 899, 700, 699, 900):
            self.page.set_viewport_size(dict(width=width, height=800))
            with self.subTest(width=width):
                expect(self.scope("Scheduled")).to_have_count(int(width >= 900))
                expect(self.textbox("Title")).to_have_value(REVIEW)
                expect(self.textbox("New todo")).to_have_count(int(width >= 700))
                self.assert_no_overflow()

    def test_smart_list_and_flag_symbols_render(self):
        for theme in ("light", "dark"):
            self.open(theme=theme)
            for name in ("Today", "Scheduled", "All", "Flagged", "Completed"):
                with self.subTest(theme=theme, symbol=name):
                    expect(self.scope(name).locator("svg path:visible").first).to_be_visible()
            for control in (self.scope("Flagged"), self.row(DEPOSIT).locator(".flag")):
                path = control.locator("svg path:visible").first
                expect(path).to_be_visible()
                # An unstyled custom SVG defaults to black even when its host has a tint.
                paint, tint = path.evaluate("""p => {
                    const style = getComputedStyle(p);
                    const ctx = document.createElement('canvas').getContext('2d');
                    const rgba = colour => {
                        ctx.fillStyle = colour;
                        ctx.fillRect(0, 0, 1, 1);
                        return Array.from(ctx.getImageData(0, 0, 1, 1).data);
                    };
                    return [rgba(style.fill), rgba(style.color)];
                }""")
                self.assertEqual(paint, tint, f"Flag ignored its {theme} appearance tint")
            expect(self.row(REVIEW).locator(".flag")).to_have_count(0)

    def test_compact_navigation_and_resize(self):
        self.open("iphone")
        self.activate(self.button("Lists"))
        self.activate(self.scope("Work"))
        composer = self.textbox("New todo")
        composer.fill("Still typing")
        self.row(REVIEW).press("Enter")
        expect(self.textbox("Title")).to_have_value(REVIEW)
        expect(composer).not_to_be_visible()
        self.resize("ipad-11")
        expect(composer).to_have_value("Still typing")
        expect(self.textbox("Title")).to_have_value(REVIEW)
        self.resize("minimum")
        self.activate(self.button("Back"))
        expect(composer).to_have_value("Still typing")
        self.resize("ipad-11")
        self.activate(self.button("Lists"))
        self.activate(self.scope("Home"))
        expect(self.row("Sort the toolbox")).to_be_visible()
        expect(self.textbox("Title")).not_to_be_visible()
        self.assert_no_overflow()

    def test_add_edit_complete_restore_delete_and_undo(self):
        self.open()
        composer = self.textbox("New todo")
        expect(self.button("Add todo")).to_be_disabled()
        composer.fill("Collect the keys")
        composer.press("Enter")
        self.row("Collect the keys").click()
        self.assertEqual(self.board.todos[-1]["due"], TODAY)
        self.textbox("Title").fill("Collect both keys")
        expect(self.row("Collect both keys")).to_be_visible()
        with self.board_request("PUT", "todos/6"):
            self.textbox("Notes").fill("Bring the receipt")
        self.activate(self.checkbox("Collect both keys"))
        expect(self.textbox("Notes")).not_to_be_visible()
        self.scope("Completed").click()
        self.checkbox("Collect both keys", done=True).press("Space")
        self.scope("Today").click()
        self.row("Collect both keys").click()
        expect(self.textbox("Notes")).to_have_value("Bring the receipt")
        self.button("Delete Todo").click()
        expect(self.row("Collect both keys")).not_to_be_visible()
        expect(self.page.get_by_role("status").filter(has=self.button("Undo Delete"))).to_contain_text("Todo deleted")
        self.button("Undo Delete").press("Enter")
        expect(self.page.get_by_role("status").filter(has_text="Deletion undone")).to_be_visible()
        self.row("Collect both keys").click()
        expect(self.textbox("Notes")).to_have_value("Bring the receipt")

    def test_due_calendar_touch_targets_and_navigation(self):
        for width, height in ((360, 420), (402, 815), (1032, 1352)):
            with self.subTest(width=width):
                self.page.set_viewport_size(dict(width=width, height=height))
                self.page.goto(self.url)
                self.activate(self.page.get_by_test_id("todos-open-2"))
                self.activate(self.page.get_by_test_id("todos-edit-due"))
                calendar = self.page.get_by_test_id("todos-due-calendar")
                month = calendar.get_by_test_id("date-picker-month")
                prev_month = calendar.get_by_test_id("date-picker-previous")
                next_month = calendar.get_by_test_id("date-picker-next")
                grid = calendar.get_by_test_id("date-picker-days")
                days = grid.get_by_test_id(re.compile("^date-picker-day-"))
                expect(month).to_have_text("December 2026")
                self.assertEqual(month.evaluate("element => element.tagName"), "SPAN")
                self.assertEqual(month.evaluate("element => element.tabIndex"), -1)
                expect(days).to_have_count(31)
                title_box = month.bounding_box()
                self.assertLessEqual(title_box["x"] + title_box["width"], prev_month.bounding_box()["x"])
                if width == 360:
                    self.assertTrue(month.evaluate("""element => {
                        const label = element.firstElementChild;
                        const text = [...label.childNodes].find(node => node.nodeType === Node.TEXT_NODE);
                        const current = text.data;
                        text.data = "مايو مع تسمية شهر محلية طويلة ".repeat(4);
                        const truncated = label.scrollWidth > label.clientWidth &&
                            getComputedStyle(label).textOverflow === "ellipsis";
                        text.data = current;
                        return truncated;
                    }"""))
                for control in [prev_month, next_month, *days.all()]:
                    box = control.bounding_box()
                    self.assertGreaterEqual(min(box["width"], box["height"]), 44)
                for region in (calendar, grid):
                    self.assertTrue(region.evaluate("element => element.scrollWidth <= element.clientWidth"))
                self.assertTrue(calendar.evaluate("""element => {
                    const sheet = element.closest("dialog");
                    return sheet.scrollWidth <= sheet.clientWidth;
                }"""))
                self.assert_no_overflow()
                month.scroll_into_view_if_needed()
                self.capture(f"calendar-{width}x{height}")

                next_month.press("Enter")
                expect(month).to_have_text("January 2027")
                self.activate(prev_month)
                expect(month).to_have_text("December 2026")
                last_day = grid.get_by_test_id("date-picker-day-2026-12-31")
                last_day.scroll_into_view_if_needed()
                self.activate(last_day)
                expect(last_day).to_have_attribute("aria-selected", "true")
                if width == 360:
                    self.capture(f"calendar-{width}x{height}-end")
                    # Save sits below the calendar in the scrolled sheet and stores the chosen day.
                    save = self.page.get_by_role("dialog").get_by_role("button", name="Save", exact=True)
                    save.scroll_into_view_if_needed()
                    box = save.bounding_box()
                    self.assertGreaterEqual(box["height"], 34)
                    # Let the follow-up board read finish before the next viewport navigates away.
                    with self.board_request("GET", "board"), self.board_request("PUT", "todos/2", due="2026-12-31"):
                        self.activate(save)
                    expect(self.textbox("New todo")).to_be_visible()
                    self.assertEqual(self.board.todos[1]["due"], "2026-12-31")
                    self.board.todos[1]["due"] = TODAY

    def test_edit_draft_flag_and_due_day(self):
        self.open("iphone")
        self.row(REVIEW).click()
        notes = self.textbox("Notes")
        self.board.fail = ("PUT", "todos/2")
        notes.fill("Keep the amended checklist")
        expect(self.button("Retry")).to_be_visible()
        expect(notes).to_have_value("Keep the amended checklist")
        self.assertEqual(self.board.todos[1]["notes"], NOTES)
        self.board.fail = None
        with self.board_request("GET", "board"):
            self.button("Retry").click()
        expect(notes).to_have_value("Keep the amended checklist")
        flag = self.page.get_by_role("switch", name="Flagged")
        with self.board_request("PUT", "todos/2", flagged=True):
            with self.board.hold_board_reads() as refresh_started:
                with self.board_request("PUT", "todos/2", notes="Finish the amended checklist"):
                    notes.fill("Finish the amended checklist")
                # If a follow-up read is issued, interact while it is still in flight.
                refresh_started.wait(1)
                flag.press("Space")
        self.assertTrue(self.board.todos[1]["flagged"])
        self.button(re.compile(r"^Due\b")).click()
        dialog = self.page.get_by_role("dialog")
        dialog.get_by_role("button", name="Tomorrow", exact=True).click()
        dialog.get_by_role("button", name="Save", exact=True).click()
        expect(self.textbox("New todo")).to_be_visible()
        expect(self.row(REVIEW)).not_to_be_visible()
        self.assertEqual(self.board.todos[1]["due"], "2026-12-04")
        self.button("Lists").click()
        self.scope("Flagged").click()
        self.row(REVIEW).click()
        expect(notes).to_have_value("Finish the amended checklist")
        expect(flag).to_be_checked()

    def test_delete_and_undo_preserve_the_last_typed_edit(self):
        self.open("iphone")
        self.row(REVIEW).click()
        self.textbox("Notes").fill("Include the contacts before rollout.")
        self.button("Delete Todo").click()
        self.button("Undo Delete").click()
        self.row(REVIEW).click()
        expect(self.textbox("Notes")).to_have_value("Include the contacts before rollout.")
        self.page.reload()
        self.row(REVIEW).click()
        expect(self.textbox("Notes")).to_have_value("Include the contacts before rollout.")

    def test_refused_pending_edit_preserves_todo_during_delete(self):
        self.open("iphone")
        self.row(REVIEW).click()
        self.board.fail = ("PUT", "todos/2")
        self.textbox("Notes").fill("Reschedule the review.")
        self.button("Delete Todo").click()
        expect(self.button("Retry")).to_be_visible()
        expect(self.textbox("Notes")).to_have_value("Reschedule the review.")
        self.assertTrue(any(t["title"] == REVIEW for t in self.board.todos))
        self.assertEqual(self.board.removed, {})
        self.board.fail = None
        with self.board_request("PUT", "todos/2", notes="Reschedule the review."):
            self.button("Retry").click()
        expect(self.button("Undo Delete")).not_to_be_visible()
        self.assertTrue(any(t["title"] == REVIEW for t in self.board.todos))

    def test_list_creation_and_named_deletion(self):
        self.open()
        self.button(re.compile("New List$")).click()
        name = self.textbox("List name")
        expect(self.button("Add")).to_be_disabled()
        name.fill("work")
        self.button("Add").click()
        expect(self.page.get_by_text("A list with this name already exists.")).to_be_visible()
        name.fill("Travel")
        self.button("Add").click()
        expect(self.scope("Travel")).to_be_visible()
        self.textbox("New todo").fill("Pack lunch")
        self.textbox("New todo").press("Enter")
        expect(self.row("Pack lunch")).to_be_visible()
        self.assertEqual(self.board.todos[-1]["list"], self.board.lists[-1]["id"])
        self.button("List actions").click()
        self.button("Delete List").click()
        dialog = self.page.get_by_role("dialog").or_(self.page.get_by_role("alertdialog"))
        expect(dialog).to_contain_text("Travel")
        dialog.get_by_role("button", name="Cancel").click()
        expect(self.row("Pack lunch")).to_be_visible()
        self.button("List actions").click()
        self.button("Delete List").click()
        dialog.get_by_role("button", name="Delete", exact=True).click()
        expect(self.scope("Travel")).to_have_count(0)
        expect(self.row("Sort the toolbox")).to_be_visible()
        expect(self.row("Pack lunch")).to_have_count(0)

    def test_first_list_on_minimum_screen(self):
        self.board.lists.clear()
        self.board.todos.clear()
        self.board.lists_created = 0
        self.open("minimum")
        expect(self.page.get_by_text("Add a list to keep todos in.")).to_be_visible()
        expect(self.textbox("New todo")).not_to_be_visible()
        self.button("New List").click()
        self.textbox("List name").fill("First list")
        self.button("Add").press("Enter")
        expect(self.textbox("New todo")).to_be_visible()
        expect(self.page.get_by_text("No Todos", exact=True)).to_be_visible()
        expect(self.button("List actions")).not_to_be_visible()
        self.assert_no_overflow()

    def test_retry_retains_draft_and_restores_connection(self):
        self.board.fail = ("GET", "board")
        self.open("iphone", "dark")
        expect(self.page.get_by_text("Todos Didn’t Load")).to_be_visible()
        self.board.fail = None
        self.button("Try Again").click()
        composer = self.textbox("New todo")
        composer.fill("Print the travel itinerary")
        self.board.fail = ("POST", "todos")
        composer.press("Enter")
        expect(self.button("Retry")).to_be_visible()
        expect(composer).to_have_value("Print the travel itinerary")
        self.capture("iphone-save-failure-dark")
        self.board.fail = None
        with self.board_request("GET", "board"):
            self.button("Retry").click()
        expect(composer).to_have_value("Print the travel itinerary")
        composer.press("Enter")
        expect(self.row("Print the travel itinerary")).to_be_visible()
        self.context.set_offline(True)
        self.board.todos.append(item(7, 2, "Added while offline", due=TODAY))
        with self.board_request("GET", "board"):
            self.context.set_offline(False)
        expect(self.row("Added while offline")).to_be_visible()
        self.row(REVIEW).click()
        expect(self.textbox("Title")).to_have_value(REVIEW)
        self.board.todos[1]["completed"] = 3
        expect(composer).to_be_visible(timeout=8000)
        expect(self.row(REVIEW)).not_to_be_visible()
        expect(self.textbox("Title")).not_to_be_visible()
        expect(self.page.get_by_role("heading", name="Today", exact=True)).to_be_focused()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--public-dir", type=Path, default=Path(__file__).resolve().parents[2] / "app/public")
    parser.add_argument("--screenshots", type=Path, help="write comparison PNGs to this directory")
    parser.add_argument("--browser", choices=("chromium", "webkit"), default="chromium")
    parser.add_argument("--touch", action="store_true", help="enable touch input in browser contexts")
    parser.add_argument("--browser-executable", type=Path, help="use a compatible installed browser executable")
    args, cases = parser.parse_known_args()
    public_dir = args.public_dir.resolve()
    screenshots = args.screenshots
    touch = args.touch
    if screenshots:
        screenshots.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as playwright:
        browser = playwright[args.browser].launch(executable_path=args.browser_executable)
        unittest.main(argv=[sys.argv[0], *cases], verbosity=2)
