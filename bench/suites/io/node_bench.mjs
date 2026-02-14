/**
 * I/O benchmark for Node.js.
 * Measures file read/write throughput for small and large files.
 *
 * Usage:
 *   NODE_ENV=production node suites/io/node_bench.mjs
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TEST_DIR = path.join(__dirname, "test_data");
const SMALL_FILE_COUNT = 1000;
const SMALL_FILE_SIZE = 1024; // 1 KB
const LARGE_FILE_SIZE = 100 * 1024 * 1024; // 100 MB

function setup() {
  fs.mkdirSync(TEST_DIR, { recursive: true });

  // Create small files
  const smallData = crypto.randomBytes(SMALL_FILE_SIZE);
  for (let i = 0; i < SMALL_FILE_COUNT; i++) {
    fs.writeFileSync(path.join(TEST_DIR, `small_${i}.bin`), smallData);
  }

  // Create large file
  const largeData = crypto.randomBytes(LARGE_FILE_SIZE);
  fs.writeFileSync(path.join(TEST_DIR, "large.bin"), largeData);

  return { smallData, largeData };
}

function cleanup() {
  fs.rmSync(TEST_DIR, { recursive: true, force: true });
}

function benchSmallFileReads() {
  const start = performance.now();
  for (let i = 0; i < SMALL_FILE_COUNT; i++) {
    fs.readFileSync(path.join(TEST_DIR, `small_${i}.bin`));
  }
  return performance.now() - start;
}

function benchSmallFileWrites() {
  const data = crypto.randomBytes(SMALL_FILE_SIZE);
  const start = performance.now();
  for (let i = 0; i < SMALL_FILE_COUNT; i++) {
    fs.writeFileSync(path.join(TEST_DIR, `write_${i}.bin`), data);
  }
  const ms = performance.now() - start;
  // Cleanup written files
  for (let i = 0; i < SMALL_FILE_COUNT; i++) {
    fs.unlinkSync(path.join(TEST_DIR, `write_${i}.bin`));
  }
  return ms;
}

function benchLargeFileRead() {
  const start = performance.now();
  fs.readFileSync(path.join(TEST_DIR, "large.bin"));
  return performance.now() - start;
}

function benchLargeFileWrite() {
  const data = crypto.randomBytes(LARGE_FILE_SIZE);
  const start = performance.now();
  fs.writeFileSync(path.join(TEST_DIR, "large_write.bin"), data);
  const ms = performance.now() - start;
  fs.unlinkSync(path.join(TEST_DIR, "large_write.bin"));
  return ms;
}

// Setup
setup();

// Warmup
benchSmallFileReads();
benchLargeFileRead();

// Measured runs
const RUNS = 5;
const smallReadTimes = [];
const smallWriteTimes = [];
const largeReadTimes = [];
const largeWriteTimes = [];

for (let i = 0; i < RUNS; i++) {
  smallReadTimes.push(benchSmallFileReads());
  smallWriteTimes.push(benchSmallFileWrites());
  largeReadTimes.push(benchLargeFileRead());
  largeWriteTimes.push(benchLargeFileWrite());
}

const avg = (arr) => arr.reduce((a, b) => a + b, 0) / arr.length;
const sorted = (arr) => [...arr].sort((a, b) => a - b);
const p = (arr, pct) => { const s = sorted(arr); return s[Math.floor(s.length * pct)]; };

cleanup();

const result = {
  suite: "io",
  runtime: "node",
  runtime_version: process.version,
  runs: RUNS,
  small_files: {
    count: SMALL_FILE_COUNT,
    size_bytes: SMALL_FILE_SIZE,
    read: {
      avg_ms: Math.round(avg(smallReadTimes) * 100) / 100,
      p90_ms: Math.round(p(smallReadTimes, 0.9) * 100) / 100,
      ops_per_sec: Math.round(SMALL_FILE_COUNT / (avg(smallReadTimes) / 1000)),
    },
    write: {
      avg_ms: Math.round(avg(smallWriteTimes) * 100) / 100,
      p90_ms: Math.round(p(smallWriteTimes, 0.9) * 100) / 100,
      ops_per_sec: Math.round(SMALL_FILE_COUNT / (avg(smallWriteTimes) / 1000)),
    },
  },
  large_file: {
    size_mb: LARGE_FILE_SIZE / (1024 ** 2),
    read: {
      avg_ms: Math.round(avg(largeReadTimes) * 100) / 100,
      throughput_mb_sec:
        Math.round(
          (LARGE_FILE_SIZE / (1024 ** 2)) / (avg(largeReadTimes) / 1000) * 100
        ) / 100,
    },
    write: {
      avg_ms: Math.round(avg(largeWriteTimes) * 100) / 100,
      throughput_mb_sec:
        Math.round(
          (LARGE_FILE_SIZE / (1024 ** 2)) / (avg(largeWriteTimes) / 1000) * 100
        ) / 100,
    },
  },
  memory: {
    rss_mb: Math.round((process.memoryUsage().rss / (1024 ** 2)) * 100) / 100,
    heap_used_mb: Math.round((process.memoryUsage().heapUsed / (1024 ** 2)) * 100) / 100,
  },
  timestamp: new Date().toISOString(),
};

console.log(JSON.stringify(result));
