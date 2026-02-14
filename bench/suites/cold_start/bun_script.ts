/**
 * Cold start benchmark for Bun.
 * Simulates a short-lived CLI tool: parse env, small I/O, compute, exit.
 * Time-to-exit is measured externally by the orchestrator.
 *
 * Usage:
 *   bun run suites/cold_start/bun_script.ts
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const startMark = performance.now();

// 1. Parse environment
const env = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  HOME: process.env.HOME ?? "",
  PATH: process.env.PATH ?? "",
  USER: process.env.USER ?? "",
};

// 2. Read a small file
const selfContent = fs.readFileSync(path.join(import.meta.dir, "bun_script.ts"), "utf-8");

// 3. Small computation
const hash = crypto.createHash("sha256").update(selfContent).digest("hex");

// 4. Write output
const result = {
  suite: "cold_start",
  runtime: "bun",
  runtime_version: Bun.version,
  module_type: "ESM",
  env_keys: Object.keys(env).length,
  file_read_bytes: new TextEncoder().encode(selfContent).byteLength,
  hash: hash.slice(0, 16),
  startup_ms: Math.round((performance.now() - startMark) * 100) / 100,
  memory: {
    rss_mb: Math.round((process.memoryUsage().rss / (1024 ** 2)) * 100) / 100,
    heap_used_mb: Math.round((process.memoryUsage().heapUsed / (1024 ** 2)) * 100) / 100,
  },
  timestamp: new Date().toISOString(),
};

console.log(JSON.stringify(result));
