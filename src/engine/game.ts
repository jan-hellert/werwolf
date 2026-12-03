/* Game state and rules: dealing, the public night script, resolution of intents, win checks.
   No role is special-cased here; roles plug in via scripts, actions, resolvers, hooks and checks. */
import { fillLine, lineIndex, VariantPicker, variants, type LineIndex } from './lines';
import { allRoles, getRole } from './registry';
import { stream, type Rng } from './rng';
import { DurationModel, memoryStore } from './timing';
import type {
  Actor, AnyRole, Beat, Death, GameView, Intent, Player, PlayerId, PublicCtx, Resolver, RoleId, Style, Team, WinCheck,
} from './types';
import { CODEWORDS } from './words';

export interface Setup {
  readonly roles: Readonly<Record<RoleId, number>>; // special roles and their counts; villagers fill up
  readonly options: Readonly<Record<RoleId, object>>;
}

export interface Line {
  readonly key: string;
  readonly variant: number;
  readonly text: string; // with codewords filled in, "|" pauses kept
  readonly words: readonly string[];
}

export const FILLER_ROLE = 'villager';
export const MIN_PLAYERS = 5;

/** German error message for the setup screen, or null if the setup can be played. */
export function validateSetup(names: readonly string[], setup: Setup): string | null {
  const n = names.length;
  const special = Object.entries(setup.roles).reduce((sum, [, c]) => sum + c, 0);
  const wolves = Object.entries(setup.roles).filter(([id]) => getRole(id).team === 'wolf').reduce((s, [, c]) => s + c, 0);
  if (n < MIN_PLAYERS) return `Ihr braucht mindestens ${MIN_PLAYERS} Spieler.`;
  if (n > CODEWORDS.length) return `Höchstens ${CODEWORDS.length} Spieler.`;
  if (wolves < 1) return 'Ohne Werwolf gibt es kein Spiel.';
  if (special > n) return 'Zu viele Rollen für so wenige Spieler – nehmt eine Rolle raus.';
  if (wolves * 2 >= n) return 'Zu viele Werwölfe – die hätten sofort gewonnen.';

  return null;
}

/* Built-in rules that are not tied to one role. Roles add their own (e.g. protect beats attack is a
   general rule; the elder's extra life would be a role resolver). */
const BUILTIN_RESOLVERS: Resolver[] = [
  {
    phase: 'prevent',
    run: intents => {
      const protectedIds = new Set(intents.filter(i => i.k === 'protect').map(i => i.target));

      return intents.filter(i => !(i.k === 'attack' && protectedIds.has(i.target)));
    },
  },
];

const BUILTIN_WINS: WinCheck[] = [
  { id: 'none', priority: 20, check: g => g.players.every(p => !p.alive) },
  { id: 'village', priority: 30, check: g => !g.players.some(p => p.alive && g.teamOf(p.id) === 'wolf') },
  {
    id: 'wolf',
    priority: 40,
    check: g => {
      const alive = g.players.filter(p => p.alive);
      const wolves = alive.filter(p => g.teamOf(p.id) === 'wolf').length;

      return wolves >= alive.length - wolves;
    },
  },
];

export class Game {
  readonly players: Player[];
  readonly links: [PlayerId, PlayerId][] = [];
  readonly roleState: Record<RoleId, unknown> = {};
  readonly timing: DurationModel;
  night = 0;
  /** intents of the current night, in window order */
  pending: Intent[] = [];
  /** prompts to run at day (e.g. the hunter's last shot) */
  dayPrompts: Extract<Intent, { k: 'dayPrompt' }>[] = [];

  readonly rngTiming: Rng;
  readonly rngGhost: Rng;
  private readonly picker: VariantPicker;
  private readonly lines: LineIndex;

  constructor(names: readonly string[], readonly setup: Setup, readonly style: Style, readonly seed: number, timing?: DurationModel) {
    const deal = stream(seed, 'deal');
    const roles: RoleId[] = [];
    for (const [id, count] of Object.entries(setup.roles)) for (let i = 0; i < count; i++) roles.push(id);
    while (roles.length < names.length) roles.push(FILLER_ROLE);
    const dealt = deal.shuffle(roles), words = deal.shuffle(CODEWORDS);
    this.players = names.map((name, id) => ({ id, name, role: dealt[id]!, word: words[id]!, alive: true }));
    for (const r of this.activeRoles()) if (r.init) this.roleState[r.id] = r.init(this.options(r.id));
    this.rngTiming = stream(seed, 'timing');
    this.rngGhost = stream(seed, 'ghost');
    this.picker = new VariantPicker(stream(seed, 'lines'));
    this.lines = lineIndex();
    this.timing = timing ?? new DurationModel(memoryStore());
  }

  /* ---------- roles and options ---------- */

  /** roles present in this game (from the setup, never from who currently holds them) */
  activeRoles(): AnyRole[] {
    const ids = new Set<RoleId>([...Object.keys(this.setup.roles).filter(id => (this.setup.roles[id] ?? 0) > 0), FILLER_ROLE]);

    return allRoles().filter(r => ids.has(r.id));
  }

  options<O = object>(roleId: RoleId): O {
    return { ...getRole(roleId).defaults, ...(this.setup.options[roleId] ?? {}) } as O;
  }

  teamOf(player: PlayerId): Team {
    return getRole(this.players[player]!.role).team;
  }

  view(): GameView {
    return { players: this.players, links: this.links, setup: this.setup.roles, teamOf: id => this.teamOf(id) };
  }

  publicCtx(): PublicCtx {
    return { night: this.night, setup: this.setup.roles, alive: this.players.filter(p => p.alive).length };
  }

  /* ---------- lines ---------- */

  line(key: string, words: readonly string[] = []): Line {
    const v = variants(this.lines, this.style, key);
    const variant = this.picker.pick(key, v.length);

    return { key, variant, text: fillLine(v[variant]!, words), words };
  }

  /** Codewords of the lovers; if there are none (cupid never acted), two unused words so the line
      sounds the same and wakes nobody. */
  loverWords(): string[] {
    const link = this.links[0];
    if (link) return link.map(id => this.players[id]!.word);
    const used = new Set(this.players.map(p => p.word));
    const free = CODEWORDS.filter(w => !used.has(w));

    // ghost stream: this draw only happens on one hidden path and must not shift public draws
    return this.rngGhost.shuffle(free.length >= 2 ? free : CODEWORDS).slice(0, 2);
  }

  /* ---------- night ---------- */

  /** Starts the next night and returns its public script. Built from public data only. */
  startNight(): Beat[] {
    this.night++;
    this.pending = [];
    this.timing.freeze();
    const pub = this.publicCtx();
    const beats: Beat[] = [{ t: 'say', key: 'common.nightFall', cue: 'night' }, { t: 'pause', ms: 2500 }];
    const order = this.activeRoles()
      .filter(r => r.script && (r.nights ? r.nights(this.night) : true))
      .sort((a, b) => (a.nightOrder ?? 99) - (b.nightOrder ?? 99));
    for (const r of order) beats.push(...r.script!(this.options(r.id), pub));

    return beats;
  }

  /** living players who act in a window for this actor */
  actorPlayers(actor: Actor): PlayerId[] {
    const alive = this.players.filter(p => p.alive);
    if ('role' in actor) return alive.filter(p => p.role === actor.role).map(p => p.id);
    if ('team' in actor) return alive.filter(p => this.teamOf(p.id) === actor.team).map(p => p.id);
    const link = this.links[0];

    return link && link.every(id => this.players[id]!.alive) ? [...link] : [];
  }

  /** Records intents of a window; links apply immediately (later windows may depend on them). */
  addIntents(intents: readonly Intent[]): void {
    for (const i of intents) {
      if (i.k === 'link') this.links.push([i.a, i.b]);
      else this.pending.push(i);
    }
  }

  /** Resolves the night's intents into deaths (sorted by seat, so the order never hints at causes). */
  resolveNight(): Death[] {
    const deaths = this.resolve(this.pending);
    this.pending = [];

    return deaths;
  }

  /* ---------- day ---------- */

  /** A day kill (vote, shot): not preventable, then the same death hooks as at night. */
  resolveDay(intents: readonly Intent[]): Death[] {
    return this.resolve(intents);
  }

  winner(): string | null {
    const checks = [...BUILTIN_WINS, ...this.activeRoles().flatMap(r => (r.win ? [r.win] : []))].sort((a, b) => a.priority - b.priority);
    const view = this.view();

    return checks.find(c => c.check(view))?.id ?? null;
  }

  /* ---------- resolution ---------- */

  private resolve(input: readonly Intent[]): Death[] {
    const view = this.view();
    const roles = this.activeRoles();
    let intents = [...input];
    for (const phase of ['prevent', 'absorb', 'commit'] as const) {
      const resolvers = [
        ...(phase === 'prevent' ? BUILTIN_RESOLVERS.map(r => ({ r, state: undefined as unknown })) : []),
        ...roles.flatMap(role => (role.resolvers ?? []).map(r => ({ r, state: this.roleState[role.id] }))),
      ].filter(({ r }) => r.phase === phase);
      for (const { r, state } of resolvers) intents = r.run(intents, view, state);
    }
    this.dayPrompts.push(...intents.filter((i): i is Extract<Intent, { k: 'dayPrompt' }> => i.k === 'dayPrompt'));

    const deaths: Death[] = [];
    const queue = intents.filter(i => i.k === 'attack' || i.k === 'kill') as Extract<Intent, { k: 'attack' | 'kill' }>[];
    while (queue.length) {
      const i = queue.shift()!;
      const p = this.players[i.target];
      if (!p || !p.alive) continue;
      p.alive = false;
      const death: Death = { player: p.id, cause: i.by };
      deaths.push(death);
      for (const r of roles) {
        for (const f of r.onDeath?.(death, this.view()) ?? []) {
          if (f.k === 'kill' || f.k === 'attack') queue.push(f);
          else if (f.k === 'dayPrompt') this.dayPrompts.push(f);
        }
      }
    }

    return deaths.sort((a, b) => a.player - b.player);
  }
}
