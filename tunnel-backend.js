/**
 * PNP EmergencyLink — Backend Tunnel Script
 * Uses localhost.run (free SSH tunnel, no account needed).
 *
 * Usage:  node tunnel-backend.js
 * Then:   npx expo start --tunnel --clear   (in another terminal)
 */

const { spawn } = require('child_process');
const fs   = require('fs');
const path = require('path');

const ENV_FILE     = path.join(__dirname, '.env');
const BACKEND_PORT = 8000;

function updateEnv(apiUrl) {
  let content = fs.existsSync(ENV_FILE) ? fs.readFileSync(ENV_FILE, 'utf8') : '';
  if (content.includes('EXPO_PUBLIC_API_URL=')) {
    content = content.replace(/EXPO_PUBLIC_API_URL=[^\r\n]*/g, `EXPO_PUBLIC_API_URL=${apiUrl}`);
  } else {
    content += `\nEXPO_PUBLIC_API_URL=${apiUrl}\n`;
  }
  fs.writeFileSync(ENV_FILE, content, 'utf8');
  console.log(`\n📝  .env updated  →  EXPO_PUBLIC_API_URL=${apiUrl}`);
}

function extractUrl(text) {
  // localhost.run tunnel URLs look like: https://xxxxxxxx.lhr.life
  // Must be a random subdomain (8+ hex chars), NOT admin.localhost.run
  const match = text.match(/https:\/\/[a-f0-9]{8,}\.lhr\.life/i);
  return match ? match[0] : null;
}

console.log('\n🚇  Starting backend tunnel via localhost.run (port ' + BACKEND_PORT + ')...\n');
console.log('    (First run may take ~20s to get a URL)\n');

const proc = spawn('ssh', [
  '-o', 'StrictHostKeyChecking=no',
  '-o', 'ServerAliveInterval=30',
  '-R', `80:localhost:${BACKEND_PORT}`,
  'nokey@localhost.run',
], { stdio: ['ignore', 'pipe', 'pipe'] });

let urlFound = false;

function handleData(data) {
  const text = data.toString();
  // Print raw so user can see it
  process.stdout.write(text);

  if (!urlFound) {
    const url = extractUrl(text);
    if (url) {
      urlFound = true;
      const apiUrl = `${url}/api`;
      console.log(`\n✅  Backend tunnel: ${url}`);
      updateEnv(apiUrl);
      console.log('\n💡  Now open a NEW terminal and run:');
      console.log('    npx expo start --tunnel --clear\n');
      console.log('⏳  Keep this window open while testing. Ctrl+C to stop.\n');
    }
  }
}

proc.stdout.on('data', handleData);
proc.stderr.on('data', handleData);  // localhost.run sends URL to stderr too

proc.on('close', (code) => {
  console.log(`\n🛑  Tunnel closed (exit code: ${code})`);
  process.exit(code ?? 0);
});

process.on('SIGINT', () => {
  console.log('\n🛑  Stopping tunnel...');
  proc.kill('SIGTERM');
  process.exit(0);
});
