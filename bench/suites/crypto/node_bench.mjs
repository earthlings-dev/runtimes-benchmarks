/**
 * Crypto hash benchmark for Node.js.
 * Measures SHA-256 hashing throughput and zlib compression.
 *
 * Usage:
 *   NODE_ENV=production node suites/crypto/node_bench.mjs
 */

import crypto from "node:crypto";
import zlib from "node:zlib";

const HASH_ITERATIONS = 50_000;
const ZLIB_ITERATIONS = 1_000;
const DATA_SIZE = 1024 * 1024; // 1 MB

const data = crypto.randomBytes(DATA_SIZE);
const textData = Buffer.alloc(DATA_SIZE, "a");

// Warmup
for (let i = 0; i < 100; i++) {
  crypto.createHash("sha256").update(data).digest("hex");
}

// SHA-256 benchmark
const hashStart = performance.now();
for (let i = 0; i < HASH_ITERATIONS; i++) {
  crypto.createHash("sha256").update(data).digest("hex");
}
const hashMs = performance.now() - hashStart;

// SHA-512 benchmark
const hash512Start = performance.now();
for (let i = 0; i < HASH_ITERATIONS; i++) {
  crypto.createHash("sha512").update(data).digest("hex");
}
const hash512Ms = performance.now() - hash512Start;

// HMAC benchmark
const hmacKey = crypto.randomBytes(32);
const hmacStart = performance.now();
for (let i = 0; i < HASH_ITERATIONS; i++) {
  crypto.createHmac("sha256", hmacKey).update(data).digest("hex");
}
const hmacMs = performance.now() - hmacStart;

// Zlib deflate benchmark
const zlibStart = performance.now();
for (let i = 0; i < ZLIB_ITERATIONS; i++) {
  zlib.deflateSync(textData);
}
const zlibMs = performance.now() - zlibStart;

const result = {
  suite: "crypto",
  runtime: "node",
  runtime_version: process.version,
  data_size_bytes: DATA_SIZE,
  sha256: {
    iterations: HASH_ITERATIONS,
    total_ms: Math.round(hashMs * 100) / 100,
    ops_per_sec: Math.round(HASH_ITERATIONS / (hashMs / 1000)),
    throughput_mb_sec: Math.round(
      (HASH_ITERATIONS * DATA_SIZE) / (1024 ** 2) / (hashMs / 1000) * 100
    ) / 100,
  },
  sha512: {
    iterations: HASH_ITERATIONS,
    total_ms: Math.round(hash512Ms * 100) / 100,
    ops_per_sec: Math.round(HASH_ITERATIONS / (hash512Ms / 1000)),
  },
  hmac_sha256: {
    iterations: HASH_ITERATIONS,
    total_ms: Math.round(hmacMs * 100) / 100,
    ops_per_sec: Math.round(HASH_ITERATIONS / (hmacMs / 1000)),
  },
  zlib_deflate: {
    iterations: ZLIB_ITERATIONS,
    total_ms: Math.round(zlibMs * 100) / 100,
    ops_per_sec: Math.round(ZLIB_ITERATIONS / (zlibMs / 1000)),
  },
  memory: {
    rss_mb: Math.round((process.memoryUsage().rss / (1024 ** 2)) * 100) / 100,
    heap_used_mb: Math.round((process.memoryUsage().heapUsed / (1024 ** 2)) * 100) / 100,
  },
  timestamp: new Date().toISOString(),
};

console.log(JSON.stringify(result));
