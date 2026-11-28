const { toQR } = require('toqr');
const fs = require('fs');

const url = 'exp://192.168.254.100:8081';
const matrix = toQR(url);
const size = Math.round(Math.sqrt(matrix.length));
console.log('Matrix size:', size);

let rects = [];
for (let y = 0; y < size; y++) {
  for (let x = 0; x < size; x++) {
    if (matrix[y * size + x] === 1) {
      rects.push(`<rect x="${x + 2}" y="${y + 2}" width="1" height="1" fill="#0f172a"/>`);
    }
  }
}

const totalSize = size + 4;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalSize} ${totalSize}" width="340" height="340" shape-rendering="crispEdges">
  <rect width="100%" height="100%" fill="#ffffff" rx="12" />
  ${rects.join('\n  ')}
</svg>`;

fs.writeFileSync('qrcode.svg', svg);

// Also generate a clean HTML page
const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>PNP EmergencyLink - Expo QR Code</title>
  <style>
    body {
      background: #0b0f19;
      color: #f1f5f9;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      padding: 20px;
      box-sizing: border-box;
    }
    .card {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 20px;
      padding: 32px;
      text-align: center;
      max-width: 420px;
      width: 100%;
      box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.5);
    }
    h1 {
      font-size: 22px;
      margin: 0 0 6px 0;
      color: #38bdf8;
    }
    p {
      color: #94a3b8;
      font-size: 14px;
      margin: 0 0 24px 0;
    }
    .qr-container {
      background: white;
      padding: 16px;
      border-radius: 16px;
      display: inline-block;
      margin-bottom: 20px;
      box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3);
    }
    .url-box {
      background: #0f172a;
      border: 1px solid #334155;
      padding: 10px 14px;
      border-radius: 10px;
      font-family: monospace;
      font-size: 13px;
      color: #38bdf8;
      word-break: break-all;
      margin-bottom: 18px;
    }
    .instructions {
      text-align: left;
      font-size: 13px;
      color: #cbd5e1;
      line-height: 1.6;
    }
    .instructions ol {
      margin: 0;
      padding-left: 20px;
    }
    .instructions li {
      margin-bottom: 6px;
    }
    .badge {
      display: inline-block;
      background: #0369a1;
      color: #e0f2fe;
      font-size: 11px;
      font-weight: bold;
      padding: 3px 8px;
      border-radius: 6px;
      margin-bottom: 12px;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">PNP EmergencyLink Mobile</div>
    <h1>Scan to Open Mobile App</h1>
    <p>Use your phone's camera or Expo Go</p>
    
    <div class="qr-container">
      ${svg}
    </div>

    <div class="url-box">${url}</div>

    <div class="instructions">
      <ol>
        <li>Make sure your phone is connected to the <b>same Wi-Fi</b> network.</li>
        <li>Open <b>Expo Go</b> on Android / iOS.</li>
        <li>Tap <b>"Scan QR Code"</b> or enter the URL above directly.</li>
      </ol>
    </div>
  </div>
</body>
</html>`;

fs.writeFileSync('qrcode.html', html);
console.log('Generated qrcode.svg and qrcode.html successfully');
