import { type Action, type CheckedType, type IpHeader, type Status } from './constants.ts';
/** What a field's `custom["email-validation-org"]` may say. */
export interface FieldOptions {
    /** true: this field is checked. */
    check?: boolean;
    /** The statuses this field refuses (default: the plugin's `refuse`). */
    refuse?: string | readonly string[];
    /** Refuse the address when the check cannot be made (default: the plugin's `failClosed`). */
    failClosed?: boolean;
}
export interface FormSubmissionsOptions {
    /** The form builder's forms collection (its `formOverrides.slug`); default `forms`. */
    formsSlug?: string;
    /** The form builder's submissions collection (its `formSubmissionOverrides.slug`); default `form-submissions`. */
    submissionsSlug?: string;
}
/** The plugin's options. The environment variables in ENV win over `apiKey` (when not blank) and `region` (when set). */
export interface EmailValidationOrgOptions {
    /** Better left out: set EMAIL_VALIDATION_ORG_API_KEY in the server's environment. */
    apiKey?: string;
    region?: 'us' | 'eu';
    /** The statuses refused where a field does not say otherwise (default `['invalid', 'disposable']`). */
    refuse?: string | readonly string[];
    /** Also refuse every address whose action is `remove`, such as a known spam trap, which is `valid` (default false). */
    stopOnRemove?: boolean;
    /** Refuse the address when the check cannot be made (default false: the write goes through). */
    failClosed?: boolean;
    /** `<collection slug>.<field path>` entries checked without `custom` on the field, e.g. `leads.email`. */
    fields?: readonly string[];
    /** Auth collections whose own `email` field (sign-up, profile change) is checked. */
    authCollections?: readonly string[];
    /** true (or the slugs): the email fields of the form builder plugin's submissions are checked. */
    formSubmissions?: boolean | FormSubmissionsOptions;
    /** Paid checks one visitor may cause in an hour (0: no per-visitor cap). */
    visitorLimit?: number;
    /** Paid checks all visitors together may cause in an hour (0: no total cap). */
    visitorHourlyTotal?: number;
    /** The header your proxy or platform sets to the visitor's IP address; without it all visitors count as one. */
    trustedIpHeader?: IpHeader;
    /** Who is a visitor (capped); default: any request that is not the Local API and not a user Payload lets into the
     * admin panel (`access.admin`, else the `admin.user` collection). */
    isVisitor?: (req: unknown) => boolean | Promise<boolean>;
    message?: string;
    uncheckedMessage?: string;
}
/** Throws on an option that cannot be meant. */
export declare function checkOptions(options: unknown): asserts options is EmailValidationOrgOptions;
/** Throws on a field's `custom["email-validation-org"]` that cannot be meant. */
export declare function checkFieldOptions(value: unknown, at: string): asserts value is FieldOptions;
/**
 * The statuses an option refuses: a comma-separated string or a list, in REFUSABLE's order, without repeats. Undefined
 * is the fallback; '' or [] refuses none.
 */
export declare function refusedStatuses(option: unknown, fallback?: readonly Status[]): Status[];
/** One field's rule: the statuses it refuses and whether a failed check refuses the address. */
export interface Rule {
    refused: readonly Status[];
    stopOnRemove: boolean;
    failClosed: boolean;
}
/** The settings that do not depend on the environment (read when the config is built). */
export interface Settings {
    refused: readonly Status[];
    stopOnRemove: boolean;
    failClosed: boolean;
    visitorLimit: number;
    visitorHourlyTotal: number;
    trustedIpHeader: IpHeader | undefined;
    message: string;
    uncheckedMessage: string;
}
export declare function settingsFrom(o: EmailValidationOrgOptions): Settings;
/** The rule of a field: its own `custom` options over the plugin's. */
export declare function ruleFor(own: FieldOptions | undefined, settings: Settings): Rule;
export type Env = Record<string, string | undefined>;
/** The region a setting names. Not set is `us`; `us` and `eu` count in any case, with spaces around. Null for any other
 * value, a blank one too: then nothing is checked. */
export declare function evRegion(value: unknown): 'us' | 'eu' | null;
/**
 * The key and host in force: each environment variable that is set wins over the option (a blank key does not). No host
 * when the region cannot be read, a blank one too: then nothing is sent.
 */
export declare function connectionFrom(o: EmailValidationOrgOptions, env: Env): {
    key: string;
    host: string | undefined;
};
export declare const isCheckedType: (type: unknown) => type is CheckedType;
/** A key as the API takes it: visible ASCII only, so no space and no hidden character. */
export declare function usableKey(value: unknown): value is string;
/** A value shaped like an address (one @, a local part, a domain with a dot, no spaces): only those are sent. */
export declare function looksLikeAddress(value: string): boolean;
/** One of the five statuses, or `unknown` for a status this version does not know (forward compatibility). */
export declare function knownStatus(value: unknown): Status;
/** The action, or undefined for one this version does not know. */
export declare function knownAction(value: unknown): Action | undefined;
/** An `unknown` answer whose reason is our side's (a timeout, an internal error) is a failed check, not a verdict. */
export declare function isOurSide(status: Status, reason: unknown): boolean;
/**
 * Who counts as one visitor: an IPv4 address (also when written IPv4-mapped, `::ffff:192.0.2.1`), or an IPv6 address's
 * /64 (one subscriber's network: a visitor could otherwise rotate through its own addresses). Anything that is not an
 * IP address is undefined (the visitor is then not told apart from others).
 */
export declare function visitorKey(ip: string): string | undefined;
/** The visitor's IP address from the trusted header: the whole value, or for X-Forwarded-For its last entry (the one
 * your own proxy added; earlier entries are the client's to write). */
export declare function ipFrom(headers: {
    get(name: string): string | null;
} | undefined, header: IpHeader | undefined): string | undefined;
