/**
 * HTTP echo server using Bun.serve().
 * Returns JSON response with request metadata.
 *
 * Usage:
 *   NODE_ENV=production bun run suites/http_echo/bun_server.ts
 */

const PORT = parseInt(process.env.PORT || "3000", 10);

const server = Bun.serve({
  port: PORT,
  hostname: "127.0.0.1",
  fetch(_req: Request): Response {
    const body = JSON.stringify({
      runtime: "bun",
      method: _req.method,
      url: _req.url,
      timestamp: Date.now(),
    });

    return new Response(body, {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  },
});

console.log(`Bun HTTP echo server listening on http://127.0.0.1:${server.port}`);

process.on("SIGTERM", () => {
  server.stop();
  process.exit(0);
});
process.on("SIGINT", () => {
  server.stop();
  process.exit(0);
});
