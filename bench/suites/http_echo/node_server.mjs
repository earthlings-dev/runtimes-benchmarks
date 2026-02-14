/**
 * HTTP echo server using Node.js built-in http module.
 * Returns JSON response with request metadata.
 *
 * Usage:
 *   NODE_ENV=production node suites/http_echo/node_server.mjs
 */

import http from "node:http";

const PORT = parseInt(process.env.PORT || "3000", 10);

const server = http.createServer((req, res) => {
  const body = JSON.stringify({
    runtime: "node",
    method: req.method,
    url: req.url,
    timestamp: Date.now(),
  });

  res.writeHead(200, {
    "Content-Type": "application/json",
    "Content-Length": Buffer.byteLength(body),
  });
  res.end(body);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Node HTTP echo server listening on http://127.0.0.1:${PORT}`);
});

process.on("SIGTERM", () => {
  server.close(() => process.exit(0));
});
process.on("SIGINT", () => {
  server.close(() => process.exit(0));
});
