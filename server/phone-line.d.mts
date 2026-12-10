export const PHONE_TTL: number
export const PHONE_TRIES: number
export function isCallId(x: unknown): boolean
export function newDigits(taken: Set<string>, pick?: () => number): string
export function issuePhone(l: any, digits: string, now?: number): any
export function redeemPhone(l: any, digits: string, callId: string, now?: number): { result: "ok"; key: string; l: any } | { result: "none" | "used" | "expired"; key?: undefined; l?: undefined }
export function callOk(l: any, callId: string): boolean
export function findPhone(lives: Iterable<any>, digits: string): any | null
