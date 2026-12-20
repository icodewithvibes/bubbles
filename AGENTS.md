# Notes for AI agents

- **Driving the app in a browser:** read [docs/agent-navigation.md](docs/agent-navigation.md). Open `http://localhost:5173/bubbles/?agent` (safe mode: nothing reaches real people), then use `__agent.help()`, the `[data-agent]` hooks, or accessible names.
- **Checks before shipping:** `npm test`, `npx tsc -p tsconfig.app.json --noEmit`, `npm run build`.
- **Never** commit `.claude/`, type passwords, or message, call or invite real people while testing.
