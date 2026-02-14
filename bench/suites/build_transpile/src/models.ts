export interface User {
  id: string;
  name: string;
  email: string;
  age: number;
  createdAt: string;
}

export interface Post {
  id: string;
  title: string;
  content: string;
  authorId: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export function createUser(
  name: string,
  email: string,
  age: number
): User {
  return {
    id: crypto.randomUUID(),
    name,
    email,
    age,
    createdAt: new Date().toISOString(),
  };
}

export function createPost(
  title: string,
  content: string,
  authorId: string
): Post {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    title,
    content,
    authorId,
    tags: [],
    createdAt: now,
    updatedAt: now,
  };
}

export function serializeUser(user: User): string {
  return JSON.stringify(user);
}

export function serializePost(post: Post): string {
  return JSON.stringify(post);
}

export function deserializeUser(data: string): User {
  return JSON.parse(data) as User;
}

export function deserializePost(data: string): Post {
  return JSON.parse(data) as Post;
}
