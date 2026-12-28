// email-validation.org for Payload 3: a config plugin that checks email addresses on the server when they are saved.
// Server only (see src/plugin.ts): import it in payload.config.ts, never in a client component.
export { DEFAULT_MESSAGE, DEFAULT_REFUSED, DEFAULT_UNCHECKED_MESSAGE, ENV, IP_HEADERS, PLUGIN_NAME, REFUSABLE, STATUSES, VERSION, } from './constants.js';
export { createPlugin, emailValidationOrg } from './plugin.js';
