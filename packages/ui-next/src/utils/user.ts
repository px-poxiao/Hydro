export interface RoleAwareUser {
  role?: string;
  [key: string]: any;
}

export function isRootUser(user?: RoleAwareUser | null): boolean {
  return user?.role === 'root';
}

/** Extra class for links/usernames that should be highlighted as root. */
export function rootUserClass(user?: RoleAwareUser | null): string {
  return isRootUser(user) ? ' hx-user-root' : '';
}
