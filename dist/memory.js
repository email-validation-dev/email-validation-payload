// The plugin's memory, per server process: answers kept for an hour and hourly counters of visitors' paid checks, all
// under an HMAC-SHA-256 keyed with a random secret made at start, so neither an address nor an IP address is ever kept
// (or could be read back from a key). `unknown` answers are not kept.
import { createHmac, randomBytes } from 'node:crypto';
import { CACHE_MAX_ENTRIES, CACHE_SECONDS } from './constants.js';
/**
 * The form of a trimmed address that names its kept answer: before the `@` only A to Z in lower case, the domain in
 * full, but for the characters from U+0530 on, which stay as typed because Unicode still changes their pairs. A domain that then holds a final sigma or is not in NFC keeps a name of its own: as typed, with a space.
 */
export function lower(text) {
    const at = text.lastIndexOf('@') + 1;
    const name = text.slice(0, at).replace(/[A-Z]/g, (c) => c.toLowerCase());
    const domain = text.slice(at).replace(/[^\u0530-\u1dff\u1f00-\uffff]+/g, (typed) => typed.toLowerCase());
    const own = domain.includes('\u03c2') || domain !== domain.normalize('NFC');
    return name + (own ? `${text.slice(at)} ` : domain);
}
export function createMemory(options = {}) {
    const now = options.now ?? Date.now;
    const secret = options.secret ?? randomBytes(32);
    const answers = new Map();
    const counters = new Map();
    let total = { n: 0, t: Number.NEGATIVE_INFINITY };
    const ttl = CACHE_SECONDS * 1000;
    const keyed = (value) => createHmac('sha256', secret).update(value).digest('hex');
    return {
        /** The entry name of a trimmed address checked against `host`. */
        entry: (host, email) => keyed(`answer|${host}|${lower(email)}`),
        get(entry) {
            const hit = answers.get(entry);
            if (hit === undefined)
                return undefined;
            if (now() - hit.t >= ttl) {
                answers.delete(entry);
                return undefined;
            }
            return { status: hit.status, action: hit.action, reason: hit.reason };
        },
        /** Keeps an answer for an hour (never `unknown`); a full cache drops expired answers first, then the oldest. */
        keep(entry, answer) {
            if (answer.status === 'unknown')
                return;
            answers.delete(entry);
            answers.set(entry, { ...answer, t: now() });
            if (answers.size <= CACHE_MAX_ENTRIES)
                return;
            const t = now();
            for (const [k, v] of answers)
                if (t - v.t >= ttl)
                    answers.delete(k);
            for (const k of answers.keys()) {
                if (answers.size <= CACHE_MAX_ENTRIES)
                    break;
                answers.delete(k);
            }
        },
        /**
         * Counts one paid check from visitor `name` against its hourly `max` (a fixed hour from its first check): `ok`, or
         * (nothing counted) `limit` once the hour's limit is reached, `full` when the table has no room for a new visitor. `max` 0 means no limit. A full table (CACHE_MAX_ENTRIES visitors
         * within the hour) drops only expired counts, never a live one: a visitor it has no room for is refused until the
         * oldest count expires, so no stream of new visitors can push a counter out and reset its cap.
         */
        count(name, max) {
            if (max === 0)
                return 'ok';
            const entry = keyed(`visitor|${name}`);
            const t = now();
            let seen = counters.get(entry);
            if (seen !== undefined && t - seen.t >= ttl) {
                counters.delete(entry);
                seen = undefined;
            }
            if (seen === undefined) {
                if (counters.size >= CACHE_MAX_ENTRIES) {
                    for (const [k, v] of counters)
                        if (t - v.t >= ttl)
                            counters.delete(k);
                }
                if (counters.size >= CACHE_MAX_ENTRIES)
                    return 'full';
                seen = { n: 0, t };
                counters.set(entry, seen);
            }
            if (seen.n >= max)
                return 'limit';
            seen.n += 1;
            return 'ok';
        },
        /** Gives back a count taken by `count` (when the total cap then refused the check); a count of 0 leaves the table. */
        uncount(name) {
            const entry = keyed(`visitor|${name}`);
            const seen = counters.get(entry);
            if (seen === undefined)
                return;
            seen.n = Math.max(0, seen.n - 1);
            if (seen.n === 0)
                counters.delete(entry);
        },
        /** Counts one paid check against the visitors' hourly total (its own counter, outside the visitors' table). */
        countTotal(max) {
            if (max === 0)
                return true;
            const t = now();
            if (t - total.t >= ttl)
                total = { n: 0, t };
            if (total.n >= max)
                return false;
            total.n += 1;
            return true;
        },
        /** For tests: how much is kept, and the entry names (hashes). */
        sizes: () => ({ answers: answers.size, counters: counters.size }),
        entries: () => [...answers.keys(), ...counters.keys()],
    };
}
