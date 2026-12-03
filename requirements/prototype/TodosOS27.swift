import Accessibility
import SwiftUI

// MARK: - Product model

enum ListColour: String, CaseIterable, Identifiable {
    case blue, red, orange, yellow, green, purple, brown

    var id: Self { self }

    var tint: Color {
        switch self {
        case .blue: .blue
        case .red: .red
        case .orange: .orange
        case .yellow: .yellow
        case .green: .green
        case .purple: .purple
        case .brown: .brown
        }
    }
}

struct TodoList: Identifiable {
    let id: Int
    let name: String
    let colour: ListColour
}

struct Todo: Identifiable {
    let id: Int
    let list: Int
    var title: String
    var notes = ""
    var due: Date?
    var flagged = false
    var completion: Int?
}

enum Scope: Hashable {
    case today, scheduled, all, flagged, completed, own(Int)

    static let smart: [Scope] = [.today, .scheduled, .all, .flagged, .completed]

    var symbol: String {
        switch self {
        case .today: "calendar"
        case .scheduled: "calendar.badge.clock"
        case .all: "tray"
        case .flagged: "flag"
        case .completed: "checkmark.circle"
        case .own: "list.bullet"
        }
    }

    var tint: Color {
        switch self {
        case .today: .blue
        case .scheduled: .red
        case .all: .indigo
        case .flagged: .orange
        case .completed: .green
        case .own: .accentColor
        }
    }
}

struct Board {
    var lists: [TodoList] = []
    var todos: [Todo] = []
    private var nextTodo = 1
    private var nextList = 1
    private var nextCompletion = 1

    var nextColour: ListColour {
        ListColour.allCases[(nextList - 1) % ListColour.allCases.count]
    }

    func name(_ scope: Scope) -> String {
        switch scope {
        case .today: "Today"
        case .scheduled: "Scheduled"
        case .all: "All"
        case .flagged: "Flagged"
        case .completed: "Completed"
        case .own(let id): lists.first { $0.id == id }?.name ?? "List"
        }
    }

    func rows(in scope: Scope, today: Date) -> [Todo] {
        if scope == .completed {
            return todos.filter { $0.completion != nil }
                .sorted { ($0.completion ?? 0) > ($1.completion ?? 0) }
        }
        let open = todos.filter { $0.completion == nil }
        switch scope {
        case .today, .scheduled:
            return open.filter { todo in
                guard let due = todo.due else { return false }
                return scope == .scheduled || due <= today
            }.sorted { ($0.due ?? today, $0.id) < ($1.due ?? today, $1.id) }
        case .all: return open.sorted { $0.id < $1.id }
        case .flagged: return open.filter(\.flagged).sorted { $0.id < $1.id }
        case .own(let id): return open.filter { $0.list == id }.sorted { $0.id < $1.id }
        case .completed: return []
        }
    }

    func listError(_ name: String) -> String? {
        if name.cleaned.isEmpty { return "A list needs a name." }
        if name.cleaned.count > 60 { return "A list name can have at most 60 characters." }
        if lists.contains(where: { $0.name.caseInsensitiveCompare(name.cleaned) == .orderedSame }) {
            return "A list with this name already exists."
        }
        return nil
    }

    @discardableResult
    mutating func addList(_ name: String, colour: ListColour) -> Int? {
        guard listError(name) == nil else { return nil }
        let id = nextList
        nextList += 1
        lists.append(TodoList(id: id, name: name.cleaned, colour: colour))
        return id
    }

    @discardableResult
    mutating func add(_ title: String, in scope: Scope, today: Date) -> Int? {
        guard titleError(title) == nil, scope != .completed else { return nil }
        let list: Int
        if case .own(let id) = scope {
            guard lists.contains(where: { $0.id == id }) else { return nil }
            list = id
        } else {
            guard let first = lists.first else { return nil }
            list = first.id
        }
        let id = nextTodo
        nextTodo += 1
        todos.append(Todo(id: id, list: list, title: title.cleaned,
                          due: scope == .today || scope == .scheduled ? today : nil,
                          flagged: scope == .flagged))
        return id
    }

    mutating func update(_ id: Int, edit: (inout Todo) -> Void) {
        guard let index = todos.firstIndex(where: { $0.id == id }) else { return }
        edit(&todos[index])
    }

    mutating func toggleCompletion(_ id: Int) {
        let completion = nextCompletion
        update(id) { $0.completion = $0.completion == nil ? completion : nil }
        nextCompletion += 1
    }

    @discardableResult
    mutating func delete(_ id: Int) -> Todo? {
        guard let index = todos.firstIndex(where: { $0.id == id }) else { return nil }
        return todos.remove(at: index)
    }

    mutating func undoDelete(_ todo: Todo) {
        guard lists.contains(where: { $0.id == todo.list }),
              !todos.contains(where: { $0.id == todo.id }) else { return }
        todos.append(todo)
    }

    mutating func deleteList(_ id: Int) {
        guard lists.count > 1 else { return }
        lists.removeAll { $0.id == id }
        todos.removeAll { $0.list == id }
    }

    static func sample(today: Date) -> Board {
        var board = Board()
        board.addList("Personal", colour: .blue)
        board.addList("Work", colour: .purple)
        board.addList("Home", colour: .green)
        let overdue = board.add("Send the venue deposit", in: .today, today: today)
        let selected = board.add("Review the rollout checklist", in: .own(2), today: today)
        let later = board.add("Book the return train", in: .flagged, today: today)
        let completed = board.add("Share the meeting notes", in: .own(2), today: today)
        board.add("Sort the toolbox", in: .own(3), today: today)
        if let overdue {
            board.update(overdue) { $0.due = offsetDay(-1, from: today); $0.flagged = true }
        }
        if let selected {
            board.update(selected) {
                $0.due = today
                $0.notes = "Confirm the release owner and check that the rollback steps are current."
            }
        }
        if let later { board.update(later) { $0.due = offsetDay(1, from: today) } }
        if let completed { board.toggleCompletion(completed) }
        return board
    }
}

func titleError(_ title: String) -> String? {
    if title.cleaned.isEmpty { return "A todo needs a title." }
    if title.count > 500 { return "A title can have at most 500 characters." }
    return nil
}

extension String {
    fileprivate var cleaned: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}

func offsetDay(_ offset: Int, from date: Date) -> Date {
    Calendar.current.date(byAdding: .day, value: offset, to: date) ?? date
}

func dayLabel(_ day: Date, today: Date) -> String {
    if day == today { return "Today" }
    if day == offsetDay(-1, from: today) { return "Yesterday" }
    if day == offsetDay(1, from: today) { return "Tomorrow" }
    return day.formatted(date: .abbreviated, time: .omitted)
}

// MARK: - SwiftUI prototype

private func adaptiveColour(light: UInt32, dark: UInt32) -> Color {
    Color(uiColor: UIColor { traits in
        let hex = traits.userInterfaceStyle == .dark ? dark : light
        return UIColor(red: Double((hex >> 16) & 0xff) / 255,
                       green: Double((hex >> 8) & 0xff) / 255,
                       blue: Double(hex & 0xff) / 255, alpha: 1)
    })
}

private let errorText = adaptiveColour(light: 0xA61730, dark: 0xFF7887)
private let secondaryText = adaptiveColour(light: 0x555963, dark: 0xB7BAC1)
private let actionText = adaptiveColour(light: 0x005DB5, dark: 0x70B6FF)

enum Fixture: String {
    case inbox, lists, detail, empty, noLists = "no-lists", saveFailure = "save-failure", loadFailure = "load-failure"
}

enum PhonePage: Hashable {
    case todos, detail(Int)
}

enum ActiveSheet: String, Identifiable {
    case lists, newList

    var id: Self { self }
}

struct TodosView: View {
    @State private var board: Board
    @State private var scope = Scope.today
    @State private var selected: Int?
    @State private var path: [PhonePage]
    @State private var sheet: ActiveSheet?
    @State private var listToDelete: TodoList?
    @State private var loadingFailed: Bool
    @State private var saveFailed: Bool
    @State private var addDraft: String
    @State private var addError: String?
    @State private var deletedTodo: Todo?
    @State private var undoFocused = false
    @State private var undoHovered = false

    let today: Date
    let fixture: Fixture

    init(fixture: Fixture, today: Date) {
        self.today = today
        self.fixture = fixture
        var initial = Board.sample(today: today)
        if fixture == .noLists { initial = Board() }
        if fixture == .empty { initial.todos = [] }
        let selection = fixture == .detail ? initial.todos.first { $0.title == "Review the rollout checklist" }?.id : nil
        var initialPath: [PhonePage] = fixture == .lists ? [] : [.todos]
        if let selection { initialPath.append(.detail(selection)) }
        _board = State(initialValue: initial)
        _selected = State(initialValue: selection)
        _path = State(initialValue: initialPath)
        _loadingFailed = State(initialValue: fixture == .loadFailure)
        _saveFailed = State(initialValue: fixture == .saveFailure)
        _addDraft = State(initialValue: fixture == .saveFailure ? "Print the travel itinerary" : "")
    }

    var body: some View {
        GeometryReader { geometry in
            let width = geometry.size.width
            if loadingFailed {
                loadFailure
            } else if width >= 700 {
                HStack(spacing: 0) {
                    if width >= 900 {
                        NavigationStack { sidebar(compact: false) }
                            .frame(width: min(270, width * 0.27))
                        Divider()
                    }
                    NavigationStack { taskList(showLists: width < 900) }
                        .frame(width: min(390, width * 0.38))
                    Divider()
                    NavigationStack {
                        if let todo = board.todos.first(where: { $0.id == selected }) {
                            detail(todo)
                        } else {
                            ContentUnavailableView("Select a Todo", systemImage: "checklist",
                                                   description: Text("Choose a todo to see its details."))
                        }
                    }
                }
            } else {
                NavigationStack(path: $path) {
                    sidebar(compact: true)
                        .navigationDestination(for: PhonePage.self) { page in
                            switch page {
                            case .todos: taskList(showLists: false)
                            case .detail(let id):
                                if let todo = board.todos.first(where: { $0.id == id }) { detail(todo) }
                            }
                        }
                }
            }
        }
        .onChange(of: path) { _, pages in
            if case .detail(let id) = pages.last { selected = id }
            else { selected = nil }
        }
        .sheet(item: $sheet) { current in
            switch current {
            case .lists: NavigationStack { sidebar(compact: false) }
            case .newList: newListSheet
            }
        }
        .alert("Delete List?", isPresented: Binding(get: { listToDelete != nil }, set: { visible in
            if !visible { listToDelete = nil }
        }), presenting: listToDelete) { list in
            Button("Cancel", role: .cancel) {}
            Button("Delete", role: .destructive) {
                board.deleteList(list.id)
                if deletedTodo?.list == list.id { deletedTodo = nil }
                if sheet == .lists { sheet = nil }
                select(.all)
            }
        } message: { list in
            Text("“\(list.name)” and all of its todos will be deleted.")
        }
        .task(id: deletedTodo?.id) {
            guard let deletedTodo else { return }
            try? await Task.sleep(for: .seconds(10))
            guard !Task.isCancelled else { return }
            while undoFocused || undoHovered {
                try? await Task.sleep(for: .seconds(1))
                guard !Task.isCancelled else { return }
            }
            if self.deletedTodo?.id == deletedTodo.id { self.deletedTodo = nil }
        }
    }

    private func sidebar(compact: Bool) -> some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 100), spacing: 8)], spacing: 8) {
                    ForEach(Scope.smart, id: \.self) { item in
                        let count = board.rows(in: item, today: today).count
                        Button { select(item) } label: {
                            VStack(alignment: .leading, spacing: 9) {
                                ViewThatFits(in: .horizontal) {
                                    HStack {
                                        Image(systemName: item.symbol).foregroundStyle(item.tint)
                                        Spacer(minLength: 4)
                                        Text(count.formatted()).font(.headline.monospacedDigit())
                                    }
                                    VStack(alignment: .leading) {
                                        Image(systemName: item.symbol).foregroundStyle(item.tint)
                                        Text(count.formatted()).font(.headline.monospacedDigit())
                                    }
                                }
                                Text(board.name(item)).font(.subheadline.weight(.semibold))
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                            .padding(10)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(scope == item ? AnyShapeStyle(.tint.opacity(0.17))
                                : AnyShapeStyle(.quaternary.opacity(0.55)), in: .rect(cornerRadius: 14))
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("\(board.name(item)), \(count) todos")
                        .accessibilityAddTraits(scope == item ? .isSelected : [])
                    }
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text("My Lists").font(.headline).accessibilityAddTraits(.isHeader)
                    ForEach(board.lists) { list in
                        let item = Scope.own(list.id)
                        let count = board.rows(in: item, today: today).count
                        Button { select(item) } label: {
                            HStack {
                                Label(list.name, systemImage: item.symbol)
                                    .labelStyle(ListLabelStyle(tint: list.colour.tint))
                                Spacer()
                                Text(count.formatted()).foregroundStyle(secondaryText).monospacedDigit()
                            }
                            .padding(.horizontal, 8)
                            .frame(minHeight: 44)
                            .background(scope == item ? AnyShapeStyle(.tint.opacity(0.17))
                                : AnyShapeStyle(.clear), in: .rect(cornerRadius: 8))
                            .contentShape(.rect)
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("\(list.name), \(count) open todos")
                        .accessibilityAddTraits(scope == item ? .isSelected : [])
                    }
                }
            }
            .padding(16)
        }
        .task { captureReady(when: fixture == .lists) }
        .navigationTitle("Lists")
        .navigationBarTitleDisplayMode(compact ? .large : .inline)
        .toolbar {
            if sheet == .lists {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Close", systemImage: "xmark") { sheet = nil }
                }
            }
        }
        .safeAreaInset(edge: .bottom) {
            Button {
                sheet = .newList
            } label: {
                Label("New List", systemImage: "plus.circle")
                    .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
            }
            .padding(.horizontal, 16)
            .background(.bar)
        }
    }

    private func select(_ item: Scope) {
        if sheet == .lists { sheet = nil }
        if scope != item { saveFailed = false; addError = nil }
        scope = item
        selected = nil
        path = [.todos]
    }

    private func taskList(showLists: Bool) -> some View {
        let rows = board.rows(in: scope, today: today)
        return VStack(spacing: 0) {
            if saveFailed {
                HStack {
                    Label("Changes didn’t save.", systemImage: "exclamationmark.triangle")
                        .foregroundStyle(.primary)
                    Spacer()
                    Button("Retry") {
                    saveFailed = false
                    AccessibilityNotification.Announcement("Todos reloaded.").post()
                }
                .frame(minHeight: 44)
                }
                .padding(.horizontal)
                .background(.quaternary)
                .accessibilityElement(children: .contain)
            }
            if rows.isEmpty { emptyFrame }
            else {
                List(rows) { todo in
                    row(todo).listRowBackground(selected == todo.id
                        ? Color.accentColor.opacity(0.12) : nil)
                }
                .listStyle(.plain)
            }
        }
        .task { captureReady(when: [.inbox, .empty, .noLists, .saveFailure].contains(fixture)) }
        .navigationTitle(board.name(scope))
        .toolbar {
            if showLists {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Lists", systemImage: "sidebar.left") { sheet = .lists }
                }
            }
            if case .own(let id) = scope, board.lists.count > 1,
               let list = board.lists.first(where: { $0.id == id }) {
                ToolbarItem(placement: .primaryAction) {
                    Menu("List Actions", systemImage: "ellipsis.circle") {
                        Button("Delete List", systemImage: "trash", role: .destructive) { listToDelete = list }
                    }
                }
            }
        }
        .safeAreaInset(edge: .bottom, spacing: 0) {
            if deletedTodo != nil || (scope != .completed && !board.lists.isEmpty) {
                VStack(spacing: 0) {
                    if let deletedTodo { undoBar(for: deletedTodo) }
                    if scope != .completed && !board.lists.isEmpty { composer }
                }
                .background(.bar)
            }
        }
    }

    private var emptyFrame: some View {
        ContentUnavailableView {
            Label(board.lists.isEmpty ? "No Lists" : "No Todos", systemImage: scope.symbol)
        } description: {
            Group {
                if board.lists.isEmpty { Text("Add a list to keep todos in.") }
                else if scope == .completed { Text("Nothing has been completed yet.") }
                else { Text("Type one below.") }
            }
            .foregroundStyle(secondaryText)
        }
    }

    private var loadFailure: some View {
        ContentUnavailableView {
            Label("Todos Didn’t Load", systemImage: "exclamationmark.triangle")
        } description: {
            Text("The board couldn’t be reached.").foregroundStyle(secondaryText)
        } actions: {
            Button("Try Again") { loadingFailed = false }.buttonStyle(.borderedProminent)
                .frame(minHeight: 44)
        }
        .task { captureReady(when: fixture == .loadFailure) }
    }

    private func row(_ todo: Todo) -> some View {
        let done = todo.completion != nil
        let list = board.name(.own(todo.list))
        let overdue = !done && (todo.due.map { $0 < today } ?? false)
        return HStack(spacing: 8) {
            Button {
                board.toggleCompletion(todo.id)
                closeIfHidden()
            } label: {
                Image(systemName: done ? "checkmark.circle.fill" : "circle")
                    .font(.title2)
                    .frame(width: 44, height: 44)
                    .contentShape(.rect)
            }
            .buttonStyle(.borderless)
            .accessibilityLabel(done ? "Restore \(todo.title)" : "Complete \(todo.title)")
            Button {
                selected = todo.id
                path = [.todos, .detail(todo.id)]
            } label: {
                HStack {
                    VStack(alignment: .leading, spacing: 3) {
                        Text(todo.title).foregroundStyle(done ? secondaryText : Color.primary)
                        if Scope.smart.contains(scope) {
                            Text(list).font(.footnote).foregroundStyle(secondaryText)
                        }
                        if let day = todo.due {
                            Label(dayLabel(day, today: today), systemImage: overdue ? "clock.badge.exclamationmark" : "calendar")
                                .font(overdue ? .footnote.weight(.semibold) : .footnote)
                                .foregroundStyle(overdue ? errorText : secondaryText)
                        }
                    }
                    Spacer(minLength: 4)
                    if todo.flagged {
                        Image(systemName: "flag.fill").foregroundStyle(.orange).accessibilityHidden(true)
                    }
                }
                .frame(maxWidth: .infinity, minHeight: 44, alignment: .leading)
                .contentShape(.rect)
            }
            .buttonStyle(.plain)
            .accessibilityLabel(todo.title)
            .accessibilityValue([list, todo.due.map { (overdue ? "Overdue, " : "") + dayLabel($0, today: today) },
                                 todo.flagged ? "Flagged" : nil, done ? "Completed" : "Open"].compactMap { $0 }.joined(separator: ", "))
            .accessibilityAddTraits(selected == todo.id ? .isSelected : [])
        }
    }

    private var composer: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(spacing: 8) {
                TextField("New todo", text: $addDraft)
                    .textFieldStyle(.roundedBorder)
                    .submitLabel(.done)
                    .onSubmit(addTodo)
                Button(action: addTodo) {
                    Image(systemName: "arrow.up.circle.fill")
                        .font(.title2)
                        .frame(width: 44, height: 44)
                }
                .buttonStyle(.borderless)
                .accessibilityLabel("Add todo")
                .disabled(addDraft.cleaned.isEmpty)
            }
            if let addError {
                Text(addError).font(.footnote).foregroundStyle(errorText)
            }
        }
        .padding(.horizontal, 12)
    }

    private func addTodo() {
        guard !addDraft.cleaned.isEmpty else { return }
        addError = titleError(addDraft)
        if let addError {
            AccessibilityNotification.Announcement(addError).post()
            return
        }
        guard !saveFailed else {
            AccessibilityNotification.Announcement("Changes didn’t save.").post()
            return
        }
        if board.add(addDraft, in: scope, today: today) != nil { addDraft = "" }
    }

    private func undoBar(for todo: Todo) -> some View {
        HStack {
            Text("Todo deleted")
            Spacer()
            Button("Undo Delete") {
                board.undoDelete(todo)
                deletedTodo = nil
                AccessibilityNotification.Announcement("Todo restored.").post()
            }
            .keyboardShortcut("z", modifiers: .command)
            .focusable()
            .modifier(ReportFocus { undoFocused = $0 })
            .onHover { undoHovered = $0 }
            .frame(minHeight: 44)
            Button("Dismiss", systemImage: "xmark") { deletedTodo = nil }
                .labelStyle(.iconOnly)
                .frame(width: 44, height: 44)
        }
        .padding(.leading, 16)
    }

    private func detail(_ todo: Todo) -> some View {
        TodoDetail(todo: todo, list: board.name(.own(todo.list)), today: today,
                   save: { edit in
                       guard !saveFailed else { return }
                       board.update(todo.id, edit: edit)
                       closeIfHidden()
                   }, delete: {
                       undoFocused = false
                       undoHovered = false
                       deletedTodo = board.delete(todo.id)
                       if deletedTodo != nil {
                           closeIfHidden()
                           AccessibilityNotification.Announcement("Todo deleted. Undo Delete is available.").post()
                       }
                   })
            .id(todo.id)
            .task { captureReady(when: fixture == .detail) }
    }

    private func captureReady(when expected: Bool) {
        if expected && ProcessInfo.processInfo.arguments.contains("--capture") {
            FileHandle.standardOutput.write(Data("capture-ready\n".utf8))
        }
    }

    private func closeIfHidden() {
        if let selected, !board.rows(in: scope, today: today).contains(where: { $0.id == selected }) {
            self.selected = nil
            path = [.todos]
        }
    }

    private var newListSheet: some View {
        NewListView(initialColour: board.nextColour, nameError: board.listError,
                    add: { name, colour in
                        if let id = board.addList(name, colour: colour) {
                            sheet = nil
                            select(.own(id))
                        }
                    }, cancel: { sheet = nil })
    }
}

struct ListLabelStyle: LabelStyle {
    let tint: Color

    func makeBody(configuration: Configuration) -> some View {
        HStack {
            configuration.icon.foregroundStyle(tint)
            configuration.title
        }
    }
}

struct ReportFocus: ViewModifier {
    @Environment(\.isFocused) private var isFocused
    let update: (Bool) -> Void

    init(_ update: @escaping (Bool) -> Void) { self.update = update }

    func body(content: Content) -> some View {
        content.onChange(of: isFocused) { _, focused in update(focused) }
    }
}

struct NewListView: View {
    @State private var name = ""
    @State private var colour: ListColour
    @State private var validation: String?
    let nameError: (String) -> String?
    let add: (String, ListColour) -> Void
    let cancel: () -> Void

    init(initialColour: ListColour, nameError: @escaping (String) -> String?,
         add: @escaping (String, ListColour) -> Void, cancel: @escaping () -> Void) {
        _colour = State(initialValue: initialColour)
        self.nameError = nameError
        self.add = add
        self.cancel = cancel
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Name", text: $name).onSubmit(submit)
                    Picker("Colour", selection: $colour) {
                        ForEach(ListColour.allCases) { item in
                            Label(item.rawValue.capitalized, systemImage: "circle.fill")
                                .labelStyle(ListLabelStyle(tint: item.tint)).tag(item)
                        }
                    }
                } footer: {
                    if let validation { Text(validation).foregroundStyle(errorText) }
                }
            }
            .navigationTitle("New List")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel", action: cancel) }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Add", action: submit).disabled(name.cleaned.isEmpty)
                }
            }
        }
    }

    private func submit() {
        validation = nameError(name)
        if let validation {
            AccessibilityNotification.Announcement(validation).post()
        } else {
            add(name, colour)
        }
    }
}

struct TodoDetail: View {
    let todo: Todo
    let list: String
    let today: Date
    let save: ((inout Todo) -> Void) -> Void
    let delete: () -> Void

    @State private var title: String
    @State private var notes: String
    @State private var chooseDue = false
    @State private var invalidBlankTitle = false
    @FocusState private var titleFocused: Bool

    init(todo: Todo, list: String, today: Date,
         save: @escaping ((inout Todo) -> Void) -> Void, delete: @escaping () -> Void) {
        self.todo = todo
        self.list = list
        self.today = today
        self.save = save
        self.delete = delete
        _title = State(initialValue: todo.title)
        _notes = State(initialValue: todo.notes)
    }

    var body: some View {
        Form {
            Section {
                TextField("Title", text: $title, axis: .vertical)
                    .focused($titleFocused)
                    .font(.headline)
                    .accessibilityLabel("Title")
                    .onChange(of: title) { _, value in
                        if titleError(value) == nil {
                            save { $0.title = value.cleaned }
                        }
                    }
                    .onChange(of: titleFocused) { _, focused in
                        if focused {
                            invalidBlankTitle = false
                        } else if title.cleaned.isEmpty {
                            invalidBlankTitle = true
                            title = todo.title
                        }
                    }
            } footer: {
                if let error = titleError(title) ?? (invalidBlankTitle ? "A todo needs a title." : nil) {
                    Text(error).foregroundStyle(errorText)
                }
            }
            Section {
                TextField("Add notes", text: $notes, axis: .vertical)
                    .lineLimit(3...8)
                    .accessibilityLabel("Notes")
                    .onChange(of: notes) { _, value in
                        if value.count <= 2_000 { save { $0.notes = value } }
                    }
            } header: {
                Text("Notes").foregroundStyle(secondaryText)
            } footer: {
                if notes.count > 2_000 {
                    Text("Notes can have at most 2,000 characters.").foregroundStyle(errorText)
                }
            }
            Section {
                Button { chooseDue = true } label: {
                    let overdue = todo.completion == nil && (todo.due.map { $0 < today } ?? false)
                    LabeledContent("Due") {
                        Text(todo.due.map { dayLabel($0, today: today) } ?? "None")
                            .fontWeight(overdue ? .semibold : .regular)
                            .foregroundStyle(overdue ? errorText : secondaryText)
                            .accessibilityLabel(todo.due.map { (overdue ? "Overdue, " : "") + dayLabel($0, today: today) } ?? "None")
                    }
                }
                .foregroundStyle(.primary)
                .frame(minHeight: 30)
                Toggle("Flagged", isOn: Binding(get: { todo.flagged }, set: { flagged in save { $0.flagged = flagged } }))
                LabeledContent("List") { Text(list).foregroundStyle(secondaryText) }
            }
            Section {
                Button(role: .destructive, action: delete) {
                    Text("Delete Todo").foregroundStyle(errorText)
                }
            }
        }
        .navigationTitle("Todo")
        .navigationBarTitleDisplayMode(.inline)
        .sheet(isPresented: $chooseDue) {
            DueSheet(due: todo.due, today: today) { value in
                chooseDue = false
                save { $0.due = value }
            }
        }
    }
}

struct DueSheet: View {
    @Environment(\.dismiss) private var dismiss
    @State private var day: Date
    @State private var hasDate: Bool
    let today: Date
    let save: (Date?) -> Void

    init(due: Date?, today: Date, save: @escaping (Date?) -> Void) {
        _day = State(initialValue: due ?? today)
        _hasDate = State(initialValue: due != nil)
        self.today = today
        self.save = save
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Button("Today") { pick(0) }
                    Button("Tomorrow") { pick(1) }
                    Button("Next Week") { pick(7) }
                }
                Section {
                    DatePicker("Due day", selection: Binding(get: { day }, set: { selection in
                        day = Calendar.current.startOfDay(for: selection)
                        hasDate = true
                    }), displayedComponents: .date)
                    .datePickerStyle(.graphical)
                } footer: {
                    if !hasDate { Text("No date selected") }
                }
                Section {
                    Button("Clear Date", role: .destructive) { hasDate = false }
                        .disabled(!hasDate)
                }
            }
            .navigationTitle("Due Day")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save(hasDate ? day : nil) }
                }
            }
        }
    }

    private func pick(_ offset: Int) {
        day = offsetDay(offset, from: today)
        hasDate = true
    }
}

// MARK: - Simulator entry point and self-test

@main
struct TodosPrototype: App {
    private let fixture: Fixture
    private let viewport: CGSize?
    private let today = Calendar.current.startOfDay(for: Date(timeIntervalSince1970: 1_796_299_200))

    init() {
        let arguments = ProcessInfo.processInfo.arguments
        if arguments.contains("--selftest") {
            Self.runChecks(today: today)
            exit(0)
        }
        let index = arguments.firstIndex(of: "--state")
        fixture = index.flatMap { arguments.dropFirst($0 + 1).first }.flatMap(Fixture.init) ?? .inbox
        if let flag = arguments.firstIndex(of: "--viewport"),
           let raw = arguments.dropFirst(flag + 1).first {
            let size = raw.split(separator: "x").compactMap { Double($0) }
            viewport = size.count == 2 ? CGSize(width: size[0], height: size[1]) : nil
        } else {
            viewport = nil
        }
    }

    var body: some Scene {
        WindowGroup {
            TodosView(fixture: fixture, today: today)
                .tint(actionText)
                .frame(width: viewport?.width, height: viewport?.height)
                .clipped()
        }
    }

    private static func runChecks(today: Date) {
        var board = Board.sample(today: today)
        precondition(Scope.smart.map { board.rows(in: $0, today: today).count } == [2, 3, 4, 2, 1])
        precondition(board.rows(in: .today, today: today).first?.title == "Send the venue deposit")
        precondition(board.listError(" WORK ") == "A list with this name already exists.")
        precondition(board.addList(String(repeating: "x", count: 61), colour: .blue) == nil)
        precondition(board.nextColour == .yellow)
        precondition(titleError(String(repeating: "x", count: 500)) == nil)
        precondition(titleError(String(repeating: "x", count: 501)) != nil)
        precondition(board.add("   ", in: .today, today: today) == nil)
        precondition(board.add("In Completed", in: .completed, today: today) == nil)
        guard let id = board.add("Check the package", in: .flagged, today: today),
              let personal = board.lists.first else { preconditionFailure("Could not add fixture") }
        precondition(board.rows(in: .flagged, today: today).last?.id == id)
        precondition(board.rows(in: .own(personal.id), today: today).last?.id == id)
        board.toggleCompletion(id)
        precondition(board.rows(in: .completed, today: today).first?.id == id)
        board.toggleCompletion(id)
        precondition(board.rows(in: .all, today: today).last?.id == id)
        board.update(id) { $0.notes = "Test notes"; $0.due = today }
        guard let deleted = board.delete(id) else { preconditionFailure("Could not delete fixture") }
        precondition(!board.rows(in: .all, today: today).contains { $0.id == id })
        board.undoDelete(deleted)
        precondition(board.todos.last?.notes == "Test notes" && board.todos.last?.due == today)
        board.deleteList(personal.id)
        precondition(!board.todos.contains { $0.list == personal.id })
        board.deleteList(2)
        board.deleteList(3)
        precondition(board.lists.count == 1)
        print("PASS: Todos prototype board checks")
    }
}
