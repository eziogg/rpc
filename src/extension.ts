import * as vscode from 'vscode';
import RPC from 'discord-rpc';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

const LOGO_IMAGE = 'https://media4.giphy.com/media/v1.Y2lkPTc5MGI3NjExazl4bWt6NGF4NXg5cDA1cTU1amdkMnJldGFvODVqaHhnczhvdWZtNSZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9cw/rJNaB0B4hndVsF2MGJ/giphy.gif';
const SMALL_IMAGE = 'https://media1.giphy.com/media/v1.Y2lkPTc5MGI3NjExcWlwOHZha3o2dmVicGFmcDhnNHR6NHVmcWo1ZzNyaTZkZm9taXIwdSZlcD12MV9pbnRlcm5hbF9naWZfYnlfaWQmY3Q9Zw/RNYgRZ23UQPZHt0PoH/giphy.gif';
function getRepoLabel(): string {
	return 'RPC Extension gh repo: @eziogg/rpc';
}

const RPC_DIR = path.join(os.tmpdir(), 'antigravity-discord-rpc');
const STATE_FILE = path.join(RPC_DIR, 'rpc-state.json');
const LOCK_FILE = path.join(RPC_DIR, 'rpc-extension.lock');

function ensureRpcDir(): void {
	try {
		fs.mkdirSync(RPC_DIR, { recursive: true });
	} catch {
		// ignore
	}
}

let rpc: RPC.Client | undefined;
let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
let refreshTimer: ReturnType<typeof setInterval> | undefined;
let startTimestamp = getStartTimestamp();
let outputChannel: vscode.OutputChannel | undefined;

function log(message: string): void {
	if (outputChannel) {
		outputChannel.appendLine(message);
	} else {
		console.log(message);
	}
}

interface RpcState {
	file: string | null;
	line: number | null;
	editedFile: string | null;
	editedLine: number | null;
	language: string;
	antigravity: boolean;
	startTimestamp: number;
	enabled: boolean;
}

function readStateFile(): RpcState | undefined {
	try {
		return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')) as RpcState;
	} catch {
		return undefined;
	}
}

function getStartTimestamp(): number {
	const state = readStateFile();
	if (state?.startTimestamp) {
		return state.startTimestamp;
	}
	return Math.floor(Date.now() / 1000);
}

function writeState(): void {
	const file = currentFile() ?? lastActiveFile ?? null;
	const line = currentLine() ?? lastActiveLine ?? null;
	const language = getRepoLabel();
	const state: RpcState = {
		file,
		line,
		editedFile: lastEditedFile ?? null,
		editedLine: lastEditedLine ?? null,
		language,
		antigravity: isAntigravityRelated(),
		startTimestamp,
		enabled: getConfig().get<boolean>('enabled') ?? true,
	};
	try {
		ensureRpcDir();
		fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
	} catch (err) {
		console.error('Failed to write state file:', err);
	}
}

let lastActiveFile: string | undefined;
let lastActiveWorkspace: string | undefined;
let lastActiveLine: number | undefined;
let lastActiveLanguage: string = 'No file open';

let lastEditedFile: string | undefined;
let lastEditedLine: number | undefined;
let lastEditTimestamp = 0;

let lastMcpFile: string | undefined;
let lastMcpLine: number | undefined;
let lastMcpTimestamp = 0;
let lastMcpSwitchedFile = false;

let lastWriteFile: string | undefined;
let lastWriteLine: number | undefined;
let lastWriteTimestamp = 0;
let lastUserSelectionTimestamp = Date.now();
const MCP_WROTE_DURATION_MS = 30000;

const WRITING_TIMEOUT_MS = 3000;

const NON_FILE_SCHEMES = new Set([
	'vscode-settings', 'vscode-welcome', 'vscode-output',
	'vscode-tasks', 'vscode-debug', 'output',
	'vscode-webview', 'vscode-terminal',
]);

function isFileEditor(editor: vscode.TextEditor | undefined): boolean {
	if (!editor) {
		return false;
	}
	return !NON_FILE_SCHEMES.has(editor.document.uri.scheme);
}

function findVisibleFileEditor(): vscode.TextEditor | undefined {
	return vscode.window.visibleTextEditors.find(e => isFileEditor(e));
}

function getConfig() {
	return vscode.workspace.getConfiguration('google-antigravity-discord-rpc');
}

function isAntigravityRelated(): boolean {
	const folders = vscode.workspace.workspaceFolders ?? [];
	const names = folders.map(f => f.name.toLowerCase());
	return names.some(n => n.includes('antigravity') || n.includes('gemini') || n.includes('google'));
}

function updateCache(): void {
	const editor = vscode.window.activeTextEditor;
	if (isFileEditor(editor)) {
		lastActiveFile = vscode.workspace.asRelativePath(editor!.document.fileName, false);
		const lang = editor!.document.languageId;
		lastActiveLanguage = lang.charAt(0).toUpperCase() + lang.slice(1);
		lastActiveLine = editor!.selection.active.line + 1;
		lastActiveWorkspace = vscode.workspace.workspaceFolders?.[0]?.name;
		return;
	}
	const fallback = findVisibleFileEditor();
	if (fallback) {
		lastActiveFile = vscode.workspace.asRelativePath(fallback.document.fileName, false);
		const lang = fallback.document.languageId;
		lastActiveLanguage = lang.charAt(0).toUpperCase() + lang.slice(1);
		lastActiveLine = fallback.selection.active.line + 1;
		lastActiveWorkspace = vscode.workspace.workspaceFolders?.[0]?.name;
	}
}

function recordDocumentEdit(e: vscode.TextDocumentChangeEvent): void {
	if (NON_FILE_SCHEMES.has(e.document.uri.scheme)) {
		return;
	}
	const editedFile = vscode.workspace.asRelativePath(e.document.fileName, false);
	const activeEditor = vscode.window.activeTextEditor;
	const activeFile = activeEditor ? vscode.workspace.asRelativePath(activeEditor.document.fileName, false) : null;

	let maxLine = 0;
	for (const change of e.contentChanges) {
		const line = change.range.start.line + 1;
		if (line > maxLine) {
			maxLine = line;
		}
	}
	const editLine = maxLine > 0 ? maxLine : 1;

	const isUserEdit = editedFile === activeFile && (Date.now() - lastUserSelectionTimestamp) < 5000;

	if (isUserEdit) {
		lastEditedFile = editedFile;
		lastEditTimestamp = Date.now();
		lastEditedLine = editLine;
		log(`[Orchestrated 6xAgent Swarm RPC] user edit recorded: ${lastEditedFile}:${lastEditedLine}`);
	} else {
		lastMcpFile = editedFile;
		lastMcpLine = editLine;
		lastMcpTimestamp = Date.now();
		lastMcpSwitchedFile = false;
		log(`[Orchestrated 6xAgent Swarm RPC] MCP edit recorded: ${lastMcpFile}:${lastMcpLine}`);
	}

	lastWriteFile = editedFile;
	lastWriteLine = editLine;
	lastWriteTimestamp = Date.now();
}

function isWritingNow(): boolean {
	return lastWriteFile !== undefined && (Date.now() - lastWriteTimestamp) < WRITING_TIMEOUT_MS;
}

function isMcpWroteNow(): boolean {
	if (lastWriteFile === undefined) {
		return false;
	}
	if ((Date.now() - lastWriteTimestamp) >= MCP_WROTE_DURATION_MS) {
		return false;
	}
	return true;
}

function currentFile(): string | undefined {
	const now = Date.now();
	const writing = lastWriteFile !== undefined && (now - lastWriteTimestamp) < WRITING_TIMEOUT_MS;

	if (writing) {
		return lastWriteFile;
	}

	if (isMcpWroteNow() && lastWriteFile) {
		return lastWriteFile;
	}
	const editor = vscode.window.activeTextEditor;
	if (editor && isFileEditor(editor)) {
		return vscode.workspace.asRelativePath(editor.document.fileName, false);
	}
	const fallback = findVisibleFileEditor();
	if (fallback) {
		return vscode.workspace.asRelativePath(fallback.document.fileName, false);
	}
	return lastActiveFile;
}

function currentLine(): number | undefined {
	const now = Date.now();
	const writing = lastWriteLine !== undefined && (now - lastWriteTimestamp) < WRITING_TIMEOUT_MS;

	if (writing) {
		return lastWriteLine;
	}

	if (isMcpWroteNow() && lastWriteLine) {
		return lastWriteLine;
	}
	const editor = vscode.window.activeTextEditor;
	if (editor && isFileEditor(editor)) {
		return editor.selection.active.line + 1;
	}
	const fallback = findVisibleFileEditor();
	if (fallback) {
		return fallback.selection.active.line + 1;
	}
	return lastActiveLine;
}

function buildLabel(file: string, line: number | undefined, showLine: boolean, isWriting: boolean, isMcpWrote: boolean): string {
	let verb: string;
	if (isWriting) {
		verb = 'Writing';
	} else if (isMcpWrote) {
		verb = 'MCP Wrote in';
	} else {
		verb = 'Viewing';
	}
	let label = `${verb} ${file}`;
	if (showLine && line) {
		label += `:${line}`;
	}
	return label;
}

function buildActivity(): RPC.Presence {
	const file = currentFile();
	const line = currentLine();
	const usingAntigravity = isAntigravityRelated();
	const config = getConfig();
	const showFile = config.get<boolean>('showFile') ?? true;
	const showLine = config.get<boolean>('showLine') ?? true;

	const isWriting = isWritingNow();
	const isMcpWrote = isMcpWroteNow() && !isWritingNow();
	const state = getRepoLabel();

	let details: string;
	const targetFile = file ?? lastActiveFile;
	const targetLine = line ?? lastActiveLine;

	if (targetFile && showFile) {
		details = buildLabel(targetFile, targetLine, showLine, isWriting, isMcpWrote);
	} else if (targetFile) {
		details = isWriting ? 'Coding with Orchestrated 6xAgent Swarm' : (isMcpWrote ? 'Coding with Orchestrated 6xAgent Swarm' : 'Browsing with Orchestrated 6xAgent Swarm');
	} else {
		details = 'Coding with Orchestrated 6xAgent Swarm';
	}

	const activity: RPC.Presence = {
		details,
		state,
		startTimestamp,
		largeImageKey: LOGO_IMAGE,
		largeImageText: 'Orchestrated 6xAgent Swarm',
		smallImageKey: SMALL_IMAGE,
		smallImageText: 'Vibe Coding',
		instance: false,
	};

	log(`Setting activity: details="${details}" state="${state}"`);

	return activity;
}

function updatePresence() {
	updateCache();
	writeState();
	if (!rpc) {
		return;
	}
	rpc.setActivity(buildActivity()).catch((err: Error) => {
		log('Failed to set Discord activity: ' + err.message);
	});
}

function connect(): void {
	const config = getConfig();
	const clientId = config.get<string>('clientId');

	if (!clientId || clientId === 'YOUR_DISCORD_CLIENT_ID') {
		vscode.window.showWarningMessage(
			'Orchestrated 6xAgent Swarm Discord RPC: set your Discord Client ID in settings.'
		);
		return;
	}

	rpc = new RPC.Client({ transport: 'ipc' });

	rpc.on('ready', () => {
		log('Discord RPC connected.');
		updatePresence();
	});

	rpc.on('disconnected', () => {
		log('Discord RPC disconnected, will retry.');
		rpc = undefined;
		scheduleReconnect();
	});

	rpc.login({ clientId }).catch((err: Error) => {
		log('Discord RPC login failed: ' + err.message);
		rpc = undefined;
		scheduleReconnect();
	});
}

function scheduleReconnect() {
	if (reconnectTimer) {
		return;
	}
	reconnectTimer = setTimeout(() => {
		reconnectTimer = undefined;
		if (getConfig().get<boolean>('enabled')) {
			connect();
		}
	}, 15000);
}

function disconnect() {
	if (reconnectTimer) {
		clearTimeout(reconnectTimer);
		reconnectTimer = undefined;
	}
	if (rpc) {
		rpc.destroy().catch(() => { });
		rpc = undefined;
	}
}

export function activate(context: vscode.ExtensionContext) {
	outputChannel = vscode.window.createOutputChannel('Orchestrated 6xAgent Swarm Discord RPC');
	outputChannel.appendLine('Orchestrated 6xAgent Swarm Discord RPC is now active!');

	try {
		ensureRpcDir();
		fs.writeFileSync(LOCK_FILE, String(process.pid), 'utf8');
	} catch {
		// ignore
	}
	context.subscriptions.push({
		dispose: () => {
			try {
				fs.unlinkSync(LOCK_FILE);
			} catch {
				// ignore
			}
		}
	});

	const enable = vscode.commands.registerCommand('google-antigravity-discord-rpc.enable', () => {
		const config = getConfig();
		config.update('enabled', true, vscode.ConfigurationTarget.Global).then(() => {
			connect();
			vscode.window.showInformationMessage('Orchestrated 6xAgent Swarm Discord RPC enabled.');
		});
	});

	const disable = vscode.commands.registerCommand('google-antigravity-discord-rpc.disable', () => {
		const config = getConfig();
		config.update('enabled', false, vscode.ConfigurationTarget.Global).then(() => {
			disconnect();
			vscode.window.showInformationMessage('Orchestrated 6xAgent Swarm Discord RPC disabled.');
		});
	});

	context.subscriptions.push(enable, disable);

	if (getConfig().get<boolean>('enabled')) {
		connect();
	}

	const onEditorChange = vscode.window.onDidChangeActiveTextEditor(() => {
		lastUserSelectionTimestamp = Date.now();
		updatePresence();
	});
	const onSelectionChange = vscode.window.onDidChangeTextEditorSelection((e) => {
		if (!isFileEditor(e.textEditor)) {
			return;
		}
		lastUserSelectionTimestamp = Date.now();
		updatePresence();
	});
	const onWindowStateChange = vscode.window.onDidChangeWindowState((e) => {
		if (e.focused) {
			if (!rpc) {
				connect();
			} else {
				updatePresence();
			}
		}
	});
	const onConfigChange = vscode.workspace.onDidChangeConfiguration(e => {
		if (e.affectsConfiguration('google-antigravity-discord-rpc')) {
			if (!getConfig().get<boolean>('enabled')) {
				disconnect();
			} else if (!rpc) {
				connect();
			} else {
				updatePresence();
			}
		}
	});

	const onDocumentChange = vscode.workspace.onDidChangeTextDocument((e) => {
		recordDocumentEdit(e);
		updatePresence();
	});

	const fileWatcher = vscode.workspace.createFileSystemWatcher('**/*', true, true, true);
	const onExternalFileChange = (uri: vscode.Uri) => {
		if (NON_FILE_SCHEMES.has(uri.scheme)) {
			return;
		}
		const file = vscode.workspace.asRelativePath(uri.fsPath, false);
		lastMcpFile = file;
		lastMcpLine = 1;
		lastMcpTimestamp = Date.now();
		lastMcpSwitchedFile = false;
		lastWriteFile = file;
		lastWriteLine = 1;
		lastWriteTimestamp = Date.now();
		log(`[Orchestrated 6xAgent Swarm RPC] external write recorded: ${file}`);
		updatePresence();
	};
	fileWatcher.onDidCreate(onExternalFileChange);
	fileWatcher.onDidChange(onExternalFileChange);
	context.subscriptions.push(fileWatcher);

	context.subscriptions.push(onEditorChange, onSelectionChange, onWindowStateChange, onConfigChange, onDocumentChange);

	refreshTimer = setInterval(() => {
		updatePresence();
	}, 3000);
	context.subscriptions.push({ dispose: () => refreshTimer && clearInterval(refreshTimer) });
}

export function deactivate() {
	disconnect();
}
