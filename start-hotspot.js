/**
 * PNP EmergencyLink — Mobile Hotspot Expo Runner
 *
 * Forces Expo to broadcast on 192.168.137.1 (PC Hotspot IP)
 * so that phones connected to the PC hotspot can load the app
 * and communicate directly with Laravel without AP isolation.
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const HOTSPOT_IP = '192.168.137.1';
const API_URL = `http://${HOTSPOT_IP}:8000/api`;

// 1. Set environment variables for the child process
process.env.REACT_NATIVE_PACKAGER_HOSTNAME = HOTSPOT_IP;
process.env.EXPO_PUBLIC_API_URL = API_URL;

// 2. Ensure .env is synced
const envPath = path.join(__dirname, '.env');
if (fs.existsSync(envPath)) {
  let content = fs.readFileSync(envPath, 'utf8');
  if (content.includes('EXPO_PUBLIC_API_URL=')) {
    content = content.replace(/EXPO_PUBLIC_API_URL=[^\r\n]*/g, `EXPO_PUBLIC_API_URL=${API_URL}`);
  } else {
    content += `\nEXPO_PUBLIC_API_URL=${API_URL}\n`;
  }
  fs.writeFileSync(envPath, content, 'utf8');
}

console.log('========================================================');
console.log(' 🚀 Starting Expo for Mobile Hotspot: ' + HOTSPOT_IP);
console.log(' 📱 Ensure your phone is connected to the PC Hotspot!');
console.log(' 🌐 API Base URL: ' + API_URL);
console.log('========================================================\n');

// 3. Spawn expo start --clear
const isWindows = process.platform === 'win32';
const npxCmd = isWindows ? 'npx.cmd' : 'npx';

const child = spawn(npxCmd, ['expo', 'start', '--clear'], {
  stdio: 'inherit',
  env: process.env,
  shell: true,
});

child.on('exit', (code) => {
  process.exit(code || 0);
});

