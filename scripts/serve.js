// Serves dist/ on this computer. Run "npm start" to play.
const fs = require('fs');
const http = require('http');
const path = require('path');

const dist = path.join(__dirname, '..', 'dist');
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};

function serve(port) {
  const server = http.createServer((req, res) => {
    let file;
    try {
      file = path.join(dist, decodeURIComponent(req.url.split('?')[0]));
    } catch {
      return res.writeHead(400).end();
    }
    if (file !== dist && !file.startsWith(dist + path.sep)) return res.writeHead(403).end();
    if (file.endsWith(path.sep) || file === dist) file = path.join(file, 'index.html');
    fs.readFile(file, (err, data) => {
      if (err) return res.writeHead(404).end('Not found');
      res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }).end(data);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

module.exports = { serve };

if (require.main === module) {
  serve(8080).then(() => console.log('Play at http://localhost:8080 (Ctrl+C to stop)'));
}
