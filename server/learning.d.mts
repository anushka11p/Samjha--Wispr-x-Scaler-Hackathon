export type NeedWord = "shown" | "again" | "notYet"
export type LearningRecord = { id: string; keyHash: string; lang: string; needs: Record<string, NeedWord>; at: number; updated: number }
export const FACT_IDS: string[]
export const NEED_WORDS: NeedWord[]
export const LEARN_LANGS: string[]
export function cleanNeeds(v: unknown): Record<string, NeedWord> | null
export function newRecord(body: unknown, now?: number): { key: string; record: LearningRecord } | null
export function opens(record: LearningRecord | undefined, key: unknown): boolean
export function view(r: LearningRecord): { lang: string; needs: Record<string, NeedWord>; at: number; updated: number }
export function changed(r: LearningRecord, body: unknown, now?: number): LearningRecord | null
