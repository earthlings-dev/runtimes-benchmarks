#!/usr/bin/env bash
#
# Runtime Benchmarks Orchestrator
#
# Runs Node.js vs Bun benchmark suites with proper warmup, measured runs,
# cooldowns, and result collection. Outputs JSON per-run and summary CSV.
#
# Usage:
#   ./run.sh                  # Run all suites
#   ./run.sh http_echo        # Run single suite
#   ./run.sh http_echo json   # Run specific suites
#
# Environment variables:
#   WARMUP_RUNS    - Number of warmup iterations (default: 3)
#   MEASURED_RUNS  - Number of measured iterations (default: 5)
#   COOLDOWN_SEC   - Seconds between runs (default: 5)
#   HTTP_DURATION  - Duration for HTTP load tests (default: 30s)
#   HTTP_CLIENTS   - Concurrent clients for HTTP tests (default: 200)
#   PORT           - Port for HTTP servers (default: 3000)
#   SKIP_WARMUP    - Set to 1 to skip warmup (for CI quick tests)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OUT_DIR="${SCRIPT_DIR}/out"
SUITES_DIR="${SCRIPT_DIR}/suites"

# Defaults
WARMUP_RUNS="${WARMUP_RUNS:-3}"
MEASURED_RUNS="${MEASURED_RUNS:-5}"
COOLDOWN_SEC="${COOLDOWN_SEC:-5}"
HTTP_DURATION="${HTTP_DURATION:-30s}"
HTTP_CLIENTS="${HTTP_CLIENTS:-200}"
PORT="${PORT:-3000}"
SKIP_WARMUP="${SKIP_WARMUP:-0}"

# All available suites
ALL_SUITES=(http_echo json crypto cold_start io ts_typecheck build_transpile)

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
BLUE='\033[0;34m'
BOLD='\033[1m'
NC='\033[0m'

log()     { echo -e "${BLUE}[bench]${NC} $*"; }
success() { echo -e "${GREEN}[bench]${NC} $*"; }
warn()    { echo -e "${YELLOW}[bench]${NC} $*"; }
error()   { echo -e "${RED}[bench]${NC} $*" >&2; }

# Parse arguments: which suites to run
REQUESTED_SUITES=()
if [ $# -eq 0 ]; then
  REQUESTED_SUITES=("${ALL_SUITES[@]}")
else
  REQUESTED_SUITES=("$@")
fi

# Validate requested suites
for suite in "${REQUESTED_SUITES[@]}"; do
  if [ ! -d "${SUITES_DIR}/${suite}" ]; then
    error "Unknown suite: ${suite}"
    error "Available suites: ${ALL_SUITES[*]}"
    exit 1
  fi
done

# Check required tools
check_tool() {
  if ! command -v "$1" &>/dev/null; then
    error "Required tool not found: $1"
    return 1
  fi
}

validate_tools() {
  local missing=0
  check_tool node || missing=1
  check_tool bun  || missing=1

  # oha is required only for http_echo suite
  for suite in "${REQUESTED_SUITES[@]}"; do
    if [ "$suite" = "http_echo" ]; then
      check_tool oha || { warn "oha not found; http_echo suite will be skipped"; }
    fi
  done

  if [ "$missing" -eq 1 ]; then
    error "Install missing tools and retry"
    exit 1
  fi
}

# Setup output directory
setup_output() {
  local timestamp
  timestamp="$(date +%Y%m%d_%H%M%S)"
  RUN_DIR="${OUT_DIR}/${timestamp}"
  mkdir -p "${RUN_DIR}"
  log "Output directory: ${RUN_DIR}"
}

# Collect environment info
collect_env() {
  log "Collecting environment information..."
  node --experimental-strip-types "${SCRIPT_DIR}/scripts/collect_env.ts" > "${RUN_DIR}/env.json" 2>/dev/null
  success "Environment captured: ${RUN_DIR}/env.json"
}

# Wait for HTTP server to be ready
wait_for_server() {
  local url="$1"
  local max_attempts=30
  local attempt=0
  while [ $attempt -lt $max_attempts ]; do
    if curl -sf "$url" > /dev/null 2>&1; then
      return 0
    fi
    sleep 0.2
    attempt=$((attempt + 1))
  done
  error "Server at ${url} failed to start"
  return 1
}

# Kill background process and wait
kill_server() {
  local pid="$1"
  if kill -0 "$pid" 2>/dev/null; then
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  fi
}

# Measure wall time of a command, capturing output
# Returns: wall time in ms via $MEASURED_MS, stdout in $MEASURED_OUTPUT
measure_time() {
  local start end
  start=$(date +%s%N)
  MEASURED_OUTPUT=$("$@" 2>/dev/null) || true
  end=$(date +%s%N)
  MEASURED_MS=$(( (end - start) / 1000000 ))
}

# Measure cold start (time-to-exit) for a script
measure_cold_start() {
  local runtime="$1"
  local script="$2"
  local run_idx="$3"
  local suite_dir="${RUN_DIR}/cold_start"
  mkdir -p "$suite_dir"

  local start end elapsed_ms
  start=$(date +%s%N)
  local output
  if [ "$runtime" = "node" ]; then
    output=$(node "$script" 2>/dev/null) || true
  else
    output=$(bun run "$script" 2>/dev/null) || true
  fi
  end=$(date +%s%N)
  elapsed_ms=$(( (end - start) / 1000000 ))

  # Merge external timing into the result
  if [ -n "$output" ]; then
    echo "$output" | node --experimental-strip-types -e "
      const data = JSON.parse(require('fs').readFileSync('/dev/stdin', 'utf-8'));
      data.external_ms = ${elapsed_ms};
      data.run = ${run_idx};
      console.log(JSON.stringify(data));
    " 2>/dev/null > "${suite_dir}/${runtime}_run_${run_idx}.json" || \
    echo "{\"suite\":\"cold_start\",\"runtime\":\"${runtime}\",\"external_ms\":${elapsed_ms},\"run\":${run_idx}}" > "${suite_dir}/${runtime}_run_${run_idx}.json"
  else
    echo "{\"suite\":\"cold_start\",\"runtime\":\"${runtime}\",\"external_ms\":${elapsed_ms},\"run\":${run_idx},\"error\":\"no output\"}" > "${suite_dir}/${runtime}_run_${run_idx}.json"
  fi
}

# =========================================================================
# Suite runners
# =========================================================================

run_http_echo() {
  if ! command -v oha &>/dev/null; then
    warn "Skipping http_echo: oha not installed"
    return 0
  fi

  local suite_dir="${RUN_DIR}/http_echo"
  mkdir -p "$suite_dir"
  log "${BOLD}=== HTTP Echo Suite ===${NC}"

  local url="http://127.0.0.1:${PORT}"
  local server_pid

  for runtime in node bun; do
    log "--- ${runtime} ---"

    # Warmup phase
    if [ "$SKIP_WARMUP" != "1" ]; then
      log "  Warmup: ${WARMUP_RUNS} iterations"
      for i in $(seq 1 "$WARMUP_RUNS"); do
        if [ "$runtime" = "node" ]; then
          NODE_ENV=production node "${SUITES_DIR}/http_echo/node_server.mjs" &
        else
          NODE_ENV=production bun run "${SUITES_DIR}/http_echo/bun_server.ts" &
        fi
        server_pid=$!
        wait_for_server "$url" || { kill_server $server_pid; continue; }
        oha "$url" -z 10s -c 50 --no-tui > /dev/null 2>&1 || true
        kill_server $server_pid
        sleep 1
      done
    fi

    # Measured runs
    log "  Measured: ${MEASURED_RUNS} runs x ${HTTP_DURATION}"
    for i in $(seq 1 "$MEASURED_RUNS"); do
      if [ "$runtime" = "node" ]; then
        NODE_ENV=production node "${SUITES_DIR}/http_echo/node_server.mjs" &
      else
        NODE_ENV=production bun run "${SUITES_DIR}/http_echo/bun_server.ts" &
      fi
      server_pid=$!
      wait_for_server "$url" || { kill_server $server_pid; continue; }

      # Capture oha JSON output
      oha "$url" -z "$HTTP_DURATION" -c "$HTTP_CLIENTS" -j \
        > "${suite_dir}/${runtime}_run_${i}.json" 2>/dev/null || true

      # Capture memory snapshot via /proc if available
      if [ -f "/proc/${server_pid}/status" ]; then
        grep -i 'vmrss\|vmsize' "/proc/${server_pid}/status" 2>/dev/null \
          > "${suite_dir}/${runtime}_mem_${i}.txt" || true
      fi

      kill_server $server_pid
      log "    Run ${i}/${MEASURED_RUNS} complete"

      if [ "$i" -lt "$MEASURED_RUNS" ]; then
        sleep "$COOLDOWN_SEC"
      fi
    done

    # Alternate: cooldown between runtimes
    sleep "$COOLDOWN_SEC"
  done

  success "HTTP Echo suite complete"
}

run_json() {
  local suite_dir="${RUN_DIR}/json"
  mkdir -p "$suite_dir"
  log "${BOLD}=== JSON Suite ===${NC}"

  for runtime in node bun; do
    log "--- ${runtime} ---"

    # Warmup
    if [ "$SKIP_WARMUP" != "1" ]; then
      log "  Warmup: ${WARMUP_RUNS} iterations"
      for i in $(seq 1 "$WARMUP_RUNS"); do
        if [ "$runtime" = "node" ]; then
          NODE_ENV=production node "${SUITES_DIR}/json/node_bench.mjs" > /dev/null 2>&1 || true
        else
          NODE_ENV=production bun run "${SUITES_DIR}/json/bun_bench.ts" > /dev/null 2>&1 || true
        fi
      done
    fi

    # Measured runs
    log "  Measured: ${MEASURED_RUNS} runs"
    for i in $(seq 1 "$MEASURED_RUNS"); do
      if [ "$runtime" = "node" ]; then
        NODE_ENV=production node "${SUITES_DIR}/json/node_bench.mjs" \
          > "${suite_dir}/${runtime}_run_${i}.json" 2>/dev/null || true
      else
        NODE_ENV=production bun run "${SUITES_DIR}/json/bun_bench.ts" \
          > "${suite_dir}/${runtime}_run_${i}.json" 2>/dev/null || true
      fi
      log "    Run ${i}/${MEASURED_RUNS} complete"
      sleep "$COOLDOWN_SEC"
    done
  done

  success "JSON suite complete"
}

run_crypto() {
  local suite_dir="${RUN_DIR}/crypto"
  mkdir -p "$suite_dir"
  log "${BOLD}=== Crypto Suite ===${NC}"

  for runtime in node bun; do
    log "--- ${runtime} ---"

    if [ "$SKIP_WARMUP" != "1" ]; then
      log "  Warmup: ${WARMUP_RUNS} iterations"
      for i in $(seq 1 "$WARMUP_RUNS"); do
        if [ "$runtime" = "node" ]; then
          NODE_ENV=production node "${SUITES_DIR}/crypto/node_bench.mjs" > /dev/null 2>&1 || true
        else
          NODE_ENV=production bun run "${SUITES_DIR}/crypto/bun_bench.ts" > /dev/null 2>&1 || true
        fi
      done
    fi

    log "  Measured: ${MEASURED_RUNS} runs"
    for i in $(seq 1 "$MEASURED_RUNS"); do
      if [ "$runtime" = "node" ]; then
        NODE_ENV=production node "${SUITES_DIR}/crypto/node_bench.mjs" \
          > "${suite_dir}/${runtime}_run_${i}.json" 2>/dev/null || true
      else
        NODE_ENV=production bun run "${SUITES_DIR}/crypto/bun_bench.ts" \
          > "${suite_dir}/${runtime}_run_${i}.json" 2>/dev/null || true
      fi
      log "    Run ${i}/${MEASURED_RUNS} complete"
      sleep "$COOLDOWN_SEC"
    done
  done

  success "Crypto suite complete"
}

run_cold_start() {
  local suite_dir="${RUN_DIR}/cold_start"
  mkdir -p "$suite_dir"
  log "${BOLD}=== Cold Start Suite ===${NC}"

  local cold_runs=$((MEASURED_RUNS * 2))  # More runs for cold start (high variance)

  for runtime in node bun; do
    log "--- ${runtime} ---"

    # No warmup for cold start (that's the point)
    log "  Measured: ${cold_runs} runs"
    for i in $(seq 1 "$cold_runs"); do
      if [ "$runtime" = "node" ]; then
        measure_cold_start "node" "${SUITES_DIR}/cold_start/node_script.mjs" "$i"
      else
        measure_cold_start "bun" "${SUITES_DIR}/cold_start/bun_script.ts" "$i"
      fi
      log "    Run ${i}/${cold_runs} complete"
      sleep 1
    done
  done

  success "Cold Start suite complete"
}

run_io() {
  local suite_dir="${RUN_DIR}/io"
  mkdir -p "$suite_dir"
  log "${BOLD}=== I/O Suite ===${NC}"

  for runtime in node bun; do
    log "--- ${runtime} ---"

    log "  Measured: ${MEASURED_RUNS} runs"
    for i in $(seq 1 "$MEASURED_RUNS"); do
      if [ "$runtime" = "node" ]; then
        NODE_ENV=production node "${SUITES_DIR}/io/node_bench.mjs" \
          > "${suite_dir}/${runtime}_run_${i}.json" 2>/dev/null || true
      else
        NODE_ENV=production bun run "${SUITES_DIR}/io/bun_bench.ts" \
          > "${suite_dir}/${runtime}_run_${i}.json" 2>/dev/null || true
      fi
      log "    Run ${i}/${MEASURED_RUNS} complete"
      sleep "$COOLDOWN_SEC"
    done
  done

  success "I/O suite complete"
}

run_ts_typecheck() {
  local suite_dir="${RUN_DIR}/ts_typecheck"
  mkdir -p "$suite_dir"
  log "${BOLD}=== TypeScript Type-Check Suite ===${NC}"

  local tsconfig="${SUITES_DIR}/ts_typecheck/tsconfig.json"

  # Warmup
  if [ "$SKIP_WARMUP" != "1" ]; then
    log "  Warmup: ${WARMUP_RUNS} iterations"
    for i in $(seq 1 "$WARMUP_RUNS"); do
      npx tsc -p "$tsconfig" --noEmit > /dev/null 2>&1 || true
    done
  fi

  # tsc --noEmit (no incremental)
  log "  Measured (cold): ${MEASURED_RUNS} runs"
  for i in $(seq 1 "$MEASURED_RUNS"); do
    local start end elapsed_ms
    start=$(date +%s%N)
    npx tsc -p "$tsconfig" --noEmit > "${suite_dir}/tsc_output_${i}.txt" 2>&1 || true
    end=$(date +%s%N)
    elapsed_ms=$(( (end - start) / 1000000 ))

    echo "{\"suite\":\"ts_typecheck\",\"mode\":\"noEmit\",\"run\":${i},\"wall_ms\":${elapsed_ms},\"timestamp\":\"$(date -Iseconds)\"}" \
      > "${suite_dir}/cold_run_${i}.json"
    log "    Cold run ${i}/${MEASURED_RUNS}: ${elapsed_ms}ms"
    sleep "$COOLDOWN_SEC"
  done

  # tsc --noEmit --incremental (incremental builds)
  log "  Measured (incremental): ${MEASURED_RUNS} runs"
  local tsbuildinfo="${SUITES_DIR}/ts_typecheck/tsconfig.tsbuildinfo"
  rm -f "$tsbuildinfo"

  for i in $(seq 1 "$MEASURED_RUNS"); do
    local start end elapsed_ms
    start=$(date +%s%N)
    npx tsc -p "$tsconfig" --noEmit --incremental --tsBuildInfoFile "$tsbuildinfo" > /dev/null 2>&1 || true
    end=$(date +%s%N)
    elapsed_ms=$(( (end - start) / 1000000 ))

    echo "{\"suite\":\"ts_typecheck\",\"mode\":\"incremental\",\"run\":${i},\"wall_ms\":${elapsed_ms},\"timestamp\":\"$(date -Iseconds)\"}" \
      > "${suite_dir}/incremental_run_${i}.json"
    log "    Incremental run ${i}/${MEASURED_RUNS}: ${elapsed_ms}ms"
    sleep 2
  done

  rm -f "$tsbuildinfo"
  success "TypeScript Type-Check suite complete"
}

run_build_transpile() {
  local suite_dir="${RUN_DIR}/build_transpile"
  mkdir -p "$suite_dir"
  log "${BOLD}=== Build/Transpile Suite ===${NC}"

  local src_dir="${SUITES_DIR}/build_transpile/src"
  local dist_dir="${SUITES_DIR}/build_transpile/dist"

  # --- esbuild (Node toolchain) ---
  log "--- esbuild (Node toolchain) ---"

  if [ "$SKIP_WARMUP" != "1" ]; then
    log "  Warmup: ${WARMUP_RUNS} iterations"
    for i in $(seq 1 "$WARMUP_RUNS"); do
      rm -rf "$dist_dir"
      npx esbuild "${src_dir}/index.ts" --bundle --platform=node --format=esm \
        --outdir="$dist_dir" --sourcemap > /dev/null 2>&1 || true
    done
  fi

  log "  Measured: ${MEASURED_RUNS} runs"
  for i in $(seq 1 "$MEASURED_RUNS"); do
    rm -rf "$dist_dir"
    local start end elapsed_ms
    start=$(date +%s%N)
    npx esbuild "${src_dir}/index.ts" --bundle --platform=node --format=esm \
      --outdir="$dist_dir" --sourcemap > "${suite_dir}/esbuild_stdout_${i}.txt" 2>&1 || true
    end=$(date +%s%N)
    elapsed_ms=$(( (end - start) / 1000000 ))

    # Capture output size
    local output_size=0
    if [ -d "$dist_dir" ]; then
      output_size=$(du -sb "$dist_dir" 2>/dev/null | cut -f1 || echo 0)
    fi

    echo "{\"suite\":\"build_transpile\",\"tool\":\"esbuild\",\"run\":${i},\"wall_ms\":${elapsed_ms},\"output_bytes\":${output_size},\"sourcemap\":true,\"format\":\"esm\",\"timestamp\":\"$(date -Iseconds)\"}" \
      > "${suite_dir}/esbuild_run_${i}.json"
    log "    esbuild run ${i}/${MEASURED_RUNS}: ${elapsed_ms}ms (${output_size} bytes)"
    sleep "$COOLDOWN_SEC"
  done

  # --- bun build ---
  log "--- bun build ---"

  if [ "$SKIP_WARMUP" != "1" ]; then
    log "  Warmup: ${WARMUP_RUNS} iterations"
    for i in $(seq 1 "$WARMUP_RUNS"); do
      rm -rf "$dist_dir"
      bun build "${src_dir}/index.ts" --outdir="$dist_dir" --sourcemap=external \
        --minify --target=node > /dev/null 2>&1 || true
    done
  fi

  log "  Measured: ${MEASURED_RUNS} runs"
  for i in $(seq 1 "$MEASURED_RUNS"); do
    rm -rf "$dist_dir"
    local start end elapsed_ms
    start=$(date +%s%N)
    bun build "${src_dir}/index.ts" --outdir="$dist_dir" --sourcemap=external \
      --minify --target=node > "${suite_dir}/bun_build_stdout_${i}.txt" 2>&1 || true
    end=$(date +%s%N)
    elapsed_ms=$(( (end - start) / 1000000 ))

    local output_size=0
    if [ -d "$dist_dir" ]; then
      output_size=$(du -sb "$dist_dir" 2>/dev/null | cut -f1 || echo 0)
    fi

    echo "{\"suite\":\"build_transpile\",\"tool\":\"bun_build\",\"run\":${i},\"wall_ms\":${elapsed_ms},\"output_bytes\":${output_size},\"sourcemap\":true,\"minify\":true,\"format\":\"esm\",\"timestamp\":\"$(date -Iseconds)\"}" \
      > "${suite_dir}/bun_build_run_${i}.json"
    log "    bun build run ${i}/${MEASURED_RUNS}: ${elapsed_ms}ms (${output_size} bytes)"
    sleep "$COOLDOWN_SEC"
  done

  rm -rf "$dist_dir"
  success "Build/Transpile suite complete"
}

# =========================================================================
# Main
# =========================================================================

main() {
  echo ""
  echo -e "${BOLD}╔══════════════════════════════════════════╗${NC}"
  echo -e "${BOLD}║     Runtime Benchmarks: Node vs Bun      ║${NC}"
  echo -e "${BOLD}╚══════════════════════════════════════════╝${NC}"
  echo ""

  validate_tools
  setup_output
  collect_env

  log "Configuration:"
  log "  Warmup runs:   ${WARMUP_RUNS}"
  log "  Measured runs: ${MEASURED_RUNS}"
  log "  Cooldown:      ${COOLDOWN_SEC}s"
  log "  HTTP duration: ${HTTP_DURATION}"
  log "  HTTP clients:  ${HTTP_CLIENTS}"
  log "  Suites:        ${REQUESTED_SUITES[*]}"
  echo ""

  local suite_start suite_end
  suite_start=$(date +%s)

  for suite in "${REQUESTED_SUITES[@]}"; do
    case "$suite" in
      http_echo)      run_http_echo ;;
      json)           run_json ;;
      crypto)         run_crypto ;;
      cold_start)     run_cold_start ;;
      io)             run_io ;;
      ts_typecheck)   run_ts_typecheck ;;
      build_transpile) run_build_transpile ;;
      *)
        warn "Unknown suite: ${suite}, skipping"
        ;;
    esac
    echo ""
  done

  suite_end=$(date +%s)
  local total_sec=$((suite_end - suite_start))

  # Generate summary
  log "Generating summary..."
  if node --experimental-strip-types "${SCRIPT_DIR}/scripts/summarize.ts" "${RUN_DIR}" > "${RUN_DIR}/summary.csv" 2>/dev/null; then
    success "Summary: ${RUN_DIR}/summary.csv"
  else
    warn "Summary generation failed; raw JSON results available in ${RUN_DIR}/"
  fi

  echo ""
  success "All benchmarks complete in ${total_sec}s"
  success "Results: ${RUN_DIR}/"
  echo ""
}

main
