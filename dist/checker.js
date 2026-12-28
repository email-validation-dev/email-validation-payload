// One check of an address being saved, and what the field's rule makes of it.
//
// Someone waits for the save, so it is one request with the API's shortest budget (5 s). An answer is kept for an hour
// (src/memory.ts), so the same address saved again, by anyone, costs no second credit; saves of one address at the same
// moment share one check, each waiting for it no longer than the check may take. A visitor (see src/visitor.ts)
// causes at most `visitorLimit` paid checks an hour, and all visitors together at most `visitorHourlyTotal`; beyond a
// cap nothing is sent and the check counts as not made (the write goes through unless `failClosed`). Logs carry API codes
// and request ids only, never an address, an IP address or the key.
import { ApiError, validate } from './api.js';
import { CHECK_WIRE_MS } from './constants.js';
import { isOurSide, knownAction, knownStatus, looksLikeAddress, usableKey, } from './policy.js';
/**
 * Work several calls share while it runs, by key. Cloudflare Workers drop a request's open work when the request ends
 * or its caller hangs up, and such work never ends: so each has a time after which it does not count, and nobody waits
 * for it longer. Newer versions of that runtime tell whoever waits at once, with an error: that work counts no more.
 */
class SharedWork {
    #entries = new Map();
    #now;
    constructor(now = () => Date.now()) {
        this.#now = now;
    }
    /** The work for `key` that runs now, if any. */
    get(key) {
        for (const [each, { until }] of this.#entries)
            if (this.#now() >= until)
                this.#entries.delete(each);
        return this.#entries.get(key);
    }
    /** What `shared` answers; undefined: nothing by its end (or by `end`, the caller's own), or dropped by the runtime. */
    async answer(shared, end = Number.POSITIVE_INFINITY) {
        const left = Math.min(shared.until, end) - this.#now();
        let timer;
        // no time left: only an answer that is there already
        const late = left <= 0
            ? undefined
            : new Promise((resolve) => {
                timer = setTimeout(() => resolve(undefined), Math.ceil(left));
            });
        try {
            return await Promise.race([shared.work, late]);
        }
        catch (error) {
            // its own failure is everybody's; any other error is the runtime's, about work it dropped
            if (shared.failed)
                throw error;
            for (const [key, each] of this.#entries)
                if (each === shared)
                    this.#entries.delete(key);
            return undefined;
        }
        finally {
            clearTimeout(timer);
        }
    }
    /** Shares `work` until it ends, at most until `until` (the longest it may take). Answers `work`. */
    add(key, until, work) {
        const shared = { work, until };
        this.#entries.set(key, shared);
        const done = () => {
            if (this.#entries.get(key) === shared)
                this.#entries.delete(key);
        };
        void work.then(done, () => {
            shared.failed = true;
            done();
        });
        return work;
    }
}
/** The counter all visitors share when the site does not say who is who (no trusted IP header). */
export const UNIDENTIFIED = 'unidentified';
export function createChecker(deps) {
    const { memory, settings } = deps;
    const now = deps.now ?? Date.now;
    // the checks running now, by entry
    const running = new SharedWork(now);
    // once an hour per kind, so a busy form does not flood the log
    const warned = new Map();
    const warnOnce = (kind, warn, message) => {
        const at = warned.get(kind);
        if (at !== undefined && now() - at < 3600_000)
            return;
        warned.set(kind, now());
        warn(`[email-validation-org] ${message}`);
    };
    /**
     * @param value the field's value
     * @param rule the field's rule
     * @param visitor the visitor, or null for a trusted caller (an admin user, the Local API)
     */
    async function check(value, rule, visitor, warn) {
        const email = value.trim();
        if (!looksLikeAddress(email))
            return skipped();
        // nothing could be refused: no credit is spent
        if (rule.refused.length === 0 && !rule.stopOnRemove && !rule.failClosed)
            return skipped();
        const { key, host } = deps.connection();
        if (host === undefined) {
            warnOnce('region', warn, 'the region is neither us nor eu (EMAIL_VALIDATION_ORG_REGION): addresses are not checked.');
            return failed(rule, 'bad_region');
        }
        const entry = memory.entry(host, email);
        let answer = memory.get(entry);
        if (answer === undefined) {
            if (!usableKey(key)) {
                warnOnce('key', warn, 'there is no usable API key (EMAIL_VALIDATION_ORG_API_KEY): addresses are not checked.');
                return failed(rule, 'missing_key');
            }
            let shared = running.get(entry);
            if (shared === undefined) {
                // only the one who causes the check is counted: it is paid once
                const capped = visitor === null ? null : countVisitor(visitor, warn);
                if (capped !== null)
                    return failed(rule, capped);
                void running.add(entry, now() + CHECK_WIRE_MS, ask(entry, email, key, host, warn));
                shared = running.get(entry);
            }
            const ended = shared && (await running.answer(shared));
            if (ended === undefined)
                return failed(rule, 'timeout');
            if ('failure' in ended)
                return failed(rule, ended.failure);
            answer = ended;
        }
        // our side ran out of time or failed: a failed check, not an answer about the address
        if (isOurSide(answer.status, answer.reason)) {
            return { refuse: rule.failClosed, status: answer.status, note: answer.reason ?? 'internal_error' };
        }
        // `valid` is refused only for its action (a known spam trap), and only with `stopOnRemove`; no `unknown` is for it
        const remove = rule.stopOnRemove && answer.action === 'remove' && answer.status !== 'unknown';
        const refuse = remove || (answer.status !== 'valid' && rule.refused.includes(answer.status));
        return { refuse, status: answer.status, note: null };
    }
    /** One paid check. Never throws; an answer is kept before anybody waiting for it goes on. */
    async function ask(entry, email, key, host, warn) {
        try {
            const result = await validate(email, { key, host, fetch: deps.fetch, now });
            const answer = {
                status: knownStatus(result.status),
                action: knownAction(result.action),
                reason: typeof result.reason === 'string' ? result.reason : undefined,
            };
            memory.keep(entry, answer);
            return answer;
        }
        catch (e) {
            const code = e instanceof ApiError ? e.code : 'unexpected_response';
            const id = e instanceof ApiError && e.requestId !== undefined ? ` (request ${e.requestId})` : '';
            warn(`[email-validation-org] an address could not be checked: ${code}${id}.`);
            return { failure: code };
        }
    }
    /** null when this visitor may cause one more paid check (and it is counted), else the cap that stops it. */
    function countVisitor(visitor, warn) {
        const name = visitor.network ?? UNIDENTIFIED;
        if (visitor.network === undefined && settings.visitorLimit !== 0) {
            warnOnce('unidentified', warn, 'visitors cannot be told apart (no trustedIpHeader, or the header is missing), so they share one hourly cap. ' +
                'Set trustedIpHeader to the header your proxy or platform sets.');
        }
        const counted = memory.count(name, settings.visitorLimit);
        if (counted === 'limit') {
            // one fixed kind: the warnings never keep a visitor's network, and come at most once an hour
            warnOnce('limit', warn, `a visitor reached the cap of ${settings.visitorLimit} paid checks this hour; their addresses are not checked until it ends.`);
            return 'visitor_limit';
        }
        if (counted === 'full') {
            warnOnce('table_full', warn, "too many visitors this hour to count each one; new visitors' addresses are not checked until older counts expire.");
            return 'visitor_table_full';
        }
        if (!memory.countTotal(settings.visitorHourlyTotal)) {
            memory.uncount(name);
            warnOnce('total', warn, `visitors reached the cap of ${settings.visitorHourlyTotal} paid checks this hour; addresses are not checked until it ends.`);
            return 'visitor_total';
        }
        return null;
    }
    return { check };
}
function skipped() {
    return { refuse: false, status: null, note: 'skipped' };
}
function failed(rule, note) {
    return { refuse: rule.failClosed, status: null, note };
}
