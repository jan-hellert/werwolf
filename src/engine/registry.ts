/* Role registry. Built-in roles register themselves in src/roles/index.ts; tests (and later
   expansions) can register further roles at runtime without touching the engine. */
import type { AnyRole, RoleId } from './types';

const roles = new Map<RoleId, AnyRole>();

export function registerRole(role: AnyRole): void {
  roles.set(role.id, role);
}

export function unregisterRole(id: RoleId): void {
  roles.delete(id);
}

export function getRole(id: RoleId): AnyRole {
  const r = roles.get(id);
  if (!r) throw new Error(`unknown role "${id}"`);

  return r;
}

export function allRoles(): AnyRole[] {
  return [...roles.values()];
}
