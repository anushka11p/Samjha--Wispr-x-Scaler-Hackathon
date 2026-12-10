// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function stats(all: any[], includeSamples?: boolean, extra?: { support?: any[]; tally?: any; sampleTally?: any; overrides?: any[] }): any
export const SUPPORT_REASONS: string[]
export const ARCHETYPES: string[]
/** no count is shown for a group smaller than this */
export const MIN_COHORT: number
export const COVER_FACTS: string[]
export const RULES: string[]
export const REVIEWS: string[]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeSupport(b: any, now?: number): any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function addSupport(list: any[], e: any): any[]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function addTally(t: any, item: any): any
export const VOICES: string[]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizeSession(s: any): any
export function refreshSamples(list: any[]): any[]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function upsertSession(list: any[], entry: any): any[]
export const CHECK: Record<string, "recall" | "meaning">
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function expired(list: any[], days: number, now?: number): any[]
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function cleanChecks(c: any): any
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function flagsOf(s: any): string[]
export const server: import("node:http").Server
