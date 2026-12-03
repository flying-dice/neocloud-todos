---
type: design
status: DRAFT
---

# Todos for NeoCloud on OS 27

This is the design for [NEOC-583](https://flying-dice.atlassian.net/browse/NEOC-583). The [requirements index](../index.md) defines the port scope. The [prior design](002-todos-window.md) records the vOS design history.

## Discover

Todos serves one person and agents acting for them. People need to capture a todo from the list already open, keep due days and flag useful items, and finish or restore tasks without losing context. The same board reflects agent additions and completion. The [agent contract](001-agent-todos.md) limits agents to list, add and complete.

## Define

Keep Today as the entry point. Preserve five computed views and the person's own lists. The same Lists, Todos and Detail screens must be reachable on every viewport. A failed save must retain the user's input. Todo deletion is reversible and deleting a list needs a named confirmation.

## Develop

Use a compact SwiftUI navigation stack, two columns with a Lists action at medium widths, and three columns at wide widths. Use native lists, form controls, sheets and symbols so the prototype uses platform navigation, text sizing and input behaviours.

Apple guidance consulted through Sosumi:

- Let a split view adapt its panes and keep their content available in compact navigation. [Split views](https://sosumi.ai/design/human-interface-guidelines/split-views), [NavigationSplitView](https://sosumi.ai/documentation/swiftui/navigationsplitview)
- Use lists for scannable rows and selection. [List](https://sosumi.ai/documentation/swiftui/list)
- Provide meaningful action labels and avoid relying on colour for urgency. [Accessibility](https://sosumi.ai/design/human-interface-guidelines/accessibility)

## Related

- [Browse todos](../stories/001-browse-todos.md)
- [Add a todo](../stories/002-add-a-todo.md)
- [Set notes, a due day and a flag](../stories/005-set-notes-due-and-flag.md)
- [Delete a todo](../stories/006-delete-a-todo.md)
- [Recover from a failure](../stories/009-recover-from-a-failure.md)
- [Three columns that collapse to a stack](../decisions/007-three-columns-that-collapse-to-a-stack.md)
