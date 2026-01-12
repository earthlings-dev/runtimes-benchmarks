# Plan: Node Single vs Bun Single vs Watt Multithread Benchmark

## Goal
Compare performance of the Next.js application when running:
1. **Node.js (single thread)** - Standard Node.js server
2. **Bun (single thread)** - Bun runtime server
3. **Watt (multithread)** - Platformatic Watt with multiple workers

---

## Implementation Status

| Phase | Description | Status |
|-------|-------------|--------|
| Phase 0 | Local Bun Test | COMPLETED |
| Phase 1 | Docker Updates | COMPLETED |
| Phase 2 | Kubernetes Updates (AWS NLB) | COMPLETED |
| Phase 3 | Load Test Updates | COMPLETED |
| Phase 4 | benchmark.sh Updates | COMPLETED |
| Phase 5 | Full Integration Test | PENDING |

---

## Phase 0: Immediate Bun Compatibility Testing (COMPLETED)

**Purpose:** Verify Bun can run Next.js before investing in Docker/K8s changes.

### Important: No Standalone Mode Required

The current setup does **not** use Next.js standalone mode:
- `next.config.mjs` is empty (no `output: 'standalone'`)
- Watt uses `@platformatic/next` to wrap Next.js directly
- Adding standalone mode would require changes to the Watt setup

**Solution:** Run Next.js CLI with Bun runtime (same as Node.js approach):
```bash
# Node.js way:
node node_modules/.bin/next start   # or: npm run start

# Bun way (equivalent):
bun run next start                  # Bun executes Next.js CLI
```

### Verification Results

- [x] `npm run build` completes successfully
- [x] `bun run next start` starts without errors
- [x] `curl http://localhost:3000` returns 200 with valid HTML
- [x] Page renders correctly in browser
- [x] No compatibility warnings in Bun output

---

## Phase 1: Docker Image Updates (COMPLETED)

**Purpose:** Create a Docker image that supports Node.js, Bun, and Watt runtimes.

### 1.1 Dockerfile Changes

- [x] Added Bun installation via curl script
- [x] Symlinked Bun to /usr/local/bin for entrypoint access

### 1.2 entrypoint.sh Changes

- [x] Added Bun detection based on SCRIPT_NAME
- [x] `start:bun` triggers `bun run next start`

### 1.3 package.json Changes

- [x] Added `start:bun` script
- [x] Removed PM2 scripts (`start:pm2r`)

### 1.4 Files Removed

- [x] Deleted `ecosystem.config.js` (PM2 config)

### 1.5 Docker Test Results

All three runtimes tested successfully in Docker:
- [x] `start:node` container starts and responds to requests
- [x] `start:bun` container starts and responds to requests
- [x] `start:watt` container starts and responds to requests (2 workers)

---

## Phase 2: Kubernetes Manifest Updates (COMPLETED)

**Purpose:** Deploy three variants with AWS NLB LoadBalancer services.

### 2.1 Architecture: AWS NLB LoadBalancer (not NodePort)

Changed from NodePort to LoadBalancer services with AWS NLB:
- Internal NLB scheme for VPC-internal access
- LoadBalancer hostnames discovered dynamically
- URL_NODE, URL_BUN, URL_WATT passed to load test instance

### 2.2 kube.yaml Changes

- [x] Removed `next-pm2` Deployment and Service
- [x] Added `next-bun` Deployment and Service
- [x] Changed all services to `type: LoadBalancer`
- [x] Added AWS NLB annotations:
  - `service.beta.kubernetes.io/aws-load-balancer-type: "nlb"`
  - `service.beta.kubernetes.io/aws-load-balancer-scheme: "internal"`
- [x] Added `topologySpreadConstraints` for even pod distribution

### 2.3 Resource Allocation

| Configuration | Replicas | CPU (per pod) | Memory (per pod) | Total CPU | Total Memory |
|---------------|----------|---------------|------------------|-----------|--------------|
| next (Node)   | 6        | 1000m         | 2Gi              | 6000m     | 12Gi         |
| next-bun      | 6        | 1000m         | 2Gi              | 6000m     | 12Gi         |
| next-watt     | 3        | 2000m         | 4Gi              | 6000m     | 12Gi         |

**Note:** Single-threaded runtimes (Node, Bun) use more replicas with less CPU per pod. Multi-threaded (Watt) uses fewer replicas with more CPU to utilize workers.

---

## Phase 3: Load Test Script Updates (COMPLETED)

**Purpose:** Update loadtest.sh to use LoadBalancer URLs.

### 3.1 loadtest.sh Changes

- [x] Removed PM2 test
- [x] Added Bun test
- [x] Changed from `TARGET_URL:port` to `URL_NODE`, `URL_BUN`, `URL_WATT` env vars
- [x] Updated test order: Watt → Node → Bun (with 480s cooldown)

---

## Phase 4: benchmark.sh Script Updates (COMPLETED)

**Purpose:** Update orchestration to use LoadBalancer discovery.

### 4.1 New Functions Added

- [x] `find_annotated_loadbalancer_services()` - Discovers LoadBalancer services
- [x] `wait_for_loadbalancer_hostnames()` - Waits for AWS NLB hostnames
- [x] `get_loadbalancer_url()` - Gets URL from service hostname

### 4.2 Functions Removed

- [x] `find_annotated_nodeport_services()`
- [x] `configure_node_security_for_nodeports()`
- [x] `get_node_private_ip()`
- [x] `get_node_ports_list()`

### 4.3 launch_load_test_instance Changes

- [x] Now accepts `url_node`, `url_bun`, `url_watt` parameters
- [x] Exports `URL_NODE`, `URL_BUN`, `URL_WATT` to load test script

### 4.4 cleanup_instances Changes

- [x] Added Load Balancer deletion before VPC cleanup
- [x] Added ENI cleanup for orphaned resources
- [x] Added retry logic for security group and VPC deletion

---

## Phase 5: Full Integration Test (PENDING)

### 5.1 Pre-flight Checklist

- [x] Phase 0 complete: Bun runs Next.js locally
- [x] Phase 1 complete: Docker image works with all runtimes
- [x] Phase 2 complete: kube.yaml has Bun deployment/service with NLB
- [x] Phase 3 complete: loadtest.sh tests Node, Bun, Watt only
- [x] Phase 4 complete: benchmark.sh uses LoadBalancer discovery
- [ ] AWS credentials configured (`AWS_PROFILE` set)
- [ ] Sufficient vCPU quota in AWS (default 32, we use ~18)

### 5.2 Run Full Benchmark

```bash
AWS_PROFILE=<your-profile> ./benchmark.sh
```

### 5.3 Expected Flow

1. Build Docker image and push to ECR
2. Create VPC, IAM roles, EKS cluster
3. Deploy three variants: next, next-bun, next-watt
4. Wait for LoadBalancer hostnames to be assigned
5. Launch EC2 instance with k6 load tests
6. Run tests with 480s cooldown between each:
   - Watt (2 workers)
   - Single Node
   - Single Bun
7. Display results and cleanup all resources

### 5.4 Results Analysis

Compare metrics across all configurations:
- **Requests/second** - Higher is better
- **p50/p95/p99 latency** - Lower is better
- **Error rate** - Lower is better

Expected insights:
- Bun vs Node single-thread: Is Bun faster for Next.js SSR?
- Single vs Multi: How much does Watt's parallelism help under load?

---

## Git Commits

| Commit | Description |
|--------|-------------|
| `329c0f8` | docs: add implementation plan for Node vs Bun vs Watt benchmark |
| `96d69ec` | feat: add Bun runtime support, remove PM2 (Phase 1) |
| `b1db2c6` | feat: use AWS NLB LoadBalancer services instead of NodePort |

---

## Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
|------|------------|--------|------------|
| Bun incompatible with Next.js 15 APIs | Medium | High | Tested in Phase 0 - works correctly |
| Bun Docker install fails on Alpine | Low | Medium | Uses curl script, tested successfully |
| Different memory footprint | Medium | Low | Monitor resource usage, adjust limits |
| Unfair CPU allocation | Low | High | Total CPU is equal across configs (6000m each) |
| k6 overwhelms single-thread runtimes | Medium | Medium | Reduce rate or increase replicas if needed |
| LoadBalancer provisioning slow | Medium | Low | 60+ retry attempts with 10s delay |
