-- Maintained fork of ahmedkhalf/project.nvim (which broke on Neovim 0.12+).
-- Replaces LazyVim's `util.project` extra, which hardcodes the old plugin.
return {
  {
    "DrKJeff16/project.nvim",
    event = "VeryLazy",
    dependencies = { "folke/snacks.nvim" },
    opts = {
      manual_mode = false, -- auto-cd to the project root on BufEnter
      show_hidden = true,
      snacks = { enabled = true }, -- enables `:Project snacks`
    },
    keys = {
      {
        "<leader>fp",
        function()
          require("project.extensions.snacks").pick()
        end,
        desc = "Projects",
      },
    },
  },
}
