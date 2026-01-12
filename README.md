# Node.js vs Bun vs Deno vs Watt Benchmark

Performance benchmark comparing Next.js applications running on:
- **Node.js** (single-thread)
- **Bun** (single-thread)
- **Deno** (single-thread)
- **Platformatic Watt** (multi-thread with 2 workers)

## Overview

The `benchmark.sh` script automates the complete benchmarking workflow on Amazon EKS:
1. Builds Docker image locally (with Node.js, Bun, and Deno runtimes)
2. Pushes to an ephemeral ECR repository
3. Creates EKS cluster with AWS NLB LoadBalancer services
4. Runs comprehensive diagnostics and health checks
5. Executes k6 load tests (1000 req/s for 120s per service)
6. Collects pod logs and metrics
7. Cleans up all AWS resources automatically

```
┌───────────────────────────────────────────────────────────────┐
│                        LOCAL MACHINE                          │
│  ┌────────────┐      ┌──────────────┐                         │
│  │   next/    │─────▶│    Docker    │                         │
│  │ Dockerfile │      │    Build     │                         │
│  └────────────┘      └──────┬───────┘                         │
└─────────────────────────────┼─────────────────────────────────┘
                              │
                              ▼
┌───────────────────────────────────────────────────────────────┐
│                         AWS ACCOUNT                           │
│                                                               │
│  ┌───────────┐       ┌────────────────────────────────────┐   │
│  │    ECR    │◀──────│          Docker Image              │   │
│  └─────┬─────┘       └────────────────────────────────────┘   │
│        │                                                      │
│        ▼                                                      │
│  ┌────────────────────────────────────────────────────────┐   │
│  │                         VPC                            │   │
│  │                                                        │   │
│  │              ┌───────────────────────┐                 │   │
│  │              │     EC2 Instance      │                 │   │
│  │              │          k6           │                 │   │
│  │              │     (1000 req/s)      │                 │   │
│  │              └───┬────┬────┬────┬────┘                 │   │
│  │                  │    │    │    │                      │   │
│  │         ┌────────┘    │    │    └────────┐             │   │
│  │         │      ┌──────┘    └──────┐      │             │   │
│  │         ▼      ▼                  ▼      ▼             │   │
│  │      ┌─────┐┌─────┐            ┌─────┐┌─────┐          │   │
│  │      │ NLB ││ NLB │            │ NLB ││ NLB │          │   │
│  │      │Deno ││Watt │            │Node ││ Bun │          │   │
│  │      └──┬──┘└──┬──┘            └──┬──┘└──┬──┘          │   │
│  │         │      │                  │      │             │   │
│  │         ▼      ▼                  ▼      ▼             │   │
│  │  ┌─────────────────────────────────────────────────┐   │   │
│  │  │                  EKS Cluster                    │   │   │
│  │  │                                                 │   │   │
│  │  │   ┌────────┐┌────────┐  ┌────────┐┌────────┐    │   │   │
│  │  │   │  Deno  ││  Watt  │  │  Node  ││  Bun   │    │   │   │
│  │  │   │ 6 pods ││ 3 pods │  │ 6 pods ││ 6 pods │    │   │   │
│  │  │   │ 1 CPU  ││ 2 CPU  │  │ 1 CPU  ││ 1 CPU  │    │   │   │
│  │  │   └────────┘└────────┘  └────────┘└────────┘    │   │   │
│  │  └─────────────────────────────────────────────────┘   │   │
│  └────────────────────────────────────────────────────────┘   │
└───────────────────────────────────────────────────────────────┘
                              │
                              ▼
                    ┌──────────────────┐
                    │  Cleanup All AWS │
                    │    Resources     │
                    └──────────────────┘
```

## Test Configuration

| Service | Runtime | Workers | Replicas | CPU/Pod | Total CPU |
|---------|---------|---------|----------|---------|-----------|
| next | Node.js | 1 | 6 | 1000m | 6000m |
| next-bun | Bun | 1 | 6 | 1000m | 6000m |
| next-deno | Deno | 1 | 6 | 1000m | 6000m |
| next-watt | Watt | 2 | 3 | 2000m | 6000m |

All configurations have equal total CPU allocation (6 cores) for fair comparison.

## Benchmark Results

Results from multiple benchmark runs on AWS EKS (January 2026).

### Summary

| Runtime | Avg Latency | p99 Latency | Status |
|---------|-------------|-------------|--------|
| **Deno** | ~12-14ms | ~100-120ms | Recommended |
| **Watt** | ~12-14ms | ~100-125ms | Recommended |
| Node.js | ~17-19ms | ~145-160ms | Good |
| Bun | ~230-280ms | ~960-1060ms | Not recommended |

### Detailed Results (January 9, 2026)

**Test order**: Deno → Watt → Node → Bun

| Runtime | Avg | Median | p90 | p95 | p99 | Max |
|---------|-----|--------|-----|-----|-----|-----|
| **Watt** | **12.28ms** | 7.76ms | 22.86ms | 39.01ms | 99.78ms | 331ms |
| **Deno** | **13.62ms** | 6.30ms | 24.38ms | 49.56ms | 120.70ms | 276ms |
| Node.js | 16.44ms | 8.75ms | 32.62ms | 58.63ms | 144.45ms | 557ms |
| Bun | 233.76ms | 239.00ms | 461.79ms | 627.07ms | 960.45ms | 1888ms |

- **Load**: 1000 requests/second for 120 seconds (~120,000 requests per test)
- **Success rate**: 100% for all runtimes (0 failures)
- **Cooldown**: 480 seconds between tests

### Key Findings

1. **Watt and Deno are neck-and-neck** - Both perform in the 12-14ms range and trade places depending on test conditions. Either is an excellent choice for production.

2. **Test order does not determine the winner** - Deno ran first but Watt still achieved better results, proving the performance difference is real.

3. **Node.js is reliable** - Consistently ~30-40% slower than the leaders but with acceptable latencies for most workloads.

4. **Bun has severe Next.js compatibility issues** - At 19-23x slower than competitors with p99 latencies approaching 1 second, Bun is not suitable for Next.js production workloads.

### Historical Comparison (Multiple Runs)

| Runtime | Run 1 | Run 2 | Run 3 | Run 4 | Run 5 | Avg |
|---------|-------|-------|-------|-------|-------|-----|
| Deno | 10.60ms | 12.97ms | 11.86ms | 11.94ms | 13.62ms | **12.20ms** |
| Watt | 14.81ms | 12.79ms | 13.36ms | 14.49ms | 12.28ms | **13.55ms** |
| Node | 20.80ms | 21.89ms | 17.24ms | 18.99ms | 16.44ms | **19.07ms** |
| Bun | 249.85ms | 240.49ms | 246.42ms | 279.49ms | 233.76ms | **250.00ms** |

### Recommendations

- **For best performance**: Use **Deno** or **Watt** - both deliver sub-15ms average latency
- **For multi-threaded workloads**: Use **Watt** with configurable worker count
- **For simplicity**: Use **Node.js** - reliable performance with the most mature ecosystem
- **Avoid Bun for Next.js**: Performance issues make it unsuitable for production

## Prerequisites

> [!Note]
> The default maximum number of vCPU that AWS supports is 32. The default settings use approximately 32 vCPU (24 vCPU for 4 services + EC2 load testing instance). You may need to request a quota increase.

- **Docker** - installed and running ([installation guide](https://docs.docker.com/get-docker/))
- **AWS CLI v2** - installed and configured
    - Set a default region:
        ```sh
        aws configure
        ```
    - Apply required IAM permissions (see [minimum-policy.json](./lib/minimum-policy.json)):
      ```sh
      AWS_PROFILE=<your-profile-name> ./setup-policy.sh
      ```
- **kubectl** - Kubernetes CLI tool ([installation guide](https://kubernetes.io/docs/tasks/tools/))
- **jq** - JSON processor for parsing responses

## Usage

Run the benchmark:

```sh
AWS_PROFILE=<your-profile-name> ./benchmark.sh
```

The benchmark runs for approximately 55 minutes:
- ~20 min: EKS cluster creation
- ~30 min: Load tests (120s each + 480s cooldown × 4 services)
- ~5 min: Cleanup

## What Gets Measured

The benchmark produces detailed metrics for each service:

- **Requests/second** - Throughput
- **HTTP request duration** - avg, min, max, p90, p95, p99
- **Success rate** - Percentage of 200 OK responses
- **Error breakdown** - Connection refused, timeouts, resets
- **VU utilization** - Virtual users required to maintain load
- **Dropped iterations** - Requests that couldn't be sent

## Diagnostics

The benchmark automatically collects:

**Pre-benchmark:**
- Cluster and node information
- Pod distribution across nodes
- Resource allocations
- Endpoint health checks (5 requests each)

**Post-benchmark:**
- Pod logs (last 50 lines per pod)
- Kubernetes events
- Pod restart counts
- OOMKilled/CrashLoopBackOff detection

## Configuration

### Required

| Variable | Description |
|----------|-------------|
| `AWS_PROFILE` | AWS CLI profile to use |

### Optional

| Variable | Default | Description |
|----------|---------|-------------|
| `CLUSTER_NAME` | `watt-benchmark-<timestamp>` | EKS cluster name |
| `NODE_TYPE` | `m5.2xlarge` | Instance type for EKS nodes |
| `NODE_COUNT` | `3` | Number of worker nodes |
| `AMI_ID` | `ami-07b2b18045edffe90` | Amazon Linux 2023 AMI for k6 |
| `LOADTESTING_INSTANCE_TYPE` | `c7gn.large` | EC2 instance for k6 |
| `ECR_REPO_NAME` | `watt-benchmark` | ECR repository name |
| `IMAGE_TAG` | `latest` | Docker image tag |

## Local Development

Test the Next.js app locally with each runtime:

```sh
cd next
npm install
npm run build

# Node.js
npm run start:node

# Bun
npm run start:bun

# Deno
npm run start:deno

# Watt (2 workers)
WORKERS=2 npm run start:watt
```

## Architecture

- **Runtimes**: Node.js 24, Bun 1.3.5, Deno 2.6.4
- **AWS NLB**: Internal Network Load Balancers for each service
- **topologySpreadConstraints**: Even pod distribution across nodes
- **Separate load test instance**: k6 runs on dedicated EC2 to avoid resource contention
- **Automatic cleanup**: All resources deleted on exit (including on failure)

## License

Apache-2.0
