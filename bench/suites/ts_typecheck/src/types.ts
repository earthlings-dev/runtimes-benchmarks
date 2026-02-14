/**
 * Complex type definitions for TypeScript type-checking benchmark.
 * Designed to exercise the type checker with generics, mapped types,
 * conditional types, and template literal types.
 */

// Deep nested generic types
export type DeepPartial<T> = T extends object
  ? { [P in keyof T]?: DeepPartial<T[P]> }
  : T;

export type DeepReadonly<T> = T extends object
  ? { readonly [P in keyof T]: DeepReadonly<T[P]> }
  : T;

export type DeepRequired<T> = T extends object
  ? { [P in keyof T]-?: DeepRequired<T[P]> }
  : T;

// Conditional type chains
export type TypeName<T> = T extends string
  ? "string"
  : T extends number
    ? "number"
    : T extends boolean
      ? "boolean"
      : T extends undefined
        ? "undefined"
        : T extends Function
          ? "function"
          : T extends Array<infer U>
            ? ["array", TypeName<U>]
            : "object";

// Template literal types
export type HTTPMethod = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
export type APIVersion = "v1" | "v2" | "v3";
export type Resource =
  | "users"
  | "posts"
  | "comments"
  | "tags"
  | "categories"
  | "media"
  | "settings";
export type APIEndpoint = `/${APIVersion}/${Resource}`;
export type FullRoute = `${HTTPMethod} ${APIEndpoint}`;

// Recursive types
export interface TreeNode<T> {
  value: T;
  children: TreeNode<T>[];
  parent?: TreeNode<T>;
  metadata: Record<string, unknown>;
}

export type FlattenTree<T> = T extends TreeNode<infer V>
  ? V | FlattenTree<TreeNode<V>>
  : never;

// Mapped types with complex transformations
export type Getters<T> = {
  [K in keyof T as `get${Capitalize<string & K>}`]: () => T[K];
};

export type Setters<T> = {
  [K in keyof T as `set${Capitalize<string & K>}`]: (value: T[K]) => void;
};

export type EventHandlers<T> = {
  [K in keyof T as `on${Capitalize<string & K>}Change`]: (
    oldValue: T[K],
    newValue: T[K]
  ) => void;
};

// Union discrimination
export type Result<T, E = Error> =
  | { success: true; data: T; error?: never }
  | { success: false; data?: never; error: E };

export type AsyncResult<T, E = Error> = Promise<Result<T, E>>;

// Complex generic constraints
export interface Repository<
  T extends { id: string | number },
  C extends Partial<Omit<T, "id">> = Partial<Omit<T, "id">>,
  U extends Partial<T> = Partial<T>,
> {
  findById(id: T["id"]): AsyncResult<T>;
  findMany(filter: Partial<T>): AsyncResult<T[]>;
  create(data: C): AsyncResult<T>;
  update(id: T["id"], data: U): AsyncResult<T>;
  delete(id: T["id"]): AsyncResult<void>;
  count(filter?: Partial<T>): AsyncResult<number>;
}

// Tuple manipulation
export type Head<T extends readonly unknown[]> = T extends readonly [
  infer H,
  ...unknown[],
]
  ? H
  : never;

export type Tail<T extends readonly unknown[]> = T extends readonly [
  unknown,
  ...infer R,
]
  ? R
  : never;

export type Last<T extends readonly unknown[]> = T extends readonly [
  ...unknown[],
  infer L,
]
  ? L
  : never;

export type Reverse<T extends readonly unknown[]> = T extends readonly [
  infer H,
  ...infer R,
]
  ? [...Reverse<R>, H]
  : [];

// String manipulation types
export type CamelCase<S extends string> =
  S extends `${infer P1}_${infer P2}${infer P3}`
    ? `${Lowercase<P1>}${Uppercase<P2>}${CamelCase<P3>}`
    : Lowercase<S>;

export type SnakeCase<S extends string> =
  S extends `${infer T}${infer U}`
    ? U extends Uncapitalize<U>
      ? `${Lowercase<T>}${SnakeCase<U>}`
      : `${Lowercase<T>}_${SnakeCase<U>}`
    : S;

// Builder pattern types
export interface QueryBuilder<T, Selected extends keyof T = never> {
  select<K extends keyof T>(
    ...keys: K[]
  ): QueryBuilder<T, Selected | K>;
  where(condition: Partial<T>): QueryBuilder<T, Selected>;
  orderBy(key: keyof T, direction: "asc" | "desc"): QueryBuilder<T, Selected>;
  limit(n: number): QueryBuilder<T, Selected>;
  offset(n: number): QueryBuilder<T, Selected>;
  execute(): Promise<
    [Selected] extends [never] ? T[] : Pick<T, Selected>[]
  >;
}

// Middleware / plugin types
export type Middleware<Context, NextContext = Context> = (
  ctx: Context,
  next: (ctx: NextContext) => Promise<void>
) => Promise<void>;

export type PluginAPI<Config extends Record<string, unknown>> = {
  [K in keyof Config]: Config[K] extends (...args: infer A) => infer R
    ? (...args: A) => R
    : Config[K];
};

// State machine types
export type StateMachine<
  States extends string,
  Events extends string,
  Transitions extends Record<States, Partial<Record<Events, States>>>,
> = {
  current: States;
  transition<E extends Events>(
    event: E
  ): Transitions[StateMachine<States, Events, Transitions>["current"]] extends Record<
    E,
    infer Next
  >
    ? Next extends States
      ? StateMachine<States, Events, Transitions> & { current: Next }
      : never
    : never;
};

// Validation schema types
export type SchemaType =
  | "string"
  | "number"
  | "boolean"
  | "object"
  | "array"
  | "null";

export interface Schema<T = unknown> {
  type: SchemaType;
  required?: boolean;
  default?: T;
  validate?: (value: unknown) => value is T;
  transform?: (value: unknown) => T;
  properties?: T extends object ? { [K in keyof T]: Schema<T[K]> } : never;
  items?: T extends Array<infer U> ? Schema<U> : never;
}

export type InferSchema<S extends Schema> = S extends Schema<infer T>
  ? T
  : never;
