export interface Route {
  method: "GET" | "POST" | "PUT" | "DELETE" | "PATCH";
  path: string;
  handler: (req: RouteRequest) => Promise<RouteResponse>;
  middleware?: RouteMiddleware[];
}

export interface RouteRequest {
  method: string;
  path: string;
  params: Record<string, string>;
  query: Record<string, string>;
  headers: Record<string, string>;
  body?: unknown;
}

export interface RouteResponse {
  status: number;
  headers?: Record<string, string>;
  body: string;
}

export type RouteMiddleware = (
  req: RouteRequest,
  next: () => Promise<RouteResponse>
) => Promise<RouteResponse>;

export interface Router {
  routes: Route[];
  match(method: string, path: string): Route | undefined;
  add(route: Route): void;
}

export function createRouter(initialRoutes: Route[] = []): Router {
  const routes: Route[] = [...initialRoutes];

  return {
    routes,
    match(method: string, path: string): Route | undefined {
      return routes.find(
        (r) =>
          r.method === method.toUpperCase() &&
          matchPath(r.path, path)
      );
    },
    add(route: Route): void {
      routes.push(route);
    },
  };
}

function matchPath(pattern: string, path: string): boolean {
  if (pattern === path) return true;

  const patternParts = pattern.split("/");
  const pathParts = path.split("/");

  if (patternParts.length !== pathParts.length) return false;

  return patternParts.every(
    (part, i) => part.startsWith(":") || part === pathParts[i]
  );
}

export function extractParams(
  pattern: string,
  path: string
): Record<string, string> {
  const params: Record<string, string> = {};
  const patternParts = pattern.split("/");
  const pathParts = path.split("/");

  patternParts.forEach((part, i) => {
    if (part.startsWith(":")) {
      params[part.slice(1)] = pathParts[i] ?? "";
    }
  });

  return params;
}
