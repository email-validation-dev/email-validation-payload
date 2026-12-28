// The plugin's options (checked when the config is built, so a typo stops Payload instead of silently checking nothing),
// the settings in force, and small pure helpers: what a value must look like before it is sent, what one answer means,
// and who counts as one visitor.
import { ACTIONS, CHECKED_TYPES, DEFAULT_MESSAGE, DEFAULT_REFUSED, DEFAULT_UNCHECKED_MESSAGE, DEFAULT_VISITOR_HOURLY_TOTAL, DEFAULT_VISITOR_LIMIT, ENV, HOSTS, IP_HEADERS, OUR_SIDE_REASONS, PLUGIN_NAME, REFUSABLE, STATUSES, } from './constants.js';
const OPTION_KEYS = [
    'apiKey',
    'region',
    'refuse',
    'stopOnRemove',
    'failClosed',
    'fields',
    'authCollections',
    'formSubmissions',
    'visitorLimit',
    'visitorHourlyTotal',
    'trustedIpHeader',
    'isVisitor',
    'message',
    'uncheckedMessage',
];
const FIELD_OPTION_KEYS = ['check', 'refuse', 'failClosed'];
const FIELD_ENTRY = /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)+$/;
const SLUG = /^[A-Za-z0-9_-]+$/;
const where = (name) => `email-validation-org: ${name}`;
/** Throws on an option that cannot be meant. */
export function checkOptions(options) {
    if (options === null || typeof options !== 'object' || Array.isArray(options)) {
        throw new Error(where('the options must be an object.'));
    }
    const o = options;
    for (const key of Object.keys(o)) {
        if (!OPTION_KEYS.includes(key)) {
            throw new Error(where(`"${key}" is not an option (${OPTION_KEYS.join(', ')}).`));
        }
    }
    if (o.apiKey !== undefined && typeof o.apiKey !== 'string') {
        throw new Error(where(`apiKey must be a string (better: set ${ENV.apiKey} in the server's environment).`));
    }
    if (evRegion(o.region) === null)
        throw new Error(where("region: 'us' or 'eu'."));
    if (o.refuse !== undefined)
        checkStatusList(o.refuse, 'refuse');
    for (const flag of ['stopOnRemove', 'failClosed']) {
        if (o[flag] !== undefined && typeof o[flag] !== 'boolean')
            throw new Error(where(`${flag} must be true or false.`));
    }
    if (o.fields !== undefined) {
        if (!Array.isArray(o.fields))
            throw new Error(where("fields must be a list like ['leads.email']."));
        for (const f of o.fields) {
            if (typeof f !== 'string' || !FIELD_ENTRY.test(f)) {
                throw new Error(where(`fields: "${String(f)}" is not "<collection slug>.<field path>", e.g. "leads.email".`));
            }
        }
    }
    if (o.authCollections !== undefined) {
        if (!Array.isArray(o.authCollections) || !o.authCollections.every((s) => typeof s === 'string' && SLUG.test(s))) {
            throw new Error(where("authCollections must be a list of collection slugs, e.g. ['customers']."));
        }
    }
    if (o.formSubmissions !== undefined && typeof o.formSubmissions !== 'boolean') {
        const f = o.formSubmissions;
        if (f === null || typeof f !== 'object' || Array.isArray(f)) {
            throw new Error(where('formSubmissions must be true, false or { formsSlug, submissionsSlug }.'));
        }
        for (const [k, v] of Object.entries(f)) {
            if (k !== 'formsSlug' && k !== 'submissionsSlug') {
                throw new Error(where(`formSubmissions: "${k}" is not one of formsSlug, submissionsSlug.`));
            }
            if (typeof v !== 'string' || !SLUG.test(v))
                throw new Error(where(`formSubmissions.${k} must be a slug.`));
        }
    }
    for (const cap of ['visitorLimit', 'visitorHourlyTotal']) {
        const v = o[cap];
        if (v !== undefined && !(typeof v === 'number' && Number.isInteger(v) && v >= 0)) {
            throw new Error(where(`${cap} must be a whole number, 0 or more (0 turns the cap off).`));
        }
    }
    if (o.trustedIpHeader !== undefined && !IP_HEADERS.includes(o.trustedIpHeader)) {
        throw new Error(where(`trustedIpHeader must be one of ${IP_HEADERS.join(', ')}.`));
    }
    if (o.isVisitor !== undefined && typeof o.isVisitor !== 'function') {
        throw new Error(where('isVisitor must be a function (req) => boolean (or a Promise of one).'));
    }
    for (const text of ['message', 'uncheckedMessage']) {
        const v = o[text];
        if (v !== undefined && (typeof v !== 'string' || v.trim() === '')) {
            throw new Error(where(`${text} must be a non-empty string.`));
        }
    }
}
/** Throws on a field's `custom["email-validation-org"]` that cannot be meant. */
export function checkFieldOptions(value, at) {
    const here = `${at} custom["${PLUGIN_NAME}"]`;
    if (value === null || typeof value !== 'object' || Array.isArray(value))
        throw new Error(where(`${here} must be an object.`));
    const o = value;
    for (const key of Object.keys(o)) {
        if (!FIELD_OPTION_KEYS.includes(key)) {
            throw new Error(where(`${here}: "${key}" is not one of ${FIELD_OPTION_KEYS.join(', ')}.`));
        }
    }
    if (o.check !== undefined && typeof o.check !== 'boolean')
        throw new Error(where(`${here}: check must be true or false.`));
    if (o.failClosed !== undefined && typeof o.failClosed !== 'boolean') {
        throw new Error(where(`${here}: failClosed must be true or false.`));
    }
    if (o.refuse !== undefined)
        checkStatusList(o.refuse, `${here}: refuse`);
}
function checkStatusList(value, name) {
    const items = typeof value === 'string' ? value.split(',') : Array.isArray(value) ? value : null;
    if (items === null)
        throw new Error(where(`${name} must be a list of statuses or a comma-separated string.`));
    if (typeof value === 'string' && value.trim() === '')
        return;
    for (const item of items) {
        const s = typeof item === 'string' ? item.trim().toLowerCase() : '';
        if (!REFUSABLE.includes(s)) {
            throw new Error(where(`${name}: "${String(item)}" is not one of ${REFUSABLE.join(', ')} (valid is never refused).`));
        }
    }
}
/**
 * The statuses an option refuses: a comma-separated string or a list, in REFUSABLE's order, without repeats. Undefined
 * is the fallback; '' or [] refuses none.
 */
export function refusedStatuses(option, fallback = DEFAULT_REFUSED) {
    if (option === undefined || option === null)
        return [...fallback];
    const items = typeof option === 'string' ? option.split(',') : Array.isArray(option) ? option : null;
    if (items === null)
        return [...fallback];
    const wanted = new Set(items.filter((i) => typeof i === 'string').map((i) => i.trim().toLowerCase()));
    return REFUSABLE.filter((s) => wanted.has(s));
}
export function settingsFrom(o) {
    return {
        refused: refusedStatuses(o.refuse),
        stopOnRemove: o.stopOnRemove === true,
        failClosed: o.failClosed === true,
        visitorLimit: o.visitorLimit ?? DEFAULT_VISITOR_LIMIT,
        visitorHourlyTotal: o.visitorHourlyTotal ?? DEFAULT_VISITOR_HOURLY_TOTAL,
        trustedIpHeader: o.trustedIpHeader,
        message: o.message ?? DEFAULT_MESSAGE,
        uncheckedMessage: o.uncheckedMessage ?? DEFAULT_UNCHECKED_MESSAGE,
    };
}
/** The rule of a field: its own `custom` options over the plugin's. */
export function ruleFor(own, settings) {
    return {
        refused: refusedStatuses(own?.refuse, settings.refused),
        stopOnRemove: settings.stopOnRemove,
        failClosed: typeof own?.failClosed === 'boolean' ? own.failClosed : settings.failClosed,
    };
}
/** The region a setting names. Not set is `us`; `us` and `eu` count in any case, with spaces around. Null for any other
 * value, a blank one too: then nothing is checked. */
export function evRegion(value) {
    if (value === undefined)
        return 'us';
    const named = typeof value === 'string' ? value.trim().toLowerCase() : '';
    return named === 'us' || named === 'eu' ? named : null;
}
/**
 * The key and host in force: each environment variable that is set wins over the option (a blank key does not). No host
 * when the region cannot be read, a blank one too: then nothing is sent.
 */
export function connectionFrom(o, env) {
    const fromEnv = (name) => {
        const v = env[name];
        return typeof v === 'string' && v.trim() !== '' ? v.trim() : undefined;
    };
    const key = fromEnv(ENV.apiKey) ?? (typeof o.apiKey === 'string' ? o.apiKey.trim() : '');
    const region = evRegion(env[ENV.region] ?? o.region);
    return { key, host: region === null ? undefined : HOSTS[region] };
}
export const isCheckedType = (type) => CHECKED_TYPES.includes(type);
/** A key as the API takes it: visible ASCII only, so no space and no hidden character. */
export function usableKey(value) {
    return typeof value === 'string' && /^[!-~]+$/.test(value) && value.length <= 512;
}
/** A value shaped like an address (one @, a local part, a domain with a dot, no spaces): only those are sent. */
export function looksLikeAddress(value) {
    return value.length <= 254 && /^[^@\s]{1,64}@[^@\s.][^@\s]*\.[^@\s]+$/u.test(value);
}
/** One of the five statuses, or `unknown` for a status this version does not know (forward compatibility). */
export function knownStatus(value) {
    return STATUSES.includes(value) ? value : 'unknown';
}
/** The action, or undefined for one this version does not know. */
export function knownAction(value) {
    return ACTIONS.find((a) => a === value);
}
/** An `unknown` answer whose reason is our side's (a timeout, an internal error) is a failed check, not a verdict. */
export function isOurSide(status, reason) {
    return status === 'unknown' && OUR_SIDE_REASONS.includes(reason);
}
/**
 * Who counts as one visitor: an IPv4 address (also when written IPv4-mapped, `::ffff:192.0.2.1`), or an IPv6 address's
 * /64 (one subscriber's network: a visitor could otherwise rotate through its own addresses). Anything that is not an
 * IP address is undefined (the visitor is then not told apart from others).
 */
export function visitorKey(ip) {
    let a = ip.trim().toLowerCase();
    if (a.startsWith('[') && a.includes(']'))
        a = a.slice(1, a.indexOf(']'));
    const zone = a.indexOf('%');
    if (zone !== -1)
        a = a.slice(0, zone);
    const v4 = /^(?:::ffff:)?(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?$/.exec(a);
    if (v4 !== null) {
        const octets = (v4[1] ?? '').split('.').map(Number);
        return octets.every((n) => n <= 255) ? octets.join('.') : undefined;
    }
    if (!/^[0-9a-f:.]+$/.test(a) || !a.includes(':'))
        return undefined;
    const halves = a.split('::');
    if (halves.length > 2)
        return undefined;
    const head = halves[0] === '' || halves[0] === undefined ? [] : halves[0].split(':');
    const tail = halves.length === 2 && halves[1] !== '' && halves[1] !== undefined ? halves[1].split(':') : [];
    // an embedded IPv4 tail (`64:ff9b::192.0.2.1`) takes two groups; only the first four groups matter here
    const tailGroups = tail.reduce((n, g) => n + (g.includes('.') ? 2 : 1), 0);
    const count = head.length + tailGroups;
    if (halves.length === 2 ? count > 7 : count !== 8)
        return undefined;
    const groups = halves.length === 2 ? [...head, ...Array(Math.max(0, 8 - head.length - tailGroups)).fill('0'), ...tail] : head;
    const prefix = groups.slice(0, 4);
    if (prefix.length < 4 || !prefix.every((g) => /^[0-9a-f]{1,4}$/.test(g)))
        return undefined;
    return `${prefix.map((g) => g.replace(/^0+(?=.)/, '')).join(':')}::/64`;
}
/** The visitor's IP address from the trusted header: the whole value, or for X-Forwarded-For its last entry (the one
 * your own proxy added; earlier entries are the client's to write). */
export function ipFrom(headers, header) {
    if (header === undefined || headers === undefined || typeof headers.get !== 'function')
        return undefined;
    const value = headers.get(header);
    if (value === null)
        return undefined;
    const entry = header === 'x-forwarded-for' ? value.split(',').at(-1) : value;
    return entry === undefined ? undefined : visitorKey(entry);
}
