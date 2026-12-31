export declare const VERSION = "1.0.2";
/** The key under a field's `custom` that opts it in, and the plugin's name in Payload's config. */
export declare const PLUGIN_NAME = "email-validation-org";
export declare const USER_AGENT = "email-validation-payload/1.0.2";
/** Our two API hosts (same keys and credits). The key goes to these two origins and nowhere else. */
export declare const HOSTS: {
    readonly us: 'https://api.email-validation.org';
    readonly eu: 'https://api-eu.email-validation.org';
};
export type Region = keyof typeof HOSTS;
/** The five public statuses. */
export declare const STATUSES: readonly ['valid', 'invalid', 'catch_all', 'unknown', 'disposable'];
export type Status = (typeof STATUSES)[number];
/** The statuses a field may refuse (`valid` never is), and those it refuses unless the configuration says otherwise. */
export declare const REFUSABLE: readonly ['invalid', 'disposable', 'catch_all', 'unknown'];
export declare const DEFAULT_REFUSED: readonly ['invalid', 'disposable'];
/** What the API says to do with an address. */
export declare const ACTIONS: readonly ['send', 'send_with_caution', 'remove', 'retry_later'];
export type Action = (typeof ACTIONS)[number];
/** `unknown` reasons that are our side's, not the address's: a failed check, never a refusal of the address. */
export declare const OUR_SIDE_REASONS: readonly ['timeout', 'internal_error'];
/** Seconds the API may spend on one check (its minimum; `validate_timeout_s`): someone is waiting for the save. */
export declare const CHECK_TIMEOUT_S = 5;
/** Milliseconds the plugin waits for that answer, all in (the check's budget plus the round trip). */
export declare const CHECK_WIRE_MS = 8000;
/** The API's error codes; any other code reads as `unexpected_response`. */
export declare const ERROR_CODES: readonly ['invalid_request', 'unauthorized', 'insufficient_credits', 'forbidden', 'forbidden_origin', 'not_found', 'conflict', 'length_required', 'payload_too_large', 'rate_limited', 'abuse_throttled', 'key_daily_cap', 'internal_error', 'service_unavailable', 'upstream_capacity'];
/** How long an answer is kept (in this process's memory, under a keyed hash), and the window of the visitor caps. */
export declare const CACHE_SECONDS = 3600;
/** At most this many answers, and this many visitor counters, are kept. */
export declare const CACHE_MAX_ENTRIES = 10000;
/** Paid checks one visitor (an IPv4 address or an IPv6 /64) may cause in an hour, unless `visitorLimit` says otherwise. */
export declare const DEFAULT_VISITOR_LIMIT = 20;
/** Paid checks all visitors together may cause in an hour, unless `visitorHourlyTotal` says otherwise. */
export declare const DEFAULT_VISITOR_HOURLY_TOTAL = 500;
/** The one message a refused address gets, whatever its status (nothing tells a visitor what the check found). */
export declare const DEFAULT_MESSAGE = "This email address cannot be accepted. Please check it or use another one.";
/** What a field says when the check could not be made and `failClosed` is on. */
export declare const DEFAULT_UNCHECKED_MESSAGE = "This email address could not be checked right now. Please try again shortly.";
/** The Payload field types the plugin checks. */
export declare const CHECKED_TYPES: readonly ['email', 'text', 'textarea'];
export type CheckedType = (typeof CHECKED_TYPES)[number];
/** The environment variables; each, when set, wins over the plugin option of the same meaning: a blank
 * key does not, a blank region does, and then nothing is checked. */
export declare const ENV: {
    readonly apiKey: 'EMAIL_VALIDATION_ORG_API_KEY';
    readonly region: 'EMAIL_VALIDATION_ORG_REGION';
};
/** The request headers `trustedIpHeader` may name: set only by a proxy or platform in front of the site. */
export declare const IP_HEADERS: readonly ['cf-connecting-ip', 'x-real-ip', 'x-forwarded-for'];
export type IpHeader = (typeof IP_HEADERS)[number];
/** The form builder plugin's defaults (`@payloadcms/plugin-form-builder`). */
export declare const FORM_BUILDER: {
    readonly formsSlug: 'forms';
    readonly submissionsSlug: 'form-submissions';
    readonly emailBlockType: 'email';
};
