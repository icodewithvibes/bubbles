# Driving Bubbles with an AI agent

How a browser agent (Claude's browser, Playwright, a test script) can find and use every screen in Bubbles by name, with no coordinate guessing, and without anything reaching real people.

## 1. Start in safe mode (always)

Open the dev server with `?agent`:

```
npm run dev
http://localhost:5173/bubbles/?agent
```

A small "Agent safe mode · nothing is sent" pill appears at the top. In safe mode:

- **No writes leave the browser.** Every Firestore write (`setDoc`, `updateDoc`, `addDoc`, `deleteDoc`, `writeBatch`, `runTransaction`) and every Storage upload or delete becomes a no-op. That covers messages, the "typing…" signal, read receipts, presence, heartbeats, reactions, game moves, call signaling and photos.
- Reads still work, so the app shows the real chats.
- **No sound reaches the speakers.** Media elements are muted, and Web Audio can't connect to the output.
- `__agent.blocked()` lists every write it stopped.

Safe mode also turns on automatically for `navigator.webdriver` browsers. Once on, it stays on for the tab (sessionStorage). Turn it off with `__agent.safe(false)`.

It only exists on the dev server. `vite.config.ts` swaps `firebase/firestore` and `firebase/storage` for `src/dev/safe-*.ts` with `apply: 'serve'`, so production builds are untouched. Things you "send" in safe mode stay on screen as pending until you reload. Uploads fail with "Agent safe mode: uploads are off".

## 2. The helper: `__agent` (dev only)

| Call | What it does |
|---|---|
| `__agent.help()` | Lists the commands |
| `__agent.screen()` | `{ view, chat, popover, modal, details, search, call, replying, editing, safe, viewport }` |
| `__agent.actions()` | Every visible control: `{ name, role, selector, agent, box, center, hover? }` (see §4) |
| `__agent.chats()` | `{ id, title, type }` for each conversation |
| `await __agent.open('Gabby')` | Opens a chat by name or id. Also takes `'friends'`, `'settings'` or `'whats-new'` |
| `__agent.click('emoji')` | Clicks a `[data-agent]` hook (`click('msg-reply', -1)` = the newest message) |
| `await __agent.type('hi ')` | Types key by key into the message box, so autocorrect runs |
| `__agent.messageMenu(-1)` | Opens the right-click menu for a message and returns its items |
| `__agent.closePopups()` | Closes popovers, dialogs, the details drawer, search, reply and edit |
| `__agent.map()` / `await __agent.save('name')` | Snapshot of the screen. `save` writes it to `<temp>/bubbles-agent/name.json` |
| `__agent.slowStorage(3000, n)` | For the next `n` loads, the saved sign-in opens 3 s late, like a slow Chromebook disk. `slowStorage(0)` turns it off |
| `__agent.offlineLookup(true)` | On the next loads, your profile lookup at startup fails the way it does offline |
| `__agent.screens()` | The screens each recent load showed, with times (`boot`, `sign-in`, `finish-setup`, `app`). `screens(true)` clears it |

Use `slowStorage`, `offlineLookup` and `screens` to test that slow or offline startups never land on the sign-in or Finish setting up screen (see `src/lib/authRestore.ts`).

It's loaded from `src/main.tsx` only when `import.meta.env.DEV`, like `self.__callTest` in `src/kit/call.js`.

## 3. Finding things by name

Every control has an accessible name that matches what's on screen. Prefer `[data-agent="…"]` selectors; they don't change when the wording does.

| Area | Hooks |
|---|---|
| Layout | `main`, `sidebar` ("Conversations"), `rail`, `chat-list`, `chat-view` ("Conversation"), `chat-header`, `messages` (role `log`), `composer` |
| Sidebar | `rail-home` ("Direct Messages"), `rail-chat`, `new-group` ("Create a Group"), `new-message`, `chat-search` ("Search conversations"), `nav-friends`, `chat-row` (+ `data-chat-name`), `status`, `dnd`, `settings` |
| Chat header | `back`, `chat-title` (toggles details), `heartbeat`, `video-call`, `time-travel`, `search-messages`, `details` |
| Messages | `message` (`data-mine` on yours), and its hover tools `msg-react`, `msg-reply`, `msg-edit`, `msg-more` |
| Composer | `attach`, `camera`, `emoji`, `stickers`, `gifs`, `games`, `composer-input` (textbox "Message"), `send`, `voice-message`, `autocorrect-undo` |
| Bars | `reply-bar` + `cancel-reply`, `edit-bar` + `cancel-edit` |
| Drawer | `details-panel`, `details-close` |
| Overlays | `popover` (+ `data-agent-kind`: `emoji-pop`, `gif-pop`, `sticker-pop`, `tapback-picker`, `status-menu`, `dnd-menu`, `hb-pop`, `profile-card`, `menu`), `menu-item:<id>`, `modal` (+ `data-agent-kind`, e.g. `settings-modal`, `compose`, `game-picker`, `whats-new`), `modal-close`, `modal-backdrop`, `whats-new-done`, `game-tile` |
| Calls | `call` (dialog "Video call"), `incoming-call`. Buttons inside use `[data-call="mic|cam|share|fps|pop|type|cc|end|fs|fit"]` |

Popovers have role `menu` or `dialog` and a name ("Emoji picker", "GIF picker", "Sticker picker", "React", "Status", …). Dialogs have role `dialog` and a name ("Settings", "Games", "What's new in Bubbles", …). Menu items have role `menuitem`. Escape closes any popover, then any dialog.

With accessibility-tree tools (`find`, `read_page`), search for the name, or the role and the name: `find("Message")` → `textbox "Message"`, `find("Emoji picker")`, `find("Create a Group")`. A phrase like "Message textbox" won't match, because the tree prints the role first: `textbox "Message"`.

## 4. Coordinates (only if you must click by position)

`__agent.actions()` gives every box in **0–1000 viewport units**: `x = px / innerWidth × 1000`, `y = px / innerHeight × 1000`. `box = [x1, y1, x2, y2]` and `center = [cx, cy]`. Repeated things (chat rows, messages, emoji, tiles) appear once with `count` and `step`. Coordinates change with the state: opening the details drawer moves the header buttons. So take a fresh `actions()` after anything opens.

## 5. Rules for testing with real accounts

- Always use safe mode (`?agent`). Check `__agent.screen().safe === true` before typing or clicking Send.
- Never type passwords. Never create groups, add friends or start calls with real people.
- Keep it silent. Safe mode mutes audio, but don't add test tones anyway.
- Clean up afterwards with `__agent.closePopups()`.
