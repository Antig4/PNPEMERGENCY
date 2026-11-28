/**
 * Generates pnp_emergency_dispatch_alert.wav
 * Three crisp police dispatch beeps — 880 Hz, 50ms silence between each,
 * written as a standard PCM WAV file directly into public/.
 *
 * Run once:  node scripts/generate_alert_wav.mjs
 */

import { writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const SAMPLE_RATE = 44100;
const NUM_CHANNELS = 1;
const BIT_DEPTH = 16;
const BYTES_PER_SAMPLE = BIT_DEPTH / 8;

// Three beeps: 880 Hz, 120ms each, 80ms silence between beeps
const BEEP_HZ = 880;
const BEEP_DURATION_S = 0.12;   // 120 ms
const SILENCE_DURATION_S = 0.08; // 80 ms gap between beeps
const NUM_BEEPS = 3;
const TAIL_SILENCE_S = 0.3;      // 300 ms silence after last beep

function sineBeep(freq, durationS, sampleRate, amp = 0.6) {
  const numSamples = Math.floor(durationS * sampleRate);
  const buf = [];
  const fadeSamples = Math.min(200, Math.floor(numSamples * 0.1));
  for (let i = 0; i < numSamples; i++) {
    let envelope = 1;
    if (i < fadeSamples) envelope = i / fadeSamples;
    else if (i > numSamples - fadeSamples) envelope = (numSamples - i) / fadeSamples;
    const sample = Math.sin(2 * Math.PI * freq * i / sampleRate) * amp * envelope;
    const intSample = Math.max(-32768, Math.min(32767, Math.round(sample * 32767)));
    buf.push(intSample & 0xff, (intSample >> 8) & 0xff);
  }
  return buf;
}

function silence(durationS, sampleRate) {
  const numSamples = Math.floor(durationS * sampleRate);
  return new Array(numSamples * 2).fill(0);
}

// Build PCM data
const pcm = [];
for (let b = 0; b < NUM_BEEPS; b++) {
  pcm.push(...sineBeep(BEEP_HZ, BEEP_DURATION_S, SAMPLE_RATE));
  if (b < NUM_BEEPS - 1) pcm.push(...silence(SILENCE_DURATION_S, SAMPLE_RATE));
}
pcm.push(...silence(TAIL_SILENCE_S, SAMPLE_RATE));

const dataSize = pcm.length;
const fileSize = 36 + dataSize;

// WAV header
function writeUint32LE(n) {
  return [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff];
}
function writeUint16LE(n) {
  return [n & 0xff, (n >> 8) & 0xff];
}
function ascii(s) {
  return [...s].map(c => c.charCodeAt(0));
}

const header = [
  ...ascii('RIFF'),
  ...writeUint32LE(fileSize),
  ...ascii('WAVE'),
  ...ascii('fmt '),
  ...writeUint32LE(16),                            // chunk size
  ...writeUint16LE(1),                             // PCM
  ...writeUint16LE(NUM_CHANNELS),
  ...writeUint32LE(SAMPLE_RATE),
  ...writeUint32LE(SAMPLE_RATE * NUM_CHANNELS * BYTES_PER_SAMPLE), // byte rate
  ...writeUint16LE(NUM_CHANNELS * BYTES_PER_SAMPLE),               // block align
  ...writeUint16LE(BIT_DEPTH),
  ...ascii('data'),
  ...writeUint32LE(dataSize),
];

const wavData = Buffer.from([...header, ...pcm]);
const outPath = join(__dirname, '..', 'public', 'pnp_emergency_dispatch_alert.wav');
writeFileSync(outPath, wavData);
console.log(`✅  Written: ${outPath}  (${wavData.length} bytes, ${(pcm.length / 2 / SAMPLE_RATE).toFixed(2)}s)`);
