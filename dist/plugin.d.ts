import { type Plugin } from 'payload';
import type { Fetch } from './api.ts';
import { type EmailValidationOrgOptions, type Env } from './policy.ts';
/** Runs the plugin after the others (so the form builder's collections exist), where Payload supports `order`. */
export declare const PLUGIN_ORDER = 100;
export interface PluginDeps {
    /** The environment; the process environment by default (read at each check, so a key set later is used). */
    env?: Env;
    fetch?: Fetch;
    now?: () => number;
    secret?: Buffer;
}
/** The plugin: `plugins: [emailValidationOrg({ fields: ['leads.email'] })]`. */
export declare function emailValidationOrg(options?: EmailValidationOrgOptions): Plugin;
export declare function createPlugin(options: EmailValidationOrgOptions, deps: PluginDeps): Plugin;
