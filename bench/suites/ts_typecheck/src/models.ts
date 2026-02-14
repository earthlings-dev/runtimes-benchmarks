/**
 * Model definitions using complex types for type-checking benchmark.
 */

import type {
  DeepPartial,
  DeepReadonly,
  Repository,
  Result,
  AsyncResult,
  Getters,
  Setters,
  EventHandlers,
  QueryBuilder,
  TreeNode,
  Schema,
} from "./types.js";

// Domain models
export interface User {
  id: string;
  email: string;
  name: string;
  age: number;
  active: boolean;
  role: "admin" | "editor" | "viewer";
  preferences: UserPreferences;
  addresses: Address[];
  createdAt: Date;
  updatedAt: Date;
}

export interface UserPreferences {
  theme: "light" | "dark" | "system";
  language: string;
  notifications: NotificationSettings;
  privacy: PrivacySettings;
}

export interface NotificationSettings {
  email: boolean;
  push: boolean;
  sms: boolean;
  frequency: "immediate" | "daily" | "weekly";
  categories: string[];
}

export interface PrivacySettings {
  profileVisible: boolean;
  showEmail: boolean;
  showActivity: boolean;
  dataRetentionDays: number;
}

export interface Address {
  street: string;
  city: string;
  state: string;
  zipCode: string;
  country: string;
  primary: boolean;
}

export interface Post {
  id: string;
  title: string;
  content: string;
  authorId: string;
  tags: string[];
  status: "draft" | "published" | "archived";
  metadata: PostMetadata;
  comments: Comment[];
  createdAt: Date;
  updatedAt: Date;
}

export interface PostMetadata {
  wordCount: number;
  readTimeMinutes: number;
  featuredImage?: string;
  seo: SEOData;
}

export interface SEOData {
  title: string;
  description: string;
  keywords: string[];
  canonicalUrl?: string;
  ogImage?: string;
}

export interface Comment {
  id: string;
  postId: string;
  authorId: string;
  content: string;
  parentId?: string;
  reactions: Record<string, number>;
  createdAt: Date;
}

// Use complex derived types
export type UserGetters = Getters<User>;
export type UserSetters = Setters<User>;
export type UserEventHandlers = EventHandlers<User>;
export type PartialUser = DeepPartial<User>;
export type ReadonlyUser = DeepReadonly<User>;
export type UserTree = TreeNode<User>;

export type PostGetters = Getters<Post>;
export type PostSetters = Setters<Post>;
export type PartialPost = DeepPartial<Post>;
export type ReadonlyPost = DeepReadonly<Post>;

// Repository implementations
export type UserRepository = Repository<User>;
export type PostRepository = Repository<Post>;
export type CommentRepository = Repository<Comment>;

// Query builders
export type UserQuery = QueryBuilder<User>;
export type PostQuery = QueryBuilder<Post>;

// Schemas
export type UserSchema = Schema<User>;
export type PostSchema = Schema<Post>;

// Complex function signatures
export function createUser(data: Omit<User, "id" | "createdAt" | "updatedAt">): AsyncResult<User> {
  const user: User = {
    ...data,
    id: crypto.randomUUID(),
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  return Promise.resolve({ success: true as const, data: user });
}

export function updateUser(
  id: string,
  update: DeepPartial<Omit<User, "id" | "createdAt">>
): AsyncResult<User> {
  void id;
  void update;
  return Promise.resolve({
    success: false as const,
    error: new Error("Not implemented"),
  });
}

export function mergeUsers(
  base: ReadonlyUser,
  override: PartialUser
): Result<User> {
  const merged = { ...base, ...override } as unknown as User;
  return { success: true as const, data: merged };
}

// Generic service pattern
export interface Service<T extends { id: string }> {
  repository: Repository<T>;
  validate(data: unknown): data is T;
  transform(data: Partial<T>): DeepPartial<T>;
  serialize(entity: T): string;
  deserialize(data: string): Result<T>;
}

export type UserService = Service<User>;
export type PostService = Service<Post>;

// Event system
export interface DomainEvent<T extends string = string, P = unknown> {
  type: T;
  payload: P;
  timestamp: Date;
  correlationId: string;
}

export type UserCreatedEvent = DomainEvent<"user.created", User>;
export type UserUpdatedEvent = DomainEvent<"user.updated", { id: string; changes: DeepPartial<User> }>;
export type UserDeletedEvent = DomainEvent<"user.deleted", { id: string }>;
export type PostPublishedEvent = DomainEvent<"post.published", Post>;

export type AllEvents =
  | UserCreatedEvent
  | UserUpdatedEvent
  | UserDeletedEvent
  | PostPublishedEvent;

export type EventHandler<E extends DomainEvent> = (event: E) => Promise<void>;

export interface EventBus {
  publish<E extends AllEvents>(event: E): Promise<void>;
  subscribe<T extends AllEvents["type"]>(
    type: T,
    handler: EventHandler<Extract<AllEvents, { type: T }>>
  ): () => void;
}
