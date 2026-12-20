-- Keymaps are automatically loaded on the VeryLazy event
-- Default keymaps that are always set: https://github.com/LazyVim/LazyVim/blob/main/lua/lazyvim/config/keymaps.lua
-- Add any additional keymaps here

-- To quickly jump to next/previous match
vim.keymap.set("n", "*", "*``", { noremap = true, silent = false })

-- Terminal shortcuts
-- noremap <leader>term :let $VIM_DIR=expand('%:p:h')<CR>:term!<CR>
vim.keymap.set("n", "<leader>term", ":let $VIM_DIR=expand('%:p:h')<CR>:term<CR>")
vim.keymap.set("n", "<leader>tb", ":new<CR>:let $VIM_DIR=expand('FindRootDirectory()')<CR>:terminal<CR>")
vim.keymap.set("n", "<leader>tvb", ":vnew<CR>:let $VIM_DIR=expand('%:p:h')<CR>:terminal<CR>")

-- Increase window size
vim.keymap.set("n", "<C-S-9>", "<cmd>vertical resize -2<cr>", { desc = "Decrease Window Width" })
vim.keymap.set("n", "<C-S-0>", "<cmd>vertical resize +2<cr>", { desc = "Increase Window Width" })

-- Support nested vim's sessions
-- tnoremap <Esc> <C-\><C-n>
vim.keymap.set("t", "<Esc>", "<C-\\><C-n>", { noremap = true })
-- tnoremap <C-v><Esc> <Esc>
vim.keymap.set("t", "<C-v><Esc>", "<Esc>", { noremap = true })
-- tnoremap <C-[> <Esc>
vim.keymap.set("t", "<C-[>", "<Esc>", { noremap = true })

-- OpenCode pads terminal rows to the screen edge. Skip that padding when yanking.
vim.keymap.set("n", "Y", function()
  if not require("config.opencode_tabs").terminal_snapshot(vim.api.nvim_get_current_buf()) then return "y$" end
  local end_of_text = vim.api.nvim_get_current_line():match(".*%S()")
  if vim.v.count <= 1 and (not end_of_text or vim.fn.col(".") >= end_of_text) then return "<Ignore>" end
  return "yg_"
end, { expr = true, desc = "Yank to end of text in OpenCode" })

-- Select the row as characters so trailing screen padding stays unselected.
local opencode_row_selection = false
vim.keymap.set("n", "V", function()
  if not require("config.opencode_tabs").terminal_snapshot(vim.api.nvim_get_current_buf()) then return "V" end
  if not vim.api.nvim_get_current_line():find("%S") then return "<Ignore>" end
  opencode_row_selection = true
  return "0vg_"
end, { expr = true, desc = "Select row text in OpenCode" })

vim.api.nvim_create_autocmd("ModeChanged", {
  group = vim.api.nvim_create_augroup("OpenCodeRowSelection", { clear = true }),
  pattern = "v:*",
  callback = function() opencode_row_selection = false end,
})

for key, motion in pairs({ j = "j", k = "k", ["<Down>"] = "j", ["<Up>"] = "k" }) do
  vim.keymap.set("x", key, function()
    -- Preserve LazyVim's display-line movement for ordinary Visual selections.
    if not opencode_row_selection then return vim.v.count == 0 and "g" .. motion or motion end
    return motion .. "<Cmd>lua " ..
      "vim.cmd.normal({ vim.fn.line('.') < vim.fn.line('v') and 'og_o0' or 'o0og_', bang = true })<CR>"
  end, { expr = true, desc = "Extend OpenCode selection to the row text boundary" })
end

-- Highlight current word without moving
vim.keymap.set("n", "<leader>hw", ":let @/='\\<<C-R>=expand(\"<cword>\")<CR>\\>'<CR>:set hls<CR>", { noremap = true })

-- Reload current buffer file from disk
vim.keymap.set("n", "<leader>rf", "<cmd>e!<cr>", { noremap = true })

-- Delete hidden buffers
-- vim.keymap.set("n", "<leader>bD", Snacks.bufdelete, { desc = "Delete Buffer" })
vim.keymap.set("n", "<leader>bd", "<cmd>:bd<cr>", { desc = "Delete Buffer and Window" })

-- Copy file path to clipboard
-- vim.keymap.set("n", "<leader>ccp", "<cmd>let @+=expand('%')<cr>", { noremap = true })
vim.keymap.set("n", "<leader>ccp", function()
  local filepath = vim.fn.expand("%:p")
  local git_root = vim.fn.systemlist("git rev-parse --show-toplevel")[1]

  if git_root and git_root ~= "" then
    local relative = vim.fn.fnamemodify(filepath, ":." .. git_root)
    vim.fn.setreg("+", relative)
  else
    vim.fn.setreg("+", vim.fn.expand("%:."))
  end
end, { noremap = true })

-- Avoid blowup (does not happen anymore, kept for reference)
-- vim.keymap.set("n", "<C-z>", "<NOP>", { noremap = true })

-- Avoid annoyances when wanted to save
-- vim.keymap.set("n", ":W", ":w", { noremap = true })
-- vim.keymap.set("n", "<leader>a", "<Nop>", { noremap = true })

-- Easy & quick word yank to clipboard (lazyvim uses clipboard always, kept for reference in case I disable it)
-- nnoremap <leader>yw "*yiw

-- Move windows with arrow keys
vim.keymap.set("n", "<C-S-Up>", "<C-w>k")
vim.keymap.set("n", "<C-S-Down>", "<C-w>j")
vim.keymap.set("n", "<C-S-Left>", "<C-w>h")
vim.keymap.set("n", "<C-S-Right>", "<C-w>l")

-- Create new windows
vim.keymap.set("n", "<leader>hb", "<cmd>new<cr>", { noremap = true, silent = true })
vim.keymap.set("n", "<leader>vb", "<cmd>vnew<cr>", { noremap = true, silent = true })

-- Create new tab shortcut
vim.keymap.set("n", "<leader>te", "<cmd>tabnew<cr>", { noremap = true, silent = true })
vim.keymap.set("n", "<leader>tt", function()
  vim.cmd("tabnew")
  -- Disable gutter columns BEFORE :terminal so the PTY is allocated at the
  -- same width as the visible window. The TermOpen autocmd would clear
  -- these too, but it fires after the PTY size is already fixed.
  vim.wo.number = false
  vim.wo.relativenumber = false
  vim.wo.signcolumn = "no"
  vim.wo.foldcolumn = "0"
  vim.cmd("terminal")
end, { noremap = true, silent = true })
vim.keymap.set("n", "<leader>tr", function()
  local current = ""
  local tab = vim.api.nvim_get_current_tabpage()
  local ok, name = pcall(vim.api.nvim_tabpage_get_var, tab, "name")
  if ok and type(name) == "string" then
    current = name
  end

  local new_name = vim.trim(vim.fn.input("Tab name: ", current))
  if new_name == "" then
    pcall(vim.api.nvim_tabpage_del_var, tab, "name")
  else
    vim.api.nvim_tabpage_set_var(tab, "name", new_name)
  end

  local ok_refresh, ui = pcall(require, "bufferline.ui")
  if ok_refresh then
    ui.refresh()
  end
  vim.cmd.redrawtabline()
end, { noremap = true, silent = true, desc = "Rename Tab" })
vim.keymap.set("n", "<leader>tR", function()
  local tab = vim.api.nvim_get_current_tabpage()
  pcall(vim.api.nvim_tabpage_del_var, tab, "name")

  local ok_refresh, ui = pcall(require, "bufferline.ui")
  if ok_refresh then
    ui.refresh()
  end
  vim.cmd.redrawtabline()
end, { noremap = true, silent = true, desc = "Reset Tab Name" })

-- Move tabs with arrow keys
-- noremap <M-S-Left> gT
vim.keymap.set("n", "<M-S-Left>", "<cmd>tabprevious<cr>")
-- noremap <M-S-Right> gt
vim.keymap.set("n", "<M-S-Right>", "<cmd>tabnext<cr>")
-- nnoremap <silent> <M-h> :tabprevious<CR>
-- vim.keymap.set("n", "<M-h>", ":tabprevious<CR>", { noremap = true, silent = true })
-- nnoremap <silent> <M-l> :tabnext<CR>
-- vim.keymap.set("n", "<M-l>", "<cmd>tabnext<cr>", { noremap = true, silent = true })

-- Reorganize tabs
-- noremap <silent> <C-M-Left> :tabm -1<CR>
vim.keymap.set("n", "<C-M-Left>", "<cmd>tabmove -1<CR>", { noremap = true, silent = true })
-- noremap <silent> <C-M-Right> :tabm +1<CR>
vim.keymap.set("n", "<C-M-Right>", "<cmd>tabmove +1<CR>", { noremap = true, silent = true })


-- LSP
-- see diagnostics
vim.keymap.set("n", "<C-s>", "<cmd>lua vim.diagnostic.open_float()<CR>")
-- format shortcut
vim.keymap.set("n", "F", "<cmd>lua vim.lsp.buf.format()<CR>")
-- go to definition in split window
vim.keymap.set("n", "gv", function()
  vim.cmd("vsplit")
  vim.lsp.buf.definition()
end, { desc = "Go to definition in vertical split" })

-- Word replace
vim.keymap.set("n", "<leader>rr", ":%s/\\<<C-r><C-w>\\>/<C-r><C-w>/gc<Left><Left><Left>")

-- create new lines without entering in insert mode
vim.keymap.set("n", "o", "o<esc>")
vim.keymap.set("n", "O", "O<esc>")

-- special characters mapping
vim.keymap.set("i", "<M-n>", "ñ", { noremap = true, silent = true })
vim.keymap.set("i", "<M-N>", "Ñ", { noremap = true, silent = true })
vim.keymap.set("i", "<M-c>", "ç", { noremap = true, silent = true })
vim.keymap.set("i", "<M-C>", "Ç", { noremap = true, silent = true })
vim.keymap.set("i", "<M-l>", "ł", { noremap = true, silent = true })
vim.keymap.set("i", "<M-L>", "Ł", { noremap = true, silent = true })
vim.keymap.set("i", "<M-a>", "á", { noremap = true, silent = true })
vim.keymap.set("i", "<M-A>", "Á", { noremap = true, silent = true })
vim.keymap.set("i", "<M-e>", "é", { noremap = true, silent = true })
vim.keymap.set("i", "<M-E>", "É", { noremap = true, silent = true })
vim.keymap.set("i", "<M-i>", "í", { noremap = true, silent = true })
vim.keymap.set("i", "<M-I>", "Í", { noremap = true, silent = true })
vim.keymap.set("i", "<M-o>", "ó", { noremap = true, silent = true })
vim.keymap.set("i", "<M-O>", "Ó", { noremap = true, silent = true })
vim.keymap.set("i", "<M-u>", "ú", { noremap = true, silent = true })
vim.keymap.set("i", "<M-U>", "Ú", { noremap = true, silent = true })
vim.keymap.set("i", "<M-w>", "ü", { noremap = true, silent = true })
vim.keymap.set("i", "<M-W>", "Ü", { noremap = true, silent = true })
vim.keymap.set("i", "<S-M-/>", "¿", { noremap = true, silent = true })
vim.keymap.set("i", "<S-M-1>", "¡", { noremap = true, silent = true })

-- Duplicate a line and comment out the first line
vim.keymap.set("n", "<C-c>", "ciw")

-- Move selected lines with shift+j or shift+k
-- vim.keymap.set("v", "J", ":m '>+1<CR>gv=gv")
-- vim.keymap.set("v", "K", ":m '<-2<CR>gv=gv")
