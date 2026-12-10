---
type: design
status: REVIEWED
---

# Todos for NeoCloud on OS 27

This is the design for [NEOC-583](https://flying-dice.atlassian.net/browse/NEOC-583). The [requirements index](../index.md) defines the port scope. The [prior design](002-todos-window.md) records the vOS design history.

## Evidence

The images in this design come from the [SwiftUI prototype](../prototype/TodosOS27.swift) running on OS 27 simulators, using [the capture script](../../scripts/capture.sh). **Measured** identifies a simulator render, tool measurement or self-test result. **Reviewed** identifies a finding checked with the independent reviewer. **Judgement** marks a decision that still needs further verification.

## Discover

Todos serves one person and agents acting for them. People need to capture a todo from the list already open, keep due days and flag useful items, and finish or restore tasks without losing context. The same board reflects agent additions and completion. The [agent contract](001-agent-todos.md) limits agents to list, add and complete.

## Define

Keep Today as the entry point. Preserve five computed views and the person's own lists. The same Lists, Todos and Detail screens must be reachable on every viewport. A failed save must retain the user's input. Todo deletion is reversible and deleting a list needs a named confirmation.

## Develop

Use a compact SwiftUI navigation stack, two columns with a Lists action at medium widths, and three columns at wide widths. Use native lists, form controls, sheets and symbols so the prototype uses platform navigation, text sizing and input behaviours.

Apple guidance consulted through Sosumi:

- Let a split view adapt its panes and keep their content available in compact navigation. [Split views](https://sosumi.ai/design/human-interface-guidelines/split-views), [NavigationSplitView](https://sosumi.ai/documentation/swiftui/navigationsplitview)
- Use lists for scannable rows and selection. [List](https://sosumi.ai/documentation/swiftui/list)
- Provide meaningful action labels and avoid relying on colour for urgency. Announce validation and the result of deletion and Undo when focus alone cannot communicate a change. [Accessibility](https://sosumi.ai/design/human-interface-guidelines/accessibility), [AccessibilityNotification.Announcement](https://sosumi.ai/documentation/accessibility/accessibilitynotification/announcement)

| Decision | Options considered | Rationale |
| --- | --- | --- |
| Navigation | System-adaptive split versus explicit 700pt and 900pt breakpoints | Explicit breakpoints carry forward the requirements. Native navigation controls provide the back stack within each layout. **Judgement** |
| Capture | Toolbar add versus composer at the foot of the list | A composer supports rapid entry and makes the destination clear from the current view. **Judgement** |
| Destructive actions | Confirm every action versus undo todo deletion and confirm list deletion | A single todo can be recovered from the inline Undo action. Deleting a list affects multiple items and gets a named alert. **Judgement** |

## The design

| State | Content and next action |
| --- | --- |
| Lists | Five counted smart views and coloured personal lists. New List remains at the foot. |
| Today | Ordered open items due today or earlier. Each row offers separate completion and detail actions. A flag is an icon and an accessibility value. Overdue entries use a clock icon and semibold red text. |
| Todo | Editable title and notes, day selection and flag, read-only list, and Delete Todo. |
| Empty | Show No Todos and the composer when creation is allowed. Completed explains its empty history. With no personal lists, show the list-creation instruction and omit the composer. |
| Save failure | Put Retry above the rows. Keep the entered title visible in the composer. |
| Load failure | Put Try Again in the empty board until a board is available. |

### iPhone baselines

<img src="images/todos-os27-iphone-inbox-light.png" width="250" alt="iPhone Today in light mode with two todos and the capture field">
<img src="images/todos-os27-iphone-inbox-dark.png" width="250" alt="iPhone Today in dark mode with two todos and the capture field">

| State | Light | Dark |
| --- | --- | --- |
| Lists | [Light](images/todos-os27-iphone-lists-light.png) | [Dark](images/todos-os27-iphone-lists-dark.png) |
| Todo | [Light](images/todos-os27-iphone-detail-light.png) | [Dark](images/todos-os27-iphone-detail-dark.png) |
| Empty | [Light](images/todos-os27-iphone-empty-light.png) | [Dark](images/todos-os27-iphone-empty-dark.png) |
| No lists | [Light](images/todos-os27-iphone-no-lists-light.png) | [Dark](images/todos-os27-iphone-no-lists-dark.png) |
| Save failure with retained title | [Light](images/todos-os27-iphone-save-failure-light.png) | [Dark](images/todos-os27-iphone-save-failure-dark.png) |
| Load failure | [Light](images/todos-os27-iphone-load-failure-light.png) | [Dark](images/todos-os27-iphone-load-failure-dark.png) |
| Landscape detail | [Light](images/todos-os27-iphone-landscape-detail-light.png) | [Dark](images/todos-os27-iphone-landscape-detail-dark.png) |

### iPad baselines

<img src="images/todos-os27-ipad-13-detail-light.png" width="480" alt="13-inch iPad in light mode with all three panes and the selected todo">
<img src="images/todos-os27-ipad-13-detail-dark.png" width="480" alt="13-inch iPad in dark mode with all three panes and the selected todo">

| State | Light | Dark |
| --- | --- | --- |
| 11-inch detail | [Light](images/todos-os27-ipad-11-detail-light.png) | [Dark](images/todos-os27-ipad-11-detail-dark.png) |
| 11-inch empty | [Light](images/todos-os27-ipad-11-empty-light.png) | [Dark](images/todos-os27-ipad-11-empty-dark.png) |
| 11-inch save failure | [Light](images/todos-os27-ipad-11-save-failure-light.png) | [Dark](images/todos-os27-ipad-11-save-failure-dark.png) |

## Verification

**Measured** on Xcode 27.2 (27B52), iPhoneSimulator SDK 27.2, iOS and iPadOS 27.2 (24B8117). The prototype targets OS 27.0 and uses a fixed sample board and reference day for reproducible screenshots.

| Device | Logical viewport | PNG pixels | Evidence |
| --- | --- | --- | --- |
| iPhone 18 Pro | 402 × 874pt | 1206 × 2622 | One pane, separate back navigation, detail, empty and failure states. |
| iPhone 18 Pro landscape | 874 × 402pt | 2622 × 1206 | Two panes with a selected todo and a scrollable detail. |
| iPad Pro 11-inch (M5) | 834 × 1210pt | 1668 × 2420 | Todos and detail with a Lists action; empty and save-failure variants. |
| iPad Pro 13-inch (M5) | 1032 × 1376pt | 2064 × 2752 | Lists, Todos and detail. |
| iPhone 18 Pro, constrained frame | 360 × 420pt and 340 × 400pt | 1206 × 2622 device capture | [Minimum](images/todos-os27-iphone-minimum-inbox-light.png) and [below minimum](images/todos-os27-iphone-below-minimum-inbox-light.png), framed inside the device. |
| iPhone 18 Pro, Accessibility Medium | 402 × 874pt | 1206 × 2622 | The [enlarged Today render](images/todos-os27-iphone-accessibility-inbox-light.png) shows representative titles wrapping. |

The simulator self-test checks smart-list filters and order, list name uniqueness and colours, title limits, smart-list creation defaults, completion and restoration, delete with Undo, and preserving the last list.

**Measured** with simulator UI tests on the iPhone, the user can type and add a todo, then complete it, restore it, delete it and Undo. The simulated failure test kept the draft through Retry and successfully added it afterward. The sampled completion control measured at least 44 × 44pt. At 360 × 420pt the composer remains usable with the software keyboard open. On the 11-inch iPad the Lists action opens the modal, a list selection closes it and clears the detail, and selecting a todo opens the correct detail.

**Measured** landscape with the phone simulator rotated and the detail fixture open. A combined XCUITest run stalled after rotating and tapping the row. The landscape PNGs verify the rendered layout; a full live rotation and focus pass remains open.

The prototype covers the design's interactions with local data and fixture errors. Host persistence and reconnect, agent updates, live local-day rollover, and full VoiceOver and hardware keyboard passes remain outside the measured results.

## Independent review

| Finding | Disposition |
| --- | --- |
| The first 11-inch dark capture was nearly black. | **Reviewed, fixed.** Capture waits for the expected screen. The reviewer confirmed the new PNG shows the two panes and Lists action. |
| Small Notes, Due and Delete Todo text in the first light render fell below 4.5:1. | **Reviewed, fixed.** The reviewer confirmed the replacement PNGs pass in both appearances. A second measurement using conversion to sRGB found 4.83:1, 5.26:1 and 6.15:1 in light and 12.30:1, 8.95:1 and 7.02:1 in dark. |
| Retry, draft retention and live-board changes needed explicit handoff criteria. | **Reviewed, documented.** See [Host events and failed saves](#host-events-and-failed-saves). |
| Keyboard-open minimum size, focus return and assistive announcements required verification. | The minimum composer passed the keyboard-open simulator test. Validation, deletion and Undo post accessibility announcements. Manual VoiceOver, focus return and hardware-keyboard passes remain open for the Framework7 verification. |

## Original Framework7 handoff

The [Fleet UIKit implementation requirements](005-uikit-lit.md) carry this layout and its interaction criteria forward and identify the components used by the current app.

| Width in CSS pixels | Framework7 v9 layout | Navigation |
| --- | --- | --- |
| 900 or wider | Lists, Todos and a detail pane with flexible width | Select a list in place. Select a todo to open its detail alongside the rows. |
| 700 through 899 | Todos and detail | Open Lists with the toolbar action. Close Lists when a list is selected. |
| Below 700 | Full-width views | The Lists → Todos → Todo stack preserves back navigation. |

Use the app's Framework7 list and form components for the SwiftUI `List` and `Form`. Use a sheet for a due day, a confirmed dialog for deleting a list, and an inline action for Undo Delete. Keep the completion control at least 44px square. Keep the visible overdue text and icon as well as the colour. Move focus to a meaningful return target when a detail disappears. Expose completion and selection individually in a row, and announce validation, deletion and Undo through the appropriate live regions. Match viewport dimensions through the Framework7 v9 evidence process before release. [Framework7 v9 Implementation Standard](https://flying-dice.atlassian.net/wiki/spaces/NEOC/pages/47972369)

### Host events and failed saves

- Keep an editable draft separate from acknowledged board data. On failure keep the draft and show the Retry banner above the todos. Retry reloads the board and leaves any unsent draft in place. Switching lists clears the banner. Initial load failure uses Try Again and has no board to show.
- Apply a pushed board change while the screen is open. If agent completion removes the selected todo from the current scope, close the detail and return focus to the current list. If the selected personal list was removed elsewhere, return to All. Reload when the connection returns.
- Recompute Today and the overdue label at the next local midnight. Store due days as calendar dates. Keep the original creation order when restoring an item.
- Preserve current list, selected todo and any draft when the viewport changes. A compact view uses the same selection to reopen the detail when expanding.

## Known limits

The baseline is a UI and local-state prototype. Production data synchronisation and agent operations are still governed by the [agent contract](001-agent-todos.md) and the related stories. The open product questions remain in the [vault index](../index.md#open-questions). No scope change was required for the port design.

## Related

- [Browse todos](../stories/001-browse-todos.md)
- [Add a todo](../stories/002-add-a-todo.md)
- [Complete and restore a todo](../stories/003-complete-and-restore-a-todo.md)
- [Rename a todo](../stories/004-rename-a-todo.md)
- [Set notes, a due day and a flag](../stories/005-set-notes-due-and-flag.md)
- [Delete a todo](../stories/006-delete-a-todo.md)
- [Add a list](../stories/007-add-a-list.md)
- [Delete a list](../stories/008-delete-a-list.md)
- [Recover from a failure](../stories/009-recover-from-a-failure.md)
- [Follow changes an agent makes](../stories/010-follow-agent-changes.md)
- [Three columns that collapse to a stack](../decisions/007-three-columns-that-collapse-to-a-stack.md)
