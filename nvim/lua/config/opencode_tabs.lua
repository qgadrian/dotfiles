local M = {}
local directory = vim.fn.expand("~/.cache/opencode-nvim-tabs")
local badges = { needs_input = "❓ ", error = "❌ ", background = "🔧 ", working = "🟢 ", idle = "⏰ " }
local priority = { needs_input = 5, error = 4, background = 3, working = 2, idle = 1 }
local tabs = {}
local timer
local formatters = setmetatable({}, { __mode = "k" })

local function snapshots()
  local records = {}
  local entries = vim.uv.fs_scandir(directory)
  if not entries then return records end
  local now = os.time()
  while true do
    local entry, kind = vim.uv.fs_scandir_next(entries)
    if not entry then break end
    local pid = kind == "file" and tonumber(entry:match("^(%d+)%.json$"))
    if pid then
      local path = directory .. "/" .. entry
      local stat = vim.uv.fs_stat(path)
      if stat and now - stat.mtime.sec <= 5 and stat.size <= 16384 then
        local ok, lines = pcall(vim.fn.readfile, path, "", 1)
        if ok and lines[1] then
          local decoded, data = pcall(vim.json.decode, lines[1])
          if decoded and type(data) == "table" and type(data.title) == "string" and badges[data.badge] then
            data.title = vim.fn.strcharpart(vim.trim(data.title:gsub("%c", " ")), 0, 64)
            records[pid] = data
          end
        end
      end
    end
  end
  return records
end

local function terminal_state(pid, records)
  local queue = { pid }
  local best
  for index = 1, 64 do
    local current = queue[index]
    if not current then break end
    local data = records[current]
    if data then
      if not best or priority[data.badge] > priority[best.badge] then best = data end
    else
      -- A TUI owns this terminal branch; its subprocesses are not separate tabs.
      local ok, children = pcall(vim.api.nvim_get_proc_children, current)
      if ok then vim.list_extend(queue, children) end
    end
  end
  return best
end

function M.terminal_snapshot(buf, records)
  if vim.bo[buf].buftype ~= "terminal" then return end
  local ok, pid = pcall(vim.fn.jobpid, vim.bo[buf].channel)
  if ok and pid > 0 then return terminal_state(pid, records or snapshots()) end
end

local function scan()
  local records = snapshots()
  local next_tabs = {}
  if next(records) then
    for _, tab in ipairs(vim.api.nvim_list_tabpages()) do
      for _, win in ipairs(vim.api.nvim_tabpage_list_wins(tab)) do
        local buf = vim.api.nvim_win_get_buf(win)
        local data = M.terminal_snapshot(buf, records)
        local old = next_tabs[tab]
        if data and (not old or priority[data.badge] > priority[old.badge]) then next_tabs[tab] = data end
      end
    end
  end
  if not vim.deep_equal(tabs, next_tabs) then
    tabs = next_tabs
    vim.cmd.redrawtabline()
  end
end

function M.wrap(original)
  if formatters[original] then return original end
  if not timer then
    timer = vim.uv.new_timer()
    timer:start(0, 2000, vim.schedule_wrap(scan))
  end
  local formatter = function(item)
    local state = tabs[item.tabnr]
    if not state then return original(item) end
    local ok, manual = pcall(vim.api.nvim_tabpage_get_var, item.tabnr, "name")
    local title = state.title ~= "" and state.title or item.name
    if ok and type(manual) == "string" and manual ~= "" then title = manual end
    return badges[state.badge] .. title
  end
  formatters[formatter] = true
  return formatter
end

-- Apply to an already-running instance without re-sourcing terminal autocmds.
function M.attach()
  local config = require("bufferline.config").get()
  local formatter = M.wrap(config.options.name_formatter)
  config.options.name_formatter = formatter
  config.user.options.name_formatter = formatter
  scan()
  vim.cmd.redrawtabline()
end

return M
