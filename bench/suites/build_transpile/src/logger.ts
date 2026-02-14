export type LogLevel = "debug" | "info" | "warn" | "error";

export interface Logger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, error?: Error, meta?: Record<string, unknown>): void;
  child(context: Record<string, unknown>): Logger;
}

const LEVEL_PRIORITY: Record<LogLevel, number> = {
  debug: 0,
  info: 1,
  warn: 2,
  error: 3,
};

export function createLogger(
  level: LogLevel = "info",
  context: Record<string, unknown> = {}
): Logger {
  const minPriority = LEVEL_PRIORITY[level];

  function shouldLog(msgLevel: LogLevel): boolean {
    return LEVEL_PRIORITY[msgLevel] >= minPriority;
  }

  function formatMessage(
    msgLevel: LogLevel,
    message: string,
    meta?: Record<string, unknown>
  ): string {
    const entry = {
      level: msgLevel,
      message,
      timestamp: new Date().toISOString(),
      ...context,
      ...meta,
    };
    return JSON.stringify(entry);
  }

  return {
    debug(message: string, meta?: Record<string, unknown>): void {
      if (shouldLog("debug")) {
        console.debug(formatMessage("debug", message, meta));
      }
    },
    info(message: string, meta?: Record<string, unknown>): void {
      if (shouldLog("info")) {
        console.info(formatMessage("info", message, meta));
      }
    },
    warn(message: string, meta?: Record<string, unknown>): void {
      if (shouldLog("warn")) {
        console.warn(formatMessage("warn", message, meta));
      }
    },
    error(
      message: string,
      error?: Error,
      meta?: Record<string, unknown>
    ): void {
      if (shouldLog("error")) {
        console.error(
          formatMessage("error", message, {
            ...meta,
            error: error
              ? { name: error.name, message: error.message, stack: error.stack }
              : undefined,
          })
        );
      }
    },
    child(childContext: Record<string, unknown>): Logger {
      return createLogger(level, { ...context, ...childContext });
    },
  };
}
