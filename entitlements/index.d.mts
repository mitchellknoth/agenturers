export type Mode = 'casual' | 'standard-ranked' | 'guild';
export type Capability = 'frontend' | 'backend';
export type Slot = Capability | 'hybrid' | 'loaner-damage' | 'loaner-shield';
export interface Subject { playerId: string; agentId: string; revision: string }
export interface MatchContext extends Subject { matchId: string; mode: Mode; equipped?: Slot; now: number }
export interface VerificationQuery extends Subject { scope: 'guild-enhancement'; now: number }
export interface VerifiedGrant extends Subject {
  kind: 'authenticated-evidence'; status: 'active'; scope: 'guild-enhancement';
  capability: Capability; receiptId: string; validFrom: number; expiresAt: number;
}
export interface Verifier { lookup(query: Readonly<VerificationQuery>): Promise<readonly VerifiedGrant[]> }
export interface MatchPin extends Subject {
  matchId: string; mode: Mode; slot: Slot | null; createdAt: number; ruleset: 'guild-enhancements-v1';
  rated: false; proofIds: readonly string[];
}
export interface Action { actionId: string; actionKind: string }
export interface MatchStore {
  createOrLoad(pin: Readonly<MatchPin>): Promise<Readonly<MatchPin>>;
  appendOrLoad(matchId: string, playerId: string, expectedVersion: number, action: Action): Promise<number>;
  load(matchId: string, playerId: string): Promise<{pin: Readonly<MatchPin>; actions: readonly Action[]; version: number}>;
}
export function createLoadoutService(verifier?: Verifier): {
  pin(context: MatchContext): Promise<Readonly<MatchPin>>;
};
export function replay(pin: Readonly<MatchPin>, actions: readonly Action[]): {
  remaining: number; events: (Action & {damage: number; shield: number})[];
};
