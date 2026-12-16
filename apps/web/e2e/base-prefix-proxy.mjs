import { createServer, request } from 'node:http';

const basePath = `/${(process.env.E2E_BASE_PATH ?? 'lernen').replace(/^\/+|\/+$/g, '')}`;
const port = Number(process.env.E2E_PROXY_PORT ?? 4174);
const preview = new URL(process.env.E2E_PREVIEW_TARGET ?? 'http://127.0.0.1:4175');
const api = new URL(process.env.E2E_API_TARGET ?? 'http://127.0.0.1:3460');

function forward(req, res, target, path) {
  const upstream = request(new URL(path, target), {
    method: req.method,
    headers: { ...req.headers, host: target.host },
  }, (response) => {
    res.writeHead(response.statusCode ?? 502, response.headers);
    response.pipe(res);
  });
  upstream.on('error', () => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain' });
    res.end('Local E2E proxy could not reach its target.');
  });
  req.pipe(upstream);
}

createServer((req, res) => {
  const path = req.url ?? '/';
  const upstreamPath = path === basePath ? '/' : path.startsWith(`${basePath}/`) ? path.slice(basePath.length) : path;
  if (upstreamPath.startsWith('/api/') || upstreamPath === '/api') {
    forward(req, res, api, upstreamPath);
    return;
  }
  forward(req, res, preview, upstreamPath);
}).listen(port, '127.0.0.1', () => {
  process.stdout.write(`E2E base proxy listening at http://127.0.0.1:${port}${basePath}/\n`);
});
