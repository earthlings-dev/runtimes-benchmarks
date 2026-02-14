/**
 * JSON encode/decode benchmark for Bun.
 * Measures throughput of JSON.stringify and JSON.parse on complex objects.
 *
 * Usage:
 *   NODE_ENV=production bun run suites/json/bun_bench.ts
 */

const ITERATIONS = 100_000;

function createPayload() {
  return {
    users: Array.from({ length: 50 }, (_, i) => ({
      id: i,
      name: `User ${i}`,
      email: `user${i}@example.com`,
      active: i % 3 !== 0,
      tags: ["alpha", "beta", "gamma"],
      metadata: {
        created: "2024-01-01T00:00:00Z",
        score: Math.random() * 100,
        nested: { a: 1, b: [2, 3, 4], c: { d: true } },
      },
    })),
    meta: { page: 1, total: 500, timestamp: Date.now() },
  };
}

const payload = createPayload();
const payloadStr = JSON.stringify(payload);
const payloadBytes = new TextEncoder().encode(payloadStr).byteLength;

// Warmup
for (let i = 0; i < 1000; i++) {
  JSON.parse(JSON.stringify(payload));
}

// Encode benchmark
const encodeStart = performance.now();
for (let i = 0; i < ITERATIONS; i++) {
  JSON.stringify(payload);
}
const encodeMs = performance.now() - encodeStart;

// Decode benchmark
const decodeStart = performance.now();
for (let i = 0; i < ITERATIONS; i++) {
  JSON.parse(payloadStr);
}
const decodeMs = performance.now() - decodeStart;

// Roundtrip benchmark
const rtStart = performance.now();
for (let i = 0; i < ITERATIONS; i++) {
  JSON.parse(JSON.stringify(payload));
}
const rtMs = performance.now() - rtStart;

const result = {
  suite: "json",
  runtime: "bun",
  runtime_version: Bun.version,
  iterations: ITERATIONS,
  payload_bytes: payloadBytes,
  encode: {
    total_ms: Math.round(encodeMs * 100) / 100,
    ops_per_sec: Math.round(ITERATIONS / (encodeMs / 1000)),
  },
  decode: {
    total_ms: Math.round(decodeMs * 100) / 100,
    ops_per_sec: Math.round(ITERATIONS / (decodeMs / 1000)),
  },
  roundtrip: {
    total_ms: Math.round(rtMs * 100) / 100,
    ops_per_sec: Math.round(ITERATIONS / (rtMs / 1000)),
  },
  memory: {
    rss_mb: Math.round((process.memoryUsage().rss / (1024 ** 2)) * 100) / 100,
    heap_used_mb: Math.round((process.memoryUsage().heapUsed / (1024 ** 2)) * 100) / 100,
  },
  timestamp: new Date().toISOString(),
};

console.log(JSON.stringify(result));
