const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const logFile = path.join(__dirname, 'rpc.log');
const pidFile = path.join(__dirname, 'rpc.pid');

const child = spawn(process.execPath, [path.join(__dirname, 'dist', 'app.js')], {
	detached: true,
	stdio: ['ignore', fs.openSync(logFile, 'a'), fs.openSync(logFile, 'a')],
	windowsHide: true,
});

fs.writeFileSync(pidFile, String(child.pid));
console.log(`Google Antigravity Discord RPC started (pid ${child.pid}). Logs: ${logFile}`);

child.unref();
