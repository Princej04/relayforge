const http = require('node:http');

const responses = { '/ok': 200, '/fail500': 500, '/fail400': 400, '/slow': 200 };

http
  .createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      console.log(req.method, req.url, req.headers['x-event-id'], body);
      const status = responses[req.url] || 404;
      // /slow answers after the worker's 10 second timeout
      setTimeout(
        () => {
          res.writeHead(status);
          res.end(`mock ${status}`);
        },
        req.url === '/slow' ? 15000 : 0
      );
    });
  })
  .listen(4000, () => console.log('Mock receiver on http://localhost:4000'));