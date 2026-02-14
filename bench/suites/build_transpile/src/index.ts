/**
 * Entry point for build/transpile benchmark.
 * A realistic application module that imports multiple dependencies
 * and exercises various TypeScript features.
 */

import { processData, type DataProcessor } from "./processor.js";
import { createRouter, type Route } from "./router.js";
import { createLogger, type Logger } from "./logger.js";
import { validateConfig, type Config, type ValidationResult } from "./config.js";
import {
  type User,
  type Post,
  createUser,
  createPost,
  serializeUser,
  serializePost,
} from "./models.js";
import { EventEmitter, type TypedEvents } from "./events.js";
import { Cache } from "./cache.js";
import {
  pipe,
  compose,
  debounce,
  throttle,
  retry,
  type AsyncFn,
} from "./utils.js";

interface AppEvents extends TypedEvents {
  "app:start": { timestamp: number };
  "app:stop": { timestamp: number; uptime: number };
  "request:start": { method: string; path: string };
  "request:end": { method: string; path: string; status: number; duration: number };
  "user:created": User;
  "post:published": Post;
}

const config: Config = {
  port: 3000,
  host: "127.0.0.1",
  logLevel: "info",
  cacheSize: 1000,
  cacheTtlMs: 60_000,
  retryAttempts: 3,
  retryDelayMs: 1000,
};

function main(): void {
  const validation: ValidationResult = validateConfig(config);
  if (!validation.valid) {
    console.error("Invalid config:", validation.errors);
    process.exit(1);
  }

  const logger: Logger = createLogger(config.logLevel);
  const events = new EventEmitter<AppEvents>();
  const cache = new Cache<string, unknown>(config.cacheSize, config.cacheTtlMs);

  const processor: DataProcessor = {
    transform: (data: unknown) => JSON.parse(JSON.stringify(data)),
    validate: (data: unknown) => data !== null && data !== undefined,
    serialize: (data: unknown) => JSON.stringify(data),
  };

  const routes: Route[] = [
    {
      method: "GET",
      path: "/users",
      handler: async () => {
        const user = createUser("test", "test@example.com", 25);
        return { status: 200, body: serializeUser(user) };
      },
    },
    {
      method: "POST",
      path: "/posts",
      handler: async () => {
        const post = createPost("Test Post", "Content here", "user-1");
        events.emit("post:published", post);
        return { status: 201, body: serializePost(post) };
      },
    },
    {
      method: "GET",
      path: "/health",
      handler: async () => ({
        status: 200,
        body: JSON.stringify({ ok: true, cache: cache.size }),
      }),
    },
  ];

  const router = createRouter(routes);

  const processWithRetry: AsyncFn<[unknown], unknown> = retry(
    async (data: unknown) => processData(processor, data),
    config.retryAttempts,
    config.retryDelayMs
  );

  const debouncedLog = debounce((msg: string) => logger.info(msg), 100);
  const throttledLog = throttle((msg: string) => logger.debug(msg), 1000);

  const transform = pipe(
    (x: number) => x * 2,
    (x: number) => x + 1,
    (x: number) => x.toString()
  );

  const reverseTransform = compose(
    (x: number) => x.toString(),
    (x: number) => x + 1,
    (x: number) => x * 2
  );

  events.on("app:start", ({ timestamp }) => {
    logger.info(`App started at ${new Date(timestamp).toISOString()}`);
  });

  events.on("request:end", ({ method, path, status, duration }) => {
    debouncedLog(`${method} ${path} ${status} ${duration}ms`);
  });

  logger.info(`Server configured on ${config.host}:${config.port}`);
  logger.debug(`Routes: ${router.routes.length}`);
  logger.debug(`Transform test: ${transform(5)} / ${reverseTransform(5)}`);
  throttledLog("Ready");

  void processWithRetry;

  events.emit("app:start", { timestamp: Date.now() });
}

main();
