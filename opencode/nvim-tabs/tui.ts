import { mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import { Plugin } from "@opencode/plugin/tui"

export default Plugin.define({
  id: "nvim-tabs",
  setup(context) {
    // An exact /re match takes precedence over /restart in slash completion.
    context.keymap.layer(() => ({
      mode: "global",
      commands: [{
        id: "nvim-tabs.session.resume",
        title: "Switch session",
        slash: { name: "re" },
        run: () => { context.keymap.dispatch("session.list") },
      }],
    }))

    if (!process.env.NVIM) return

    const directory = join(homedir(), ".cache", "opencode-nvim-tabs")
    const file = join(directory, `${process.pid}.json`)
    const temporary = `${file}.tmp`
    mkdirSync(directory, { recursive: true, mode: 0o700 })
    let activeSession: string | undefined
    const failed = new Set<string>()
    const attention = new Map<string, { pending: boolean; next: number }>()

    function invalidateAttention(id: string) {
      const state = attention.get(id)
      if (state) state.next = 0
    }

    function syncAttention(id: string) {
      const state = attention.get(id) ?? { pending: false, next: 0 }
      if (state.pending || state.next > Date.now()) return
      attention.set(id, state)
      state.pending = true
      state.next = Infinity
      const sessions = context.data.session
      const location = sessions.get(id)?.location
      void Promise.allSettled([
        sessions.permission.sync(id),
        sessions.form.sync(id, location),
      ]).then((results) => {
        state.pending = false
        if (state.next !== 0 && results.some((result) => result.status === "rejected")) {
          state.next = Date.now() + 5000
        }
      })
    }

    function currentSession() {
      const route = context.ui.router.current()
      return route.type === "session" ? route.sessionID : undefined
    }

    function publish() {
      const id = currentSession()
      const session = id ? context.data.session.get(id) : undefined
      if (!id || !session) {
        activeSession = undefined
        attention.clear()
        rmSync(file, { force: true })
        return
      }

      if (id !== activeSession) {
        activeSession = id
        attention.clear()
      }

      const sessions = context.data.session
      const children = new Map<string, string[]>()
      for (const member of sessions.family(id)) {
        const parent = sessions.get(member)?.parentID
        if (!parent) continue
        const siblings = children.get(parent) ?? []
        siblings.push(member)
        children.set(parent, siblings)
      }

      const descendants = new Set([id])
      for (const member of descendants) {
        for (const child of children.get(member) ?? []) descendants.add(child)
      }
      let needsInput = false
      let childRunning = false
      for (const member of descendants) {
        const location = sessions.get(member)?.location
        syncAttention(member)
        if (sessions.permission.list(member)?.length || sessions.form.list(member, location)?.length) {
          needsInput = true
        }
        if (member !== id && sessions.status(member) === "running") childRunning = true
      }

      const status = context.data.session.status(id)
      const badge = needsInput ? "needs_input"
        : status === "running" ? "working"
        : failed.has(id) ? "error"
        : childRunning || context.data.job.list(id).length > 0 ? "background" : "idle"
      writeFileSync(temporary, JSON.stringify({ title: session.title, badge }), { mode: 0o600 })
      renameSync(temporary, file)
    }

    function tick() {
      try {
        publish()
      } catch {
        // A missing snapshot expires on the Neovim side.
      }
    }

    const stop = [
      context.data.on("session.execution.failed", ({ data }) => {
        if (data.sessionID === currentSession()) failed.add(data.sessionID)
      }),
      context.data.on("session.execution.started", ({ data }) => {
        failed.delete(data.sessionID)
      }),
      context.data.on("session.execution.interrupted", ({ data }) => {
        failed.delete(data.sessionID)
      }),
      context.data.on("session.execution.succeeded", ({ data }) => {
        failed.delete(data.sessionID)
      }),
      context.data.on("permission.asked", ({ data }) => invalidateAttention(data.sessionID)),
      context.data.on("permission.replied", ({ data }) => invalidateAttention(data.sessionID)),
      context.data.on("form.created", ({ data }) => invalidateAttention(data.form.sessionID)),
      context.data.on("form.replied", ({ data }) => invalidateAttention(data.sessionID)),
      context.data.on("form.cancelled", ({ data }) => invalidateAttention(data.sessionID)),
    ]
    const timer = setInterval(tick, 1000)
    tick()
    return () => {
      clearInterval(timer)
      for (const unsubscribe of stop) unsubscribe()
      rmSync(file, { force: true })
      rmSync(temporary, { force: true })
    }
  },
})
