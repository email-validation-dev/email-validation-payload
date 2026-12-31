// The one call to our API the plugin makes (POST /v1/validate), on the server only. The key goes only to our two API
// origins, in the Authorization header (Bearer); redirects are never followed; the call is sent once (someone is waiting
// for the save: the caller decides what a failure means). Every failure is an ApiError with the API's code and request
// id, never the key or the address.
import { CHECK_TIMEOUT_S, CHECK_WIRE_MS, ERROR_CODES, HOSTS, USER_AGENT } from './constants.js';
/**
 * The runtime's fetch, always called as a plain function: some runtimes (Cloudflare Workers among them) refuse a fetch
 * called with another `this` ("Illegal invocation"), so it is never stored on an object and called from there.
 */
export const runtimeFetch = (url, init) => fetch(url, init);
export class ApiError extends Error {
    status;
    code;
    requestId;
    retryAfterS;
    constructor(status, code, message, requestId, retryAfterS) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
        this.code = code;
        this.requestId = requestId;
        this.retryAfterS = retryAfterS;
    }
}
const ORIGINS = Object.values(HOSTS);
const REQUEST_ID = /^req_[0-9A-Za-z]{22}$/;
/** Checks one address: one credit, none for a sandbox test address. Returns the API's result object. */
export async function validate(email, options) {
    const body = JSON.stringify({ email, timeout: CHECK_TIMEOUT_S });
    const out = await call('POST', '/v1/validate', body, options);
    if (typeof out.status !== 'string' || sharesKey(out.status, options.key))
        throw unexpected(200, undefined);
    return keyFree(out, options.key);
}
/** True when `text` holds 12 or more characters of the key in a row: such a value is never kept. */
function sharesKey(text, key) {
    const run = 12;
    if (key.length < run)
        return key !== '' && text.includes(key);
    for (let i = 0; i + run <= key.length; i++)
        if (text.includes(key.slice(i, i + run)))
            return true;
    return false;
}
/** True when `text` quotes the request: the key, or an address (an `@`, or the `%40` a URL has for it). */
function quotesRequest(text, key) {
    return text.includes('@') || text.includes('%40') || sharesKey(text, key);
}
/** A copy of a value without any string or name that holds a run of the key (dropped from objects and arrays). */
function withoutKey(value, key) {
    if (typeof value === 'string')
        return sharesKey(value, key) ? undefined : value;
    if (Array.isArray(value))
        return value.map((v) => withoutKey(v, key)).filter((v) => v !== undefined);
    if (value === null || typeof value !== 'object')
        return value;
    const copy = {};
    for (const [name, v] of Object.entries(value)) {
        if (sharesKey(name, key))
            continue; // a name can quote the key too
        const kept = withoutKey(v, key);
        if (kept !== undefined)
            copy[name] = kept;
    }
    return copy;
}
/**
 * The API's result without anything that quotes the key (a broken or hostile proxy in front of our API): such a
 * field is dropped, the reason kept only in our shape and the request id only as ours.
 */
function keyFree(result, key) {
    const copy = withoutKey(result, key);
    if (copy.reason !== undefined && !(typeof copy.reason === 'string' && /^[a-z_]{1,64}$/.test(copy.reason))) {
        delete copy.reason;
    }
    if (copy.request_id !== undefined && !(typeof copy.request_id === 'string' && REQUEST_ID.test(copy.request_id))) {
        delete copy.request_id;
    }
    return copy;
}
async function call(method, path, body, options) {
    if (!ORIGINS.includes(options.host)) {
        // never: the host comes from the two constants; the key goes nowhere else
        throw new ApiError(0, 'invalid_request', 'Not an email-validation.org API host.');
    }
    const url = `${options.host}${path}`;
    if (new URL(url).origin !== options.host)
        throw new ApiError(0, 'invalid_request', 'Not an email-validation.org API host.');
    const headers = {
        Accept: 'application/json',
        Authorization: `Bearer ${options.key}`,
        'User-Agent': USER_AGENT,
    };
    if (body !== undefined)
        headers['Content-Type'] = 'application/json';
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), options.timeoutMs ?? CHECK_WIRE_MS);
    let response;
    let text;
    try {
        response = await (options.fetch ?? runtimeFetch)(url, {
            method,
            headers,
            body,
            redirect: 'manual',
            signal: controller.signal,
        });
        if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400)) {
            throw new ApiError(response.status, 'unexpected_response', 'The API answered with a redirect; it is not followed.');
        }
        // the body is read within the same deadline: someone is waiting for the save
        text = await response.text();
    }
    catch (e) {
        if (e instanceof ApiError)
            throw e;
        // the error's own text is not passed on: some runtimes quote the request in it
        if (controller.signal.aborted)
            throw new ApiError(0, 'timeout', 'The API did not answer in time.');
        throw new ApiError(0, 'connection_error', 'Could not reach the API.');
    }
    finally {
        clearTimeout(timer);
    }
    if (response.status < 200 || response.status >= 300) {
        throw fromAnswer(response, text, options.now ?? Date.now, options.key);
    }
    const decoded = parse(text);
    if (decoded === undefined)
        throw unexpected(response.status, requestId(response, undefined, options.key));
    return decoded;
}
function parse(text) {
    try {
        const value = JSON.parse(text);
        return value !== null && typeof value === 'object' && !Array.isArray(value)
            ? value
            : undefined;
    }
    catch {
        return undefined;
    }
}
function fromAnswer(response, text, now, key) {
    let code = 'unexpected_response';
    let message = `Unexpected HTTP ${response.status} from the API.`;
    let fromEnvelope;
    const error = parse(text)?.error;
    if (error !== null && typeof error === 'object') {
        const e = error;
        if (typeof e.code === 'string' && ERROR_CODES.includes(e.code)) {
            code = e.code;
            // never a message that quotes the key or an address (a broken or hostile proxy in front of our API)
            message = typeof e.message === 'string' && !quotesRequest(e.message, key) ? e.message : e.code;
        }
        if (typeof e.request_id === 'string')
            fromEnvelope = e.request_id;
    }
    return new ApiError(response.status, code, message, requestId(response, fromEnvelope, key), retryAfter(response.headers.get('retry-after'), now()));
}
function requestId(response, fromEnvelope, key) {
    const ours = (id) => typeof id === 'string' && REQUEST_ID.test(id) && !sharesKey(id, key) ? id : undefined;
    return ours(fromEnvelope) ?? ours(response.headers.get('x-request-id'));
}
/** Whole seconds from `Retry-After` (seconds, or an HTTP date), else undefined. */
export function retryAfter(value, nowMs) {
    const v = value?.trim() ?? '';
    if (v === '')
        return undefined;
    if (/^\d+$/.test(v))
        return Number(v);
    const at = Date.parse(v);
    return Number.isNaN(at) ? undefined : Math.max(0, Math.ceil((at - nowMs) / 1000));
}
function unexpected(status, id) {
    return new ApiError(status, 'unexpected_response', 'The API answered with something other than a result.', id);
}
