export type Fetch = (url: string, init: RequestInit) => Promise<Response>;
/**
 * The runtime's fetch, always called as a plain function: some runtimes (Cloudflare Workers among them) refuse a fetch
 * called with another `this` ("Illegal invocation"), so it is never stored on an object and called from there.
 */
export declare const runtimeFetch: Fetch;
export declare class ApiError extends Error {
    readonly status: number;
    readonly code: string;
    readonly requestId: string | undefined;
    readonly retryAfterS: number | undefined;
    constructor(status: number, code: string, message: string, requestId?: string, retryAfterS?: number);
}
export interface CallOptions {
    key: string;
    host: string;
    fetch?: Fetch;
    timeoutMs?: number;
    /** For tests: the clock `Retry-After` dates are read against. */
    now?: () => number;
}
/** Checks one address: one credit, none for a sandbox test address. Returns the API's result object. */
export declare function validate(email: string, options: CallOptions): Promise<Record<string, unknown>>;
/** Whole seconds from `Retry-After` (seconds, or an HTTP date), else undefined. */
export declare function retryAfter(value: string | null, nowMs: number): number | undefined;
