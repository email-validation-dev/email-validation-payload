// The API facts this plugin needs. Nothing here is a secret.
export const VERSION = '1.0.1';
/** The key under a field's `custom` that opts it in, and the plugin's name in Payload's config. */
export const PLUGIN_NAME = 'email-validation-org';
export const USER_AGENT = `email-validation-payload/${VERSION}`;
/** Our two API hosts (same keys and credits). The key goes to these two origins and nowhere else. */
export const HOSTS = {
    us: 'https://api.email-validation.org',
    eu: 'https://api-eu.email-validation.org',
};
/** The five public statuses. */
export const STATUSES = ['valid', 'invalid', 'catch_all', 'unknown', 'disposable'];
/** The statuses a field may refuse (`valid` never is), and those it refuses unless the configuration says otherwise. */
export const REFUSABLE = ['invalid', 'disposable', 'catch_all', 'unknown'];
export const DEFAULT_REFUSED = ['invalid', 'disposable'];
/** What the API says to do with an address. */
export const ACTIONS = ['send', 'send_with_caution', 'remove', 'retry_later'];
/** `unknown` reasons that are our side's, not the address's: a failed check, never a refusal of the address. */
export const OUR_SIDE_REASONS = ['timeout', 'internal_error'];
/** Seconds the API may spend on one check (its minimum; `validate_timeout_s`): someone is waiting for the save. */
export const CHECK_TIMEOUT_S = 5;
/** Milliseconds the plugin waits for that answer, all in (the check's budget plus the round trip). */
export const CHECK_WIRE_MS = 8000;
/** The API's error codes; any other code reads as `unexpected_response`. */
export const ERROR_CODES = [
    'invalid_request',
    'unauthorized',
    'insufficient_credits',
    'forbidden',
    'forbidden_origin',
    'not_found',
    'conflict',
    'length_required',
    'payload_too_large',
    'rate_limited',
    'abuse_throttled',
    'key_daily_cap',
    'internal_error',
    'service_unavailable',
    'upstream_capacity',
];
/** How long an answer is kept (in this process's memory, under a keyed hash), and the window of the visitor caps. */
export const CACHE_SECONDS = 3600;
/** At most this many answers, and this many visitor counters, are kept. */
export const CACHE_MAX_ENTRIES = 10000;
/** Paid checks one visitor (an IPv4 address or an IPv6 /64) may cause in an hour, unless `visitorLimit` says otherwise. */
export const DEFAULT_VISITOR_LIMIT = 20;
/** Paid checks all visitors together may cause in an hour, unless `visitorHourlyTotal` says otherwise. */
export const DEFAULT_VISITOR_HOURLY_TOTAL = 500;
/** The one message a refused address gets, whatever its status (nothing tells a visitor what the check found). */
export const DEFAULT_MESSAGE = 'This email address cannot be accepted. Please check it or use another one.';
/** What a field says when the check could not be made and `failClosed` is on. */
export const DEFAULT_UNCHECKED_MESSAGE = 'This email address could not be checked right now. Please try again shortly.';
/** The Payload field types the plugin checks. */
export const CHECKED_TYPES = ['email', 'text', 'textarea'];
/** The environment variables; each, when set, wins over the plugin option of the same meaning: a blank
 * key does not, a blank region does, and then nothing is checked. */
export const ENV = {
    apiKey: 'EMAIL_VALIDATION_ORG_API_KEY',
    region: 'EMAIL_VALIDATION_ORG_REGION',
};
/** The request headers `trustedIpHeader` may name: set only by a proxy or platform in front of the site. */
export const IP_HEADERS = ['cf-connecting-ip', 'x-real-ip', 'x-forwarded-for'];
/** The form builder plugin's defaults (`@payloadcms/plugin-form-builder`). */
export const FORM_BUILDER = {
    formsSlug: 'forms',
    submissionsSlug: 'form-submissions',
    emailBlockType: 'email',
};
