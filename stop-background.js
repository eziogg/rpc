const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const pidFile = path.join(__dirname, 'rpc.pid');

if (!fs.existsSync(pidFile)) {
	console.log('Google Antigravity Discord RPC is not running (no pid file).');
	process.exit(0);
}

const pid = fs.readFileSync(pidFile, 'utf8').trim();
try {
	execSync(`taskkill /PID ${pid} /T /F`);
	console.log(`Stopped Google Antigravity Discord RPC (pid ${pid}).`);
} catch (e) {
	console.log('Process already stopped or could not be killed.');
}
fs.unlinkSync(pidFile);
