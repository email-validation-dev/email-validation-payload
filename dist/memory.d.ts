import { type Action, type Status } from './constants.ts';
export interface Answer {
    status: Status;
    action: Action | undefined;
    reason: string | undefined;
}
export interface MemoryOptions {
    /** Milliseconds, for tests. */
    now?: () => number;
    /** For tests: the HMAC key; random by default. */
    secret?: Buffer;
}
/**
 * The form of a trimmed address that names its kept answer: before the `@` only A to Z in lower case, the domain in
 * full, but for the characters from U+0530 on, which stay as typed because Unicode still changes their pairs. A domain that then holds a final sigma or is not in NFC keeps a name of its own: as typed, with a space.
 */
export declare function lower(text: string): string;
export declare function createMemory(options?: MemoryOptions): {
    /** The entry name of a trimmed address checked against `host`. */
    entry: (host: string, email: string) => string;
    get(entry: string): Answer | undefined;
    /** Keeps an answer for an hour (never `unknown`); a full cache drops expired answers first, then the oldest. */
    keep(entry: string, answer: Answer): void;
    /**
     * Counts one paid check from visitor `name` against its hourly `max` (a fixed hour from its first check): `ok`, or
     * (nothing counted) `limit` once the hour's limit is reached, `full` when the table has no room for a new visitor. `max` 0 means no limit. A full table (CACHE_MAX_ENTRIES visitors
     * within the hour) drops only expired counts, never a live one: a visitor it has no room for is refused until the
     * oldest count expires, so no stream of new visitors can push a counter out and reset its cap.
     */
    count(name: string, max: number): 'ok' | 'limit' | 'full';
    /** Gives back a count taken by `count` (when the total cap then refused the check); a count of 0 leaves the table. */
    uncount(name: string): void;
    /** Counts one paid check against the visitors' hourly total (its own counter, outside the visitors' table). */
    countTotal(max: number): boolean;
    /** For tests: how much is kept, and the entry names (hashes). */
    sizes: () => {
        answers: number;
        counters: number;
    };
    entries: () => string[];
};
export type Memory = ReturnType<typeof createMemory>;
