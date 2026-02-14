import type { LogLevel } from "./logger.js";

export interface Config {
  port: number;
  host: string;
  logLevel: LogLevel;
  cacheSize: number;
  cacheTtlMs: number;
  retryAttempts: number;
  retryDelayMs: number;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateConfig(config: Partial<Config>): ValidationResult {
  const errors: string[] = [];

  if (config.port !== undefined && (config.port < 1 || config.port > 65535)) {
    errors.push(`Invalid port: ${config.port}`);
  }

  if (config.host !== undefined && config.host.length === 0) {
    errors.push("Host cannot be empty");
  }

  if (
    config.logLevel !== undefined &&
    !["debug", "info", "warn", "error"].includes(config.logLevel)
  ) {
    errors.push(`Invalid log level: ${config.logLevel}`);
  }

  if (config.cacheSize !== undefined && config.cacheSize < 0) {
    errors.push(`Invalid cache size: ${config.cacheSize}`);
  }

  if (config.cacheTtlMs !== undefined && config.cacheTtlMs < 0) {
    errors.push(`Invalid cache TTL: ${config.cacheTtlMs}`);
  }

  if (config.retryAttempts !== undefined && config.retryAttempts < 0) {
    errors.push(`Invalid retry attempts: ${config.retryAttempts}`);
  }

  return { valid: errors.length === 0, errors };
}

export function mergeConfig(
  base: Config,
  overrides: Partial<Config>
): Config {
  return { ...base, ...overrides };
}

export function loadConfigFromEnv(): Partial<Config> {
  return {
    port: process.env.PORT ? parseInt(process.env.PORT, 10) : undefined,
    host: process.env.HOST,
    logLevel: process.env.LOG_LEVEL as LogLevel | undefined,
  };
}
