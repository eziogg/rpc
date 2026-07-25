# Discord RPC Extension — Summary

**Project:** Discord Rich Presence for Antigravity editor (VS Code-compatible).
**Location:** `C:\Users\Admin\google-antigravity-discord-rpc`
**Editor:** Antigravity (`Antigravity.exe`), NOT VS Code/Cursor.
**Discord App:** "Orchestrated 6xAgent Swarm", Client ID `1528793003467214868` (default in `package.json`).

## How it runs (IMPORTANT)
Antigravity loads from an INSTALLED copy, not the dev folder:
`C:\Users\Admin\.antigravity\extensions\undefined_publisher.google-antigravity-discord-rpc-0.0.1\`

Editing `src/` + rebuilding does NOTHING until you copy `dist/extension.js` (+`.map`)
into that folder and **fully restart** Antigravity (close completely — reload keeps cache).

## Build + deploy
1. `node esbuild.js --production`
2. Copy `dist/extension.js` (+`.map`) → installed extensions folder above.
3. Fully restart Antigravity.

## Paths
- State file: `C:\Users\Admin\AppData\Local\Temp\antigravity-discord-rpc\rpc-state.json`
- Installed ext: `C:\Users\Admin\.antigravity\extensions\undefined_publisher.google-antigravity-discord-rpc-0.0.1\`

## Behavior
- Records `lastEditedFile`/`lastEditedLine`/ `lastEditTimestamp` on ANY workspace
  text edit (`vscode.workspace.onDidChangeTextDocument`, incl. background/AI edits)
  AND on any file written to disk via `FileSystemWatcher` (catches AI writes that
  bypass the editor buffer — added at `src/extension.ts:404`).
- **Writing vs Viewing is RECENCY-based** (NOT a sticky flag): `isWritingNow()`
  returns true only if `(Date.now() - lastEditTimestamp) < WRITING_TIMEOUT_MS`
  (5s, defined in `src/extension.ts`). Keystrokes / AI writes keep refreshing
  `lastEditTimestamp`, so `details` shows `Writing <file>:<line>` only while
  actively writing; after ~5s of no edit it reverts to `Viewing <file>:<line>`
  using the active editor. `currentFile()`/`currentLine()` use `isWritingNow()`
  to decide whether to surface the edited file or the active editor.
- Presence `details` = `Writing <file>:<line>` (when `showFile`/`showLine` on, and
  writing); otherwise `Viewing <file>:<line>`.
- App title & assets come from Discord Developer Portal (Client ID) — not settable in code.
- `largeImageText: 'Orchestrated 6xAgent Swarm'`, `smallImageText: 'Vibe Coding'`.

## Debug
OutputChannel "Orchestrated 6xAgent Swarm Discord RPC" logs:
- `edit recorded: <file>:<line>` (manual/edited docs)
- `external write recorded: <file>` (AI/disk writes)
- `Setting activity: details="..."` on every update.

## Key files
- `src/extension.ts` — all logic (`recordDocumentEdit`, `currentFile`, `buildActivity`, `connect`, FS watcher).
- `package.json` — `main: ./dist/extension.js`, clientId default `1528793003467214868`, `enable`/`disable` commands.
