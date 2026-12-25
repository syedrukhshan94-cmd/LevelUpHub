const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const { WebSocketServer } = require('ws');

const PORT = 8080;

const server = http.createServer((req, res) => {
  const filePath = path.join(__dirname, 'level_up_gaming_cafe_dashboard.html');
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      res.end('Level Up Hub is running! Add level_up_gaming_cafe_dashboard.html to rebuild.');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(content);
  });
});

const wss = new WebSocketServer({ server });

const stations = new Map();
const dashboards = new Set();

function broadcastToDashboards(payload) {
  const msg = JSON.stringify(payload);
  for (const client of dashboards) {
    if (client.readyState === 1) client.send(msg);
  }
}

wss.on('connection', (ws) => {
  let registeredId = null;
  let isDashboard = false;

  ws.on('message', (raw) => {
    let data;
    try {
      data = JSON.parse(raw.toString());
    } catch {
      return;
    }

    const type = (data.type || '').toLowerCase();

    if (type === 'register_dashboard') {
      isDashboard = true;
      dashboards.add(ws);
      ws.send(JSON.stringify({
        type: 'status_snapshot',
        online: Array.from(stations.keys())
      }));
      return;
    }

    if (type === 'register' && data.pcId) {
      registeredId = data.pcId.toUpperCase();
      stations.set(registeredId, ws);
      console.log(`[ONLINE] ${registeredId}`);
      broadcastToDashboards({ type: 'station_online', pcId: registeredId });
      return;
    }

    if (data.target && data.command) {
      const targetId = data.target.toUpperCase();
      const targetWs = stations.get(targetId);

      if (targetWs && targetWs.readyState === 1) {
        targetWs.send(JSON.stringify({
          type: data.command.toUpperCase(),
          message: data.message || '5 minutes remaining!'
        }));
        console.log(`[CMD] -> ${targetId}: ${data.command}`);
      } else {
        ws.send(JSON.stringify({
          type: 'error',
          message: `${targetId} is offline`
        }));
      }
    }
  });

  ws.on('close', () => {
    if (isDashboard) dashboards.delete(ws);
    if (registeredId && stations.get(registeredId) === ws) {
      stations.delete(registeredId);
      console.log(`[OFFLINE] ${registeredId}`);
      broadcastToDashboards({ type: 'station_offline', pcId: registeredId });
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const url = `http://localhost:${PORT}`;
  console.log(`Level Up Hub running at ${url}`);
  console.log('Keep this window open while the cafe is operating.');
  // Auto-open the Counter PC's default browser
  exec(`start "" "${url}"`);
});
