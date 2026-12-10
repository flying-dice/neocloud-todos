local http = require("neocloud:http")
local sql = require("neocloud:sql")
local unicode = require("@neoc/unicode")

local colours = { blue = true, red = true, orange = true, yellow = true, green = true, purple = true, brown = true }
local list_lock = "SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':todo-lists'))"
local schema = [[
CREATE TABLE IF NOT EXISTS todo_lists (
  id serial PRIMARY KEY,
  name text NOT NULL,
  colour text NOT NULL CHECK (colour IN ('blue','red','orange','yellow','green','purple','brown'))
);
CREATE UNIQUE INDEX IF NOT EXISTS todo_lists_name ON todo_lists (lower(name COLLATE pg_c_utf8));
CREATE SEQUENCE IF NOT EXISTS todo_completions;
CREATE TABLE IF NOT EXISTS todo_items (
  id serial PRIMARY KEY,
  list_id integer NOT NULL REFERENCES todo_lists ON DELETE CASCADE,
  title text NOT NULL,
  notes text NOT NULL DEFAULT '',
  due date,
  flagged boolean NOT NULL DEFAULT false,
  completed_order bigint,
  removed_at timestamptz,
  undo_token uuid
);
CREATE INDEX IF NOT EXISTS todo_items_list ON todo_items(list_id);
CREATE TABLE IF NOT EXISTS todo_settings (
  key text PRIMARY KEY,
  value integer NOT NULL
);
INSERT INTO todo_settings(key, value) VALUES ('lists-created', 0) ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION todo_count_list() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE todo_settings SET value = value + 1 WHERE key = 'lists-created';
  RETURN NEW;
END;
$$;
CREATE OR REPLACE TRIGGER todo_list_created AFTER INSERT ON todo_lists
  FOR EACH ROW EXECUTE FUNCTION todo_count_list();
]]

local initialized = false
local function setup()
	if not initialized then
		sql.batch({ { sql = list_lock }, { sql = schema } })
		initialized = true
	end
end

local function trim(value)
	return if type(value) == "string" then value:match("^%s*(.-)%s*$") else ""
end

local function read(value, key)
	if value == nil then return nil end
	if type(value) == "table" then return value[key] end
	return value:get(key)
end

local function fail(status, message)
	return http.response(status, { error = message })
end

local function first(query, params)
	local rows = sql.query(query, params or {})
	return rows and rows:get(1)
end

local function document(query, params)
	local row = first(query, params)
	return row and row:get("doc")
end

local function valid_day(value)
	local y, m, d = value:match("^(%d%d%d%d)%-(%d%d)%-(%d%d)$")
	local year, month, day = tonumber(y), tonumber(m), tonumber(d)
	if not year or year < 1 or not month or month < 1 or month > 12 or not day or day < 1 then
		return false
	end
	local leap = year % 4 == 0 and (year % 100 ~= 0 or year % 400 == 0)
	local days = { 31, if leap then 29 else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31 }
	return day <= days[month]
end

local function values(input)
	local title = trim(read(input, "title"))
	local notes = read(input, "notes")
	local due = read(input, "due")
	local flagged = read(input, "flagged")
	if title == "" then return nil, "A todo needs a title." end
	if unicode.grapheme_count(title) > 500 then return nil, "A title can have at most 500 characters." end
	if notes ~= nil and type(notes) ~= "string" then return nil, "Notes must be text." end
	notes = notes or ""
	if unicode.grapheme_count(notes) > 2000 then return nil, "Notes can have at most 2,000 characters." end
	due = if due == nil then "" else due
	if type(due) ~= "string" or (due ~= "" and not valid_day(due)) then
		return nil, "A day is written like 2026-06-09."
	end
	if flagged ~= nil and type(flagged) ~= "boolean" then return nil, "Flagged must be true or false." end
	return { title, notes, due, flagged == true }
end

local function board()
	return document([[
SELECT json_build_object(
 'lists', (SELECT coalesce(json_agg(json_build_object('id', id, 'name', name, 'colour', colour) ORDER BY id), '[]') FROM todo_lists),
 'todos', (SELECT coalesce(json_agg(json_build_object(
   'id', id, 'list', list_id, 'title', title, 'notes', notes, 'due', coalesce(to_char(due,'YYYY-MM-DD'), ''),
   'flagged', flagged, 'completed', completed_order) ORDER BY id), '[]') FROM todo_items WHERE removed_at IS NULL),
 'listsCreated', (SELECT value FROM todo_settings WHERE key = 'lists-created')
) AS doc]])
end

local function add_todo(input, as_agent)
	local params, problem = values(input)
	if not params then return nil, problem, 400 end
	local target = read(input, "list")
	local name, id = "", 0
	if as_agent then
		if target ~= nil and type(target) ~= "string" then return nil, "A list name must be text.", 400 end
		name = trim(target)
	elseif target ~= nil then
		if type(target) ~= "number" or target < 1 or target > 2147483647 or target % 1 ~= 0 then
			return nil, "There is no such list.", 404
		end
		id = target
	end
	table.insert(params, name)
	table.insert(params, id)
	local doc = document([[
INSERT INTO todo_items(list_id, title, notes, due, flagged)
 SELECT l.id, $1, $2, nullif($3,'')::date, $4
 FROM todo_lists l WHERE ($5 = '' OR lower(l.name COLLATE pg_c_utf8) = lower($5 COLLATE pg_c_utf8))
   AND ($6::integer = 0 OR l.id = $6)
 ORDER BY l.id LIMIT 1 FOR KEY SHARE
 RETURNING json_build_object('id', id, 'list', (SELECT name FROM todo_lists WHERE id = list_id)) AS doc
]], params)
	if doc then return doc end
	if name ~= "" then return nil, "There is no list called " .. name .. ".", 404 end
	if id ~= 0 then return nil, "There is no such list.", 404 end
	return nil, "There are no lists yet.", 409
end

local function list_todos(input)
	local raw = read(input, "list")
	if raw ~= nil and type(raw) ~= "string" then return nil, "A list name must be text.", 400 end
	local name = trim(raw)
	local done = read(input, "completed")
	if done ~= nil and type(done) ~= "boolean" then return nil, "Completed must be true or false.", 400 end
	if name ~= "" and not first("SELECT id FROM todo_lists WHERE lower(name COLLATE pg_c_utf8) = lower($1 COLLATE pg_c_utf8)", { name }) then
		return nil, "There is no list called " .. name .. ".", 404
	end
	local order = if done then "t.completed_order DESC" else "t.id"
	local limit = if done then " LIMIT 500" else ""
	return document([[
SELECT json_build_object('todos', coalesce(json_agg(result.doc), '[]')) AS doc FROM (
 SELECT json_build_object('id', t.id, 'title', t.title, 'list', l.name, 'notes', t.notes,
    'due', coalesce(to_char(t.due,'YYYY-MM-DD'), ''), 'flagged', t.flagged, 'done', $2::boolean) AS doc
 FROM todo_items t JOIN todo_lists l ON l.id = t.list_id
 WHERE t.removed_at IS NULL AND (t.completed_order IS NOT NULL) = $2
   AND ($1 = '' OR lower(l.name COLLATE pg_c_utf8) = lower($1 COLLATE pg_c_utf8))
 ORDER BY ]] .. order .. limit .. ") result", { name, done == true })
end

local function complete(id, done)
	return document([[
UPDATE todo_items SET completed_order = CASE WHEN $2::boolean THEN coalesce(completed_order, nextval('todo_completions')) END
 WHERE id = $1 AND removed_at IS NULL
 RETURNING json_build_object('id', id, 'title', title, 'done', $2::boolean) AS doc
]], { id, done })
end

local function body(req)
	local ok, input = pcall(req.json, req)
	if not ok or not input then return nil end
	return input
end

local function add_list(input)
	local name = trim(read(input, "name"))
	local colour = read(input, "colour")
	if name == "" then return fail(400, "A list needs a name.") end
	if unicode.grapheme_count(name) > 60 then return fail(400, "A list name can have at most 60 characters.") end
	if not colours[colour] then return fail(400, "Choose one of the list colours.") end
	local result = document([[
INSERT INTO todo_lists(name, colour) VALUES ($1, $2) ON CONFLICT DO NOTHING
 RETURNING json_build_object('id', id) AS doc
]], { name, colour })
	return if result then http.response(201, result) else fail(409, "A list with this name already exists.")
end

local function delete_list(id)
	local result = sql.batch({
		{ sql = list_lock },
		{ sql = "DELETE FROM todo_lists WHERE id = $1 AND (SELECT count(*) FROM todo_lists) > 1 RETURNING id",
			params = { id }, rows = true },
		{ sql = "SELECT id FROM todo_lists WHERE id = $1", params = { id }, rows = true },
	})
	if result:get(2):get("rows"):get(1) then return board() end
	return if result:get(3):get("rows"):get(1)
		then fail(409, "The last list cannot be deleted.") else fail(404, "There is no such list.")
end

local function update(id, input)
	local params, problem = values(input)
	if not params then return fail(400, problem) end
	table.insert(params, id)
	local row = first([[
UPDATE todo_items SET title = $1, notes = $2, due = nullif($3,'')::date, flagged = $4
 WHERE id = $5 AND removed_at IS NULL RETURNING id
]], params)
	return if row then board() else fail(404, "There is no such todo.")
end

local function remove(id)
	local doc = document([[
UPDATE todo_items SET removed_at = clock_timestamp(), undo_token = gen_random_uuid()
 WHERE id = $1 AND removed_at IS NULL RETURNING json_build_object('undo', undo_token) AS doc
]], { id })
	return doc or fail(404, "There is no such todo.")
end

local function undo(input)
	local token = read(input, "undo")
	if type(token) ~= "string" or #token ~= 36 or not token:match("^[a-f0-9%-]+$") then
		return fail(400, "This undo request is invalid.")
	end
	local row = first([[
UPDATE todo_items SET undo_token = NULL, removed_at = NULL
 WHERE undo_token::text = $1 AND removed_at > clock_timestamp() - interval '1 day' RETURNING id
]], { token })
	return if row then board() else fail(404, "This todo can no longer be restored.")
end

local function agent(f, ...)
	setup()
	local result, problem = f(...)
	return result or { error = problem or "There is no such todo." }
end

local function agent_id(input)
	local id = read(input, "id")
	if type(id) ~= "number" or id < 1 or id > 2147483647 or id % 1 ~= 0 then return nil end
	return id
end

pcall(function()
	require("kv://apps/registry"):put("todos", {
		title = "Todos", url = "/apps/todos/", icon = "checkmark_circle", color = "#2671c4",
		description = "Keep track of tasks with smart lists and lists of your own.",
	})
end)

http.on_request(function(req)
	local method, path = req.method, req.path
	if method == "GET" and path == "/api/health" then return { status = "ok" } end
	if not path:match("^/api/") then return fail(404, "Not found") end
	setup()
	if method == "GET" and path == "/api/board" then return board() end
	if method == "POST" and path == "/api/lists" then return add_list(body(req)) end
	if method == "POST" and path == "/api/todos" then
		local result, problem, status = add_todo(body(req), false)
		return if result then http.response(201, result) else fail(status, problem)
	end
	if method == "POST" and path == "/api/todos/undo" then return undo(body(req)) end
	local list = tonumber(path:match("^/api/lists/(%d+)$"))
	if list and list <= 2147483647 and method == "DELETE" then return delete_list(list) end
	local id, action = path:match("^/api/todos/(%d+)/?(%a*)$")
	id = tonumber(id)
	if id and id <= 2147483647 then
		if action == "" and method == "PUT" then return update(id, body(req)) end
		if action == "" and method == "DELETE" then return remove(id) end
		if method == "POST" and (action == "complete" or action == "restore") then
			if complete(id, action == "complete") then return board() end
			return fail(404, "There is no such todo.")
		end
	end
	return fail(404, "Not found")
end)

return {
	tools_list_todos = function(input) return agent(list_todos, input) end,
	tools_add_todo = function(input) return agent(add_todo, input, true) end,
	tools_complete_todo = function(input)
		local id = agent_id(input)
		return if id then agent(complete, id, true) else { error = "There is no such todo." }
	end,
}
