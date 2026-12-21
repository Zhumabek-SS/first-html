// Локальный запуск без Vercel: node dev-server.js  →  http://localhost:3000
const http = require('http');
const fs = require('fs');
const path = require('path');
const handler = require('./api/room');

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.mp3': 'audio/mpeg' };
const PORT = process.env.PORT || 3000;

http
  .createServer((req, res) => {
    if (req.url.startsWith('/api/room')) return handler(req, res);
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    const file = path.join(__dirname, path.normalize(p));
    if (!file.startsWith(__dirname) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.statusCode = 404;
      return res.end('Not found');
    }
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).pipe(res);
  })
  .listen(PORT, () => console.log(`Тайный Санта: http://localhost:${PORT}`));
