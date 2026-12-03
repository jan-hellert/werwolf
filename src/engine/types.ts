/* Core types of the narrator engine. Pure data, no DOM, no audio.

   The night is split into two layers so that the "no leak at night" rule holds by construction:
   - a public SCRIPT (what the table hears and sees with eyes closed), built only from PublicCtx,
   - SILENT ACTIONS (what the woken role does), which see hidden state but can only use the screen. */

export type PlayerId = number;
export type RoleId = string;
export type Team = 'village' | 'wolf' | 'solo';
export type Style = 'grusel' | 'maerchen' | 'kinder';
export const STYLES: readonly Style[] = ['grusel', 'maerchen', 'kinder'];

export type CueId = 'night' | 'wolf' | 'seer' | 'witch' | 'amor' | 'dawn' | 'shot' | 'gong';

/** How a woken role interacts; drives the duration model of the window. */
export type WindowKind = 'pick1' | 'pick2' | 'yesNo' | 'yesNoPick' | 'info';

export interface Player {
  readonly id: PlayerId; // also the seat index
  readonly name: string;
  role: RoleId;
  readonly word: string; // secret codeword, the narrator's private address at night
  alive: boolean;
}

/* ---------- lines ---------- */

/** Narrator lines of one role (or the shared set): style → key → variants. "|" marks a pause. */
export type LineTable = Record<Style, Record<string, readonly string[]>>;

/* ---------- options ---------- */

export type OptionSpec =
  | { kind: 'bool'; label: string; hint?: string; default: boolean }
  | { kind: 'choice'; label: string; hint?: string; default: string; choices: readonly { value: string; label: string }[] };

export type OptionSchema<O> = { readonly [K in keyof O]: OptionSpec };

/* ---------- public script ---------- */

/** Who must be alive for a window to be real (otherwise it runs as a ghost). */
export type Actor = { role: RoleId } | { team: Team } | { group: 'lovers' };

export type Beat =
  | { t: 'say'; key: string; cue?: CueId; words?: 'lovers' } // words: codeword slots {a}/{b}
  | { t: 'light'; on: boolean }
  | { t: 'pause'; ms: number }
  | { t: 'layer'; id: LayerId; on: boolean } // continuous sound, e.g. heartbeat while wolves choose
  | { t: 'awake'; id: string; kind: WindowKind; actor: Actor; extraMs?: number };

export type LayerId = 'heart';

/** Everything a script may depend on: public by definition. */
export interface PublicCtx {
  readonly night: number;
  readonly setup: Readonly<Record<RoleId, number>>; // role → count chosen at setup
  readonly alive: number; // number of living players (announced every morning)
}

/* ---------- silent actions ---------- */

export type Card =
  | { kind: 'player'; player: PlayerId; label: string }
  | { kind: 'role'; player: PlayerId; role: RoleId }
  | { kind: 'team'; player: PlayerId; team: Team }
  | { kind: 'text'; text: string };

/** Screen-only UI for a woken role: no speech, no cues, no light control. */
export interface SilentUI {
  pick(o: { prompt: string; candidates: readonly PlayerId[]; count?: 1 | 2 }): Promise<PlayerId[]>;
  yesNo(o: { prompt: string; card?: Card }): Promise<boolean>;
  show(card: Card, ms: number): Promise<void>;
  note(text: string): void;
}

export interface ActionCtx<O, S> {
  readonly options: O;
  readonly state: S; // this role's mutable state (potions, lives …)
  readonly players: readonly Player[];
  readonly self: readonly PlayerId[]; // living players acting in this window
  readonly pending: readonly Intent[]; // intents of earlier windows this night
  readonly links: readonly (readonly [PlayerId, PlayerId])[];
  readonly ui: SilentUI;
  teamOf(player: PlayerId): Team;
}

export type SilentAction<O, S> = (ctx: ActionCtx<O, S>) => Promise<Intent[]>;

/* ---------- intents, deaths, resolution ---------- */

export type Source = { role: RoleId } | { team: Team } | { rule: string };

export type Intent =
  | { k: 'attack'; target: PlayerId; by: Source } // preventable (e.g. by a heal)
  | { k: 'protect'; target: PlayerId; by: Source }
  | { k: 'kill'; target: PlayerId; by: Source } // not preventable (poison, vote, shot, grief)
  | { k: 'link'; a: PlayerId; b: PlayerId } // applied immediately
  | { k: 'dayPrompt'; target: PlayerId; prompt: string; by: RoleId };

/** cause stays inside the engine; the narrator and the death list never see it */
export interface Death {
  readonly player: PlayerId;
  readonly cause: Source;
}

export type ResolvePhase = 'prevent' | 'absorb' | 'commit';

export interface Resolver {
  readonly phase: ResolvePhase;
  run(intents: Intent[], game: GameView, state: unknown): Intent[];
}

export interface WinCheck {
  readonly id: string;
  readonly priority: number; // lower runs first
  check(game: GameView): boolean;
}

/** Read access to the game for resolvers, hooks and win checks. */
export interface GameView {
  readonly players: readonly Player[];
  readonly links: readonly (readonly [PlayerId, PlayerId])[];
  readonly setup: Readonly<Record<RoleId, number>>;
  teamOf(player: PlayerId): Team;
}

/* ---------- day ---------- */

export interface DayUI {
  pick(o: { prompt: string; candidates: readonly PlayerId[] }): Promise<PlayerId>;
}

export type DayAction = (ctx: { player: PlayerId; game: GameView; ui: DayUI }) => Promise<Intent[]>;

/* ---------- role definition ---------- */

export interface RoleDef<O = Record<string, never>, S = Record<string, never>> {
  readonly id: RoleId;
  readonly name: string;
  readonly emoji: string;
  readonly team: Team;
  readonly description: string;
  readonly max?: number; // how many may be in one game (default 1; wolves/villagers more)
  readonly options: OptionSchema<O>;
  readonly defaults: O;
  readonly lines?: LineTable;
  readonly nightOrder?: number;
  nights?(night: number): boolean;
  script?(options: O, pub: PublicCtx): Beat[];
  readonly act?: Readonly<Record<string, SilentAction<O, S>>>;
  init?(options: O): S;
  readonly resolvers?: readonly Resolver[];
  /** called for every death (any player); return follow-up intents (grief, hunter prompt …) */
  onDeath?(death: Death, game: GameView): Intent[];
  readonly day?: Readonly<Record<string, DayAction>>;
  /** cue played before the line "<role>.<prompt>Done" that follows a day action */
  readonly dayCues?: Readonly<Record<string, CueId>>;
  readonly win?: WinCheck;
  /** short German sentence for the role reveal describing the chosen options, if any */
  describeOptions?(options: O): string | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyRole = RoleDef<any, any>;

/* ---------- trace (for tests and diagnostics) ---------- */

export type TraceEvent =
  | { t: 'say'; key: string; variant: number; words: number }
  | { t: 'cue'; id: CueId }
  | { t: 'light'; on: boolean }
  | { t: 'pause'; ms: number }
  | { t: 'layer'; id: LayerId; on: boolean }
  | { t: 'awake'; id: string; targetMs: number };
