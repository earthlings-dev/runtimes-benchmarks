/**
 * Collects environment information for benchmark reproducibility.
 * Captures hardware, OS, runtime versions, and system configuration.
 *
 * Usage:
 *   node --experimental-strip-types scripts/collect_env.ts
 *   bun run scripts/collect_env.ts
 */

import { execSync } from "node:child_process";
import os from "node:os";

function exec(cmd: string): string {
  try {
    return execSync(cmd, { encoding: "utf-8", timeout: 5000 }).trim();
  } catch {
    return "unavailable";
  }
}

function detectRuntime(): { name: string; version: string } {
  // @ts-ignore - Bun global
  if (typeof Bun !== "undefined") {
    // @ts-ignore
    return { name: "bun", version: Bun.version };
  }
  return { name: "node", version: process.version };
}

function getNodeVersion(): string {
  return exec("node --version");
}

function getBunVersion(): string {
  return exec("bun --version");
}

function getOhaVersion(): string {
  return exec("oha --version");
}

function getEsbuildVersion(): string {
  return exec("npx esbuild --version");
}

function getTscVersion(): string {
  return exec("npx tsc --version");
}

function getCpuInfo(): object {
  const cpus = os.cpus();
  return {
    model: cpus[0]?.model ?? "unknown",
    cores: cpus.length,
    speed_mhz: cpus[0]?.speed ?? 0,
  };
}

function getLinuxCpuInfo(): string {
  return exec("lscpu");
}

function getMacCpuInfo(): string {
  return exec("sysctl -n machdep.cpu.brand_string");
}

function getMemoryInfo(): object {
  return {
    total_gb: Math.round((os.totalmem() / (1024 ** 3)) * 100) / 100,
    free_gb: Math.round((os.freemem() / (1024 ** 3)) * 100) / 100,
  };
}

function getDiskInfo(): string {
  if (os.platform() === "darwin") {
    return exec("diskutil list");
  }
  return exec("lsblk -o NAME,SIZE,TYPE,MOUNTPOINT 2>/dev/null || df -h");
}

function getGitSha(): string {
  return exec("git rev-parse HEAD");
}

function getGitBranch(): string {
  return exec("git rev-parse --abbrev-ref HEAD");
}

const env = {
  timestamp: new Date().toISOString(),
  collector_runtime: detectRuntime(),
  platform: {
    os: os.platform(),
    arch: os.arch(),
    release: os.release(),
    uname: exec("uname -a"),
    hostname: os.hostname(),
  },
  cpu: {
    ...getCpuInfo(),
    detail: os.platform() === "linux" ? getLinuxCpuInfo() : getMacCpuInfo(),
  },
  memory: getMemoryInfo(),
  disk: getDiskInfo(),
  runtimes: {
    node: getNodeVersion(),
    bun: getBunVersion(),
  },
  tools: {
    oha: getOhaVersion(),
    esbuild: getEsbuildVersion(),
    tsc: getTscVersion(),
  },
  env_vars: {
    NODE_ENV: process.env.NODE_ENV ?? "unset",
    CI: process.env.CI ?? "unset",
  },
  git: {
    sha: getGitSha(),
    branch: getGitBranch(),
  },
};

const output = JSON.stringify(env, null, 2);
console.log(output);
