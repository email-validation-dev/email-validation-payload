import { type Fetch } from './api.ts';
import { type Status } from './constants.ts';
import type { Memory } from './memory.ts';
import { type Rule, type Settings } from './policy.ts';
/** A visitor's identity for the caps: their network (see policy.visitorKey), or undefined when not known. */
export interface Visitor {
    network: string | undefined;
}
export interface Outcome {
    refuse: boolean;
    /** The status the API answered, or null when no answer was used. */
    status: Status | null;
    /** Why no answer was used: `skipped`, `missing_key`, `bad_region`, `visitor_limit`, `visitor_table_full`, `visitor_total`, an API code, … */
    note: string | null;
}
export type Warn = (message: string) => void;
export interface CheckerDeps {
    memory: Memory;
    settings: Settings;
    /** No host: the region is neither `us` nor `eu`. */
    connection: () => {
        key: string;
        host: string | undefined;
    };
    fetch?: Fetch;
    now?: () => number;
}
/** The counter all visitors share when the site does not say who is who (no trusted IP header). */
export declare const UNIDENTIFIED = "unidentified";
export declare function createChecker(deps: CheckerDeps): {
    check: (value: string, rule: Rule, visitor: Visitor | null, warn: Warn) => Promise<Outcome>;
};
export type Checker = ReturnType<typeof createChecker>;
