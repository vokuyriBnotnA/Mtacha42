const http = require('http');

const server = http.createServer((req, res) => {
  console.log(`Request: ${req.method} ${req.url}`);
  res.writeHead(200, {'Content-Type': 'text/plain'});
  res.end('Test OK\n');
});

server.listen(3001, () => {
  console.log('Test server running on port 3001');
});
