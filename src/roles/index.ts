/* Built-in roles. A new role is one file plus one line here. */
import { registerRole } from '../engine/registry';
import type { AnyRole } from '../engine/types';
import { cupid } from './cupid';
import { hunter } from './hunter';
import { seer } from './seer';
import { villager } from './villager';
import { witch } from './witch';
import { wolf } from './wolf';

export const BUILTIN_ROLES: readonly AnyRole[] = [wolf, seer, witch, hunter, cupid, villager];

for (const r of BUILTIN_ROLES) registerRole(r);
