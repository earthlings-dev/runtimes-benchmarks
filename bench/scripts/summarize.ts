/**
 * Summarizes benchmark results from a run directory into CSV format.
 * Reads JSON result files and computes aggregated statistics.
 *
 * Usage:
 *   node --experimental-strip-types scripts/summarize.ts <run_dir>
 *   bun run scripts/summarize.ts <run_dir>
 */

import fs from "node:fs";
import path from "node:path";

interface RunResult {
  [key: string]: unknown;
}

interface AggregatedMetric {
  avg: number;
  min: number;
  max: number;
  p50: number;
  p90: number;
  p99: number;
  stdev: number;
  count: number;
}

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, idx)]!;
}

function aggregate(values: number[]): AggregatedMetric {
  if (values.length === 0) {
    return { avg: 0, min: 0, max: 0, p50: 0, p90: 0, p99: 0, stdev: 0, count: 0 };
  }

  const sorted = [...values].sort((a, b) => a - b);
  const sum = sorted.reduce((a, b) => a + b, 0);
  const avg = sum / sorted.length;
  const variance =
    sorted.reduce((acc, v) => acc + (v - avg) ** 2, 0) / sorted.length;

  return {
    avg: round(avg),
    min: round(sorted[0]!),
    max: round(sorted[sorted.length - 1]!),
    p50: round(percentile(sorted, 50)),
    p90: round(percentile(sorted, 90)),
    p99: round(percentile(sorted, 99)),
    stdev: round(Math.sqrt(variance)),
    count: sorted.length,
  };
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function readJsonFiles(dir: string, pattern: RegExp): RunResult[] {
  if (!fs.existsSync(dir)) return [];

  return fs
    .readdirSync(dir)
    .filter((f) => pattern.test(f) && f.endsWith(".json"))
    .sort()
    .map((f) => {
      try {
        return JSON.parse(fs.readFileSync(path.join(dir, f), "utf-8"));
      } catch {
        return null;
      }
    })
    .filter((r): r is RunResult => r !== null);
}

function summarizeHttpEcho(runDir: string): string[] {
  const rows: string[] = [];
  const suiteDir = path.join(runDir, "http_echo");
  if (!fs.existsSync(suiteDir)) return rows;

  for (const runtime of ["node", "bun"]) {
    const results = readJsonFiles(suiteDir, new RegExp(`^${runtime}_run_\\d+\\.json$`));
    if (results.length === 0) continue;

    // oha JSON output structure
    const rps = results.map((r) => {
      const summary = r as { summary?: { requestsPerSec?: number; average?: number; slowest?: number } };
      return summary.summary?.requestsPerSec ?? 0;
    });
    const avgLatencies = results.map((r) => {
      const summary = r as { summary?: { average?: number } };
      return (summary.summary?.average ?? 0) * 1000; // sec -> ms
    });

    const rpsAgg = aggregate(rps);
    const latAgg = aggregate(avgLatencies);

    rows.push(
      `http_echo,${runtime},ESM,-,${latAgg.avg},${latAgg.p90},${latAgg.p99},${rpsAgg.avg},-`
    );
  }

  return rows;
}

function summarizeJson(runDir: string): string[] {
  const rows: string[] = [];
  const suiteDir = path.join(runDir, "json");
  if (!fs.existsSync(suiteDir)) return rows;

  for (const runtime of ["node", "bun"]) {
    const results = readJsonFiles(suiteDir, new RegExp(`^${runtime}_run_\\d+\\.json$`));
    if (results.length === 0) continue;

    const encOps = results.map((r) => (r.encode as { ops_per_sec?: number })?.ops_per_sec ?? 0);
    const decOps = results.map((r) => (r.decode as { ops_per_sec?: number })?.ops_per_sec ?? 0);
    const rtOps = results.map((r) => (r.roundtrip as { ops_per_sec?: number })?.ops_per_sec ?? 0);
    const rss = results.map((r) => (r.memory as { rss_mb?: number })?.rss_mb ?? 0);

    const encAgg = aggregate(encOps);
    const decAgg = aggregate(decOps);
    const rtAgg = aggregate(rtOps);
    const rssAgg = aggregate(rss);

    rows.push(
      `json_encode,${runtime},ESM,-,-,-,-,${encAgg.avg},${rssAgg.avg}`
    );
    rows.push(
      `json_decode,${runtime},ESM,-,-,-,-,${decAgg.avg},${rssAgg.avg}`
    );
    rows.push(
      `json_roundtrip,${runtime},ESM,-,-,-,-,${rtAgg.avg},${rssAgg.avg}`
    );
  }

  return rows;
}

function summarizeCrypto(runDir: string): string[] {
  const rows: string[] = [];
  const suiteDir = path.join(runDir, "crypto");
  if (!fs.existsSync(suiteDir)) return rows;

  for (const runtime of ["node", "bun"]) {
    const results = readJsonFiles(suiteDir, new RegExp(`^${runtime}_run_\\d+\\.json$`));
    if (results.length === 0) continue;

    const sha256Ops = results.map((r) => (r.sha256 as { ops_per_sec?: number })?.ops_per_sec ?? 0);
    const sha512Ops = results.map((r) => (r.sha512 as { ops_per_sec?: number })?.ops_per_sec ?? 0);
    const hmacOps = results.map((r) => (r.hmac_sha256 as { ops_per_sec?: number })?.ops_per_sec ?? 0);
    const zlibOps = results.map((r) => (r.zlib_deflate as { ops_per_sec?: number })?.ops_per_sec ?? 0);
    const rss = results.map((r) => (r.memory as { rss_mb?: number })?.rss_mb ?? 0);

    const rssAgg = aggregate(rss);

    rows.push(`crypto_sha256,${runtime},ESM,-,-,-,-,${aggregate(sha256Ops).avg},${rssAgg.avg}`);
    rows.push(`crypto_sha512,${runtime},ESM,-,-,-,-,${aggregate(sha512Ops).avg},${rssAgg.avg}`);
    rows.push(`crypto_hmac,${runtime},ESM,-,-,-,-,${aggregate(hmacOps).avg},${rssAgg.avg}`);
    rows.push(`crypto_zlib,${runtime},ESM,-,-,-,-,${aggregate(zlibOps).avg},${rssAgg.avg}`);
  }

  return rows;
}

function summarizeColdStart(runDir: string): string[] {
  const rows: string[] = [];
  const suiteDir = path.join(runDir, "cold_start");
  if (!fs.existsSync(suiteDir)) return rows;

  for (const runtime of ["node", "bun"]) {
    const results = readJsonFiles(suiteDir, new RegExp(`^${runtime}_run_\\d+\\.json$`));
    if (results.length === 0) continue;

    const externalMs = results.map((r) => (r.external_ms as number) ?? 0);
    const internalMs = results.map((r) => (r.startup_ms as number) ?? 0);
    const rss = results.map((r) => (r.memory as { rss_mb?: number })?.rss_mb ?? 0);

    const extAgg = aggregate(externalMs);
    const intAgg = aggregate(internalMs);
    const rssAgg = aggregate(rss);

    rows.push(
      `cold_start_external,${runtime},ESM,-,${extAgg.avg},${extAgg.p90},${extAgg.p99},-,${rssAgg.avg}`
    );
    rows.push(
      `cold_start_internal,${runtime},ESM,-,${intAgg.avg},${intAgg.p90},${intAgg.p99},-,${rssAgg.avg}`
    );
  }

  return rows;
}

function summarizeIO(runDir: string): string[] {
  const rows: string[] = [];
  const suiteDir = path.join(runDir, "io");
  if (!fs.existsSync(suiteDir)) return rows;

  for (const runtime of ["node", "bun"]) {
    const results = readJsonFiles(suiteDir, new RegExp(`^${runtime}_run_\\d+\\.json$`));
    if (results.length === 0) continue;

    const smallReadOps = results.map(
      (r) => ((r.small_files as { read?: { ops_per_sec?: number } })?.read?.ops_per_sec ?? 0)
    );
    const smallWriteOps = results.map(
      (r) => ((r.small_files as { write?: { ops_per_sec?: number } })?.write?.ops_per_sec ?? 0)
    );
    const largeReadThroughput = results.map(
      (r) => ((r.large_file as { read?: { throughput_mb_sec?: number } })?.read?.throughput_mb_sec ?? 0)
    );
    const largeWriteThroughput = results.map(
      (r) => ((r.large_file as { write?: { throughput_mb_sec?: number } })?.write?.throughput_mb_sec ?? 0)
    );
    const rss = results.map((r) => (r.memory as { rss_mb?: number })?.rss_mb ?? 0);
    const rssAgg = aggregate(rss);

    rows.push(`io_small_read,${runtime},ESM,-,-,-,-,${aggregate(smallReadOps).avg},${rssAgg.avg}`);
    rows.push(`io_small_write,${runtime},ESM,-,-,-,-,${aggregate(smallWriteOps).avg},${rssAgg.avg}`);
    rows.push(`io_large_read,${runtime},ESM,-,-,-,-,${aggregate(largeReadThroughput).avg},${rssAgg.avg}`);
    rows.push(`io_large_write,${runtime},ESM,-,-,-,-,${aggregate(largeWriteThroughput).avg},${rssAgg.avg}`);
  }

  return rows;
}

function summarizeTsTypecheck(runDir: string): string[] {
  const rows: string[] = [];
  const suiteDir = path.join(runDir, "ts_typecheck");
  if (!fs.existsSync(suiteDir)) return rows;

  for (const mode of ["cold", "incremental"]) {
    const results = readJsonFiles(suiteDir, new RegExp(`^${mode}_run_\\d+\\.json$`));
    if (results.length === 0) continue;

    const wallMs = results.map((r) => (r.wall_ms as number) ?? 0);
    const agg = aggregate(wallMs);

    rows.push(`ts_typecheck_${mode},tsc,ESM,-,${agg.avg},${agg.p90},${agg.p99},-,-`);
  }

  return rows;
}

function summarizeBuildTranspile(runDir: string): string[] {
  const rows: string[] = [];
  const suiteDir = path.join(runDir, "build_transpile");
  if (!fs.existsSync(suiteDir)) return rows;

  for (const tool of ["esbuild", "bun_build"]) {
    const results = readJsonFiles(suiteDir, new RegExp(`^${tool}_run_\\d+\\.json$`));
    if (results.length === 0) continue;

    const wallMs = results.map((r) => (r.wall_ms as number) ?? 0);
    const outputBytes = results.map((r) => (r.output_bytes as number) ?? 0);
    const agg = aggregate(wallMs);
    const sizeAgg = aggregate(outputBytes);

    const runtime = tool === "esbuild" ? "node(esbuild)" : "bun(build)";
    rows.push(
      `build_transpile,${runtime},ESM,sourcemap+${tool === "bun_build" ? "minify" : "bundle"},${agg.avg},${agg.p90},${agg.p99},-,${round(sizeAgg.avg / 1024)}`
    );
  }

  return rows;
}

// Main
const runDir = process.argv[2];
if (!runDir) {
  console.error("Usage: summarize.ts <run_dir>");
  process.exit(1);
}

if (!fs.existsSync(runDir)) {
  console.error(`Run directory not found: ${runDir}`);
  process.exit(1);
}

// CSV header
const header = "suite,runtime,mode,flags,avg_ms,p90_ms,p99_ms,ops_per_sec,rss_mb";
const rows: string[] = [header];

rows.push(...summarizeHttpEcho(runDir));
rows.push(...summarizeJson(runDir));
rows.push(...summarizeCrypto(runDir));
rows.push(...summarizeColdStart(runDir));
rows.push(...summarizeIO(runDir));
rows.push(...summarizeTsTypecheck(runDir));
rows.push(...summarizeBuildTranspile(runDir));

console.log(rows.join("\n"));

// Also write detailed JSON summary
const jsonSummary = {
  run_dir: runDir,
  generated_at: new Date().toISOString(),
  csv_rows: rows.length - 1,
};
fs.writeFileSync(
  path.join(runDir, "summary_meta.json"),
  JSON.stringify(jsonSummary, null, 2)
);
