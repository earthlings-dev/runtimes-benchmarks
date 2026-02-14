/**
 * Request handler types for type-checking benchmark.
 * Exercises complex generic inference and mapped types.
 */

import type {
  Result,
  AsyncResult,
  Middleware,
  HTTPMethod,
  APIVersion,
} from "./types.js";
import type {
  User,
  Post,
  Comment,
  AllEvents,
  EventBus,
  UserRepository,
  PostRepository,
  CommentRepository,
} from "./models.js";

// Request/Response types
export interface RequestContext {
  method: HTTPMethod;
  path: string;
  params: Record<string, string>;
  query: Record<string, string | string[]>;
  headers: Record<string, string>;
  body?: unknown;
  user?: User;
  requestId: string;
  startTime: number;
}

export interface ResponseContext {
  status: number;
  headers: Record<string, string>;
  body: unknown;
  duration: number;
}

// Route handler type
export type RouteHandler<
  Params extends Record<string, string> = Record<string, string>,
  Body = unknown,
  Response = unknown,
> = (
  ctx: RequestContext & { params: Params; body: Body }
) => AsyncResult<Response>;

// Controller pattern
export interface Controller<T extends { id: string }> {
  list: RouteHandler<Record<string, never>, never, T[]>;
  getById: RouteHandler<{ id: string }, never, T>;
  create: RouteHandler<Record<string, never>, Omit<T, "id">, T>;
  update: RouteHandler<{ id: string }, Partial<T>, T>;
  delete: RouteHandler<{ id: string }, never, void>;
}

// Specific controllers
export type UserController = Controller<User>;
export type PostController = Controller<Post>;
export type CommentController = Controller<Comment>;

// Middleware stack
export type AuthMiddleware = Middleware<RequestContext, RequestContext & { user: User }>;
export type LoggingMiddleware = Middleware<RequestContext>;
export type RateLimitMiddleware = Middleware<RequestContext>;
export type CorsMiddleware = Middleware<RequestContext>;
export type CompressionMiddleware = Middleware<ResponseContext>;

// Route definition
export interface RouteDefinition<
  M extends HTTPMethod = HTTPMethod,
  P extends string = string,
> {
  method: M;
  path: P;
  handler: RouteHandler;
  middleware?: Middleware<RequestContext>[];
  auth?: boolean;
  rateLimit?: { windowMs: number; maxRequests: number };
  version?: APIVersion;
}

// Router
export interface Router {
  routes: RouteDefinition[];
  add<M extends HTTPMethod>(
    method: M,
    path: string,
    handler: RouteHandler,
    options?: Partial<Omit<RouteDefinition<M>, "method" | "path" | "handler">>
  ): Router;
  group(prefix: string, cb: (router: Router) => void): Router;
  use(...middleware: Middleware<RequestContext>[]): Router;
  match(method: HTTPMethod, path: string): RouteDefinition | undefined;
}

// Application context with dependency injection
export interface AppContext {
  repositories: {
    users: UserRepository;
    posts: PostRepository;
    comments: CommentRepository;
  };
  eventBus: EventBus;
  config: AppConfig;
  logger: Logger;
}

export interface AppConfig {
  port: number;
  host: string;
  env: "development" | "production" | "test";
  database: DatabaseConfig;
  auth: AuthConfig;
  rateLimit: RateLimitConfig;
  cors: CorsConfig;
}

export interface DatabaseConfig {
  host: string;
  port: number;
  name: string;
  user: string;
  password: string;
  pool: { min: number; max: number; idleTimeout: number };
  ssl: boolean;
}

export interface AuthConfig {
  jwtSecret: string;
  tokenExpiry: number;
  refreshTokenExpiry: number;
  bcryptRounds: number;
}

export interface RateLimitConfig {
  windowMs: number;
  maxRequests: number;
  skipPaths: string[];
}

export interface CorsConfig {
  origins: string[];
  methods: HTTPMethod[];
  allowHeaders: string[];
  exposeHeaders: string[];
  credentials: boolean;
  maxAge: number;
}

export interface Logger {
  debug(message: string, meta?: Record<string, unknown>): void;
  info(message: string, meta?: Record<string, unknown>): void;
  warn(message: string, meta?: Record<string, unknown>): void;
  error(message: string, error?: Error, meta?: Record<string, unknown>): void;
}

// Pagination
export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export type PaginatedUserResult = PaginatedResult<User>;
export type PaginatedPostResult = PaginatedResult<Post>;

// Error types
export class AppError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly statusCode: number,
    public readonly details?: Record<string, unknown>
  ) {
    super(message);
    this.name = "AppError";
  }
}

export class NotFoundError extends AppError {
  constructor(resource: string, id: string) {
    super(`${resource} with id ${id} not found`, "NOT_FOUND", 404, {
      resource,
      id,
    });
    this.name = "NotFoundError";
  }
}

export class ValidationError extends AppError {
  constructor(
    public readonly errors: Array<{
      field: string;
      message: string;
      value?: unknown;
    }>
  ) {
    super("Validation failed", "VALIDATION_ERROR", 400, { errors });
    this.name = "ValidationError";
  }
}

// Application setup
export function createApp(config: AppConfig): {
  router: Router;
  context: AppContext;
  start: () => Promise<void>;
  stop: () => Promise<void>;
  onEvent: <T extends AllEvents["type"]>(
    type: T,
    handler: (event: Extract<AllEvents, { type: T }>) => Promise<void>
  ) => void;
} {
  void config;
  throw new Error("Not implemented - type checking only");
}

// Utility types for API responses
export type APIResponse<T> = Result<T, AppError>;
export type APIListResponse<T> = Result<PaginatedResult<T>, AppError>;
