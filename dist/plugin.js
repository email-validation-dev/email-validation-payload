// The Payload 3 config plugin. It gives each opted-in Email, Text or Textarea field a `validate` that first runs the
// field's own validation (or Payload's built-in one), then checks the address with our API; it gives the auth
// collections named in `authCollections` the same check on their `email` field, and with `formSubmissions` it checks the
// email fields of the form builder plugin's submissions in a `beforeValidate` hook.
//
// Server only: Payload strips `validate`, `hooks` and `custom` from the config it sends the admin panel, the plugin has
// no admin components (nothing in the import map), and the check itself runs only where Payload's request (`req.payload`)
// exists and no `window` does. The admin panel's form state (built on the server on every change, `event: 'onChange'`)
// never calls the API: only a real create or update (`event: 'submit'`) does, so typing costs nothing.
import { ValidationError } from 'payload';
import { email as emailValidation, textarea as textareaValidation, text as textValidation } from 'payload/shared';
import { createChecker } from './checker.js';
import { FORM_BUILDER, PLUGIN_NAME } from './constants.js';
import { createMemory, lower } from './memory.js';
import { checkFieldOptions, checkOptions, connectionFrom, isCheckedType, ruleFor, settingsFrom, } from './policy.js';
import { visitorOf } from './visitor.js';
const BUILTIN = {
    email: emailValidation,
    text: textValidation,
    textarea: textareaValidation,
};
/** Marks a validate this plugin made, so applying the plugin twice does not check twice. */
const WRAPPED = Symbol.for('email-validation-org.validate');
/** Runs the plugin after the others (so the form builder's collections exist), where Payload supports `order`. */
export const PLUGIN_ORDER = 100;
/** The plugin: `plugins: [emailValidationOrg({ fields: ['leads.email'] })]`. */
export function emailValidationOrg(options = {}) {
    return createPlugin(options, {});
}
export function createPlugin(options, deps) {
    checkOptions(options);
    const settings = settingsFrom(options);
    const memory = createMemory({ now: deps.now, secret: deps.secret });
    const checker = createChecker({
        memory,
        settings,
        connection: () => connectionFrom(options, deps.env ?? process.env),
        fetch: deps.fetch,
        now: deps.now,
    });
    const warnFor = (req) => (message) => {
        const logger = req.payload?.logger;
        logger?.warn?.(message);
    };
    /** The check after the field's own validation passed: true, or the message to show. */
    async function checkField(value, o, rule) {
        if (typeof value !== 'string')
            return true;
        const req = o.req;
        if (!onServer(req))
            return true;
        // the admin panel's form state while someone types: never a paid check
        if (o.event === 'onChange')
            return true;
        // an update that keeps the address: nothing to check. Not with drafts: there the stored value can be a draft Payload
        // saved without validation, so publishing it unchanged must still check it. The address of an account is the exception:
        // Payload saves the account at a password reset too, and nobody is kept out for an address they already have.
        const before = o.previousValue;
        if (typeof before === 'string' && lower(before.trim()) === lower(value.trim())) {
            if (isAccountEmail(o, req) || !hasDrafts(o, req))
                return true;
        }
        const outcome = await checker.check(value, rule, await visitorOf(req, settings.trustedIpHeader, options.isVisitor), warnFor(req));
        return verdict(outcome);
    }
    const verdict = (outcome) => !outcome.refuse ? true : outcome.note === null ? settings.message : settings.uncheckedMessage;
    function wrap(field, rule) {
        const own = typeof field.validate === 'function' ? field.validate : undefined;
        const builtin = BUILTIN[String(field.type)];
        const validate = async (value, o) => {
            const base = own !== undefined
                ? await own(value, o)
                : builtin !== undefined
                    ? await builtin(value, { ...field, ...o })
                    : true;
            if (base !== true)
                return base;
            return checkField(value, o, rule);
        };
        return Object.assign(validate, { [WRAPPED]: true });
    }
    function walkFields(fields, prefix, ctx) {
        if (!Array.isArray(fields))
            return fields;
        let changed = false;
        const out = fields.map((f) => {
            const next = visit(f, prefix, ctx);
            if (next !== f)
                changed = true;
            return next;
        });
        return changed ? out : fields;
    }
    const join = (prefix, name) => (prefix === '' ? name : `${prefix}.${name}`);
    const named = (f) => typeof f.name === 'string' && f.name !== '';
    const withChild = (f, key, next) => (next === f[key] ? f : { ...f, [key]: next });
    function visit(field, prefix, ctx) {
        if (field === null || typeof field !== 'object')
            return field;
        const f = field;
        const path = named(f) ? join(prefix, f.name) : prefix;
        switch (f.type) {
            case 'group':
            case 'array':
                return withChild(f, 'fields', walkFields(f.fields, path, ctx));
            case 'row':
            case 'collapsible':
                return withChild(f, 'fields', walkFields(f.fields, prefix, ctx));
            case 'tabs': {
                if (!Array.isArray(f.tabs))
                    return f;
                let changed = false;
                const tabs = f.tabs.map((tab) => {
                    if (tab === null || typeof tab !== 'object')
                        return tab;
                    const t = tab;
                    const next = withChild(t, 'fields', walkFields(t.fields, named(t) ? join(prefix, t.name) : prefix, ctx));
                    if (next !== t)
                        changed = true;
                    return next;
                });
                return changed ? { ...f, tabs } : f;
            }
            case 'blocks': {
                if (!Array.isArray(f.blocks))
                    return f;
                let changed = false;
                const blocks = f.blocks.map((block) => {
                    if (block === null || typeof block !== 'object')
                        return block;
                    const b = block;
                    const next = withChild(b, 'fields', walkFields(b.fields, join(path, String(b.slug)), ctx));
                    if (next !== b)
                        changed = true;
                    return next;
                });
                return changed ? { ...f, blocks } : f;
            }
        }
        if (!isCheckedType(f.type) || !named(f))
            return f;
        const raw = f.custom?.[PLUGIN_NAME];
        if (raw !== undefined)
            checkFieldOptions(raw, `${ctx.where}.${path}`);
        const own = raw;
        const listed = ctx.listed.has(path);
        if (listed)
            ctx.matched.add(path);
        // `check: false` on the field wins over the plugin's `fields` list
        if (own?.check === false || (own?.check !== true && !listed))
            return f;
        // its value is a list, which no check reads
        if (f.hasMany === true) {
            throw new Error(`email-validation-org: "${ctx.where}.${path}" holds several values (hasMany), which is not checked. ` +
                'Use an array field with one email field instead.');
        }
        if (f.validate?.[WRAPPED] === true)
            return f;
        return { ...f, validate: wrap(f, ruleFor(own, settings)) };
    }
    const plugin = (incoming) => {
        const config = incoming;
        const collections = Array.isArray(config.collections) ? config.collections : [];
        const byCollection = new Map();
        for (const entry of options.fields ?? []) {
            const dot = entry.indexOf('.');
            const slug = entry.slice(0, dot);
            const set = byCollection.get(slug) ?? new Set();
            set.add(entry.slice(dot + 1));
            byCollection.set(slug, set);
        }
        const auth = new Set(options.authCollections ?? []);
        for (const slug of [...byCollection.keys(), ...auth]) {
            if (!collections.some((c) => c.slug === slug)) {
                throw new Error(`email-validation-org: there is no collection "${slug}" (fields, authCollections).`);
            }
        }
        const nextCollections = collections.map((collection) => {
            const slug = String(collection.slug);
            const listed = byCollection.get(slug) ?? new Set();
            const ctx = { where: `collections.${slug}`, listed, matched: new Set(), slug };
            let fields = walkFields(collection.fields, '', ctx);
            if (auth.has(slug))
                fields = authEmail(collection, fields, ctx);
            for (const path of listed) {
                if (!ctx.matched.has(path)) {
                    const hint = collection.auth ? ' (an auth collection’s own email: authCollections)' : '';
                    throw new Error(`email-validation-org: fields: "${slug}.${path}" is not an email, text or textarea field${hint}.`);
                }
            }
            return fields === collection.fields ? collection : { ...collection, fields };
        });
        const submissions = formSubmissions(nextCollections);
        const walkOthers = (list, kind) => Array.isArray(list)
            ? list.map((item) => {
                const ctx = {
                    where: `${kind}.${String(item.slug)}`,
                    listed: new Set(),
                    matched: new Set(),
                    slug: '',
                };
                return withChild(item, 'fields', walkFields(item.fields, '', ctx));
            })
            : list;
        return {
            ...config,
            collections: submissions,
            ...(config.globals !== undefined ? { globals: walkOthers(config.globals, 'globals') } : {}),
            ...(config.blocks !== undefined ? { blocks: walkOthers(config.blocks, 'blocks') } : {}),
        };
    };
    /**
     * The auth collection's `email`: Payload adds it after the plugins run, merging a field of the same name the collection
     * defines into its own (the defined `validate` wins). So the plugin defines one whose validate runs Payload's built-in
     * email validation and then the check, unless the collection already defines `email` (then that one is wrapped).
     */
    function authEmail(collection, fields, ctx) {
        const authOption = collection.auth;
        if (authOption === undefined || authOption === false || authOption === null) {
            throw new Error(`email-validation-org: authCollections: "${ctx.slug}" is not an auth collection.`);
        }
        const local = typeof authOption === 'object' ? authOption.disableLocalStrategy : undefined;
        // `disableLocalStrategy: { enableFields: true }` keeps the email field (payload 3.93.0 getAuthFields.js)
        const keepsFields = local !== null && typeof local === 'object' && local.enableFields === true;
        if (local && !keepsFields) {
            throw new Error(`email-validation-org: authCollections: "${ctx.slug}" has no email sign-in (disableLocalStrategy).`);
        }
        const list = Array.isArray(fields) ? fields : [];
        const index = list.findIndex((f) => f !== null && typeof f === 'object' && f.name === 'email');
        const rule = ruleFor(undefined, settings);
        if (index === -1) {
            // Payload's own translated label: a label set here wins over the base field's in the merge
            const label = ({ t }) => t('general:email');
            return [...list, { name: 'email', type: 'email', label, validate: wrap({ type: 'email' }, rule) }];
        }
        const existing = list[index];
        if (existing.validate?.[WRAPPED] === true)
            return list;
        const own = existing.custom?.[PLUGIN_NAME];
        const next = {
            ...existing,
            type: existing.type ?? 'email',
            validate: wrap({ type: 'email', ...existing }, ruleFor(own, settings)),
        };
        return list.map((f, i) => (i === index ? next : f));
    }
    /** With `formSubmissions`, the submissions collection gets the hook that checks its email fields. */
    function formSubmissions(collections) {
        if (options.formSubmissions === undefined || options.formSubmissions === false)
            return collections;
        const slugs = options.formSubmissions === true ? {} : options.formSubmissions;
        const formsSlug = slugs.formsSlug ?? FORM_BUILDER.formsSlug;
        const submissionsSlug = slugs.submissionsSlug ?? FORM_BUILDER.submissionsSlug;
        const index = collections.findIndex((c) => c.slug === submissionsSlug);
        if (index === -1) {
            throw new Error(`email-validation-org: formSubmissions: there is no collection "${submissionsSlug}". Add formBuilderPlugin() ` +
                'before emailValidationOrg() in plugins, or pass its slugs.');
        }
        const collection = collections[index];
        const hooks = collection.hooks ?? {};
        const before = Array.isArray(hooks.beforeValidate) ? hooks.beforeValidate : [];
        if (before.some((h) => h[WRAPPED] === true))
            return collections;
        const hook = Object.assign(submissionHook(formsSlug, submissionsSlug), { [WRAPPED]: true });
        const next = { ...collection, hooks: { ...hooks, beforeValidate: [...before, hook] } };
        return collections.map((c, i) => (i === index ? next : c));
    }
    function submissionHook(formsSlug, submissionsSlug) {
        const rule = ruleFor(undefined, settings);
        return async (args) => {
            const { data, operation, req } = args;
            if (operation !== 'create' || data === undefined || !onServer(req))
                return data;
            const items = data.submissionData;
            if (!Array.isArray(items) || items.length === 0)
                return data;
            const form = data.form;
            const formId = form !== null && typeof form === 'object' ? form.id : form;
            if (typeof formId !== 'string' && typeof formId !== 'number')
                return data;
            let doc;
            try {
                const payload = req.payload;
                doc = await payload.findByID({ collection: formsSlug, id: formId, depth: 0, req, overrideAccess: true });
            }
            catch {
                // the form builder's own validation refuses a submission to a form that does not exist
                return data;
            }
            const emailNames = new Set((Array.isArray(doc.fields) ? doc.fields : [])
                .filter((b) => b !== null && b.blockType === FORM_BUILDER.emailBlockType && typeof b.name === 'string')
                .map((b) => b.name));
            if (emailNames.size === 0)
                return data;
            const visitor = await visitorOf(req, settings.trustedIpHeader, options.isVisitor);
            const errors = [];
            for (const [i, item] of items.entries()) {
                if (item === null || typeof item !== 'object')
                    continue;
                const { field, value } = item;
                if (typeof field !== 'string' || !emailNames.has(field) || typeof value !== 'string')
                    continue;
                const message = verdict(await checker.check(value, rule, visitor, warnFor(req)));
                if (message !== true)
                    errors.push({ message, path: `submissionData.${i}.value` });
            }
            if (errors.length > 0) {
                throw new ValidationError({ collection: submissionsSlug, errors }, req.t);
            }
            return data;
        };
    }
    return Object.assign(plugin, { slug: PLUGIN_NAME, order: PLUGIN_ORDER });
}
/** The config of the collection being saved, if any. */
function collectionOf(o, req) {
    const collections = req.payload
        ?.collections;
    return typeof o.collectionSlug === 'string' ? collections?.[o.collectionSlug]?.config : undefined;
}
/** True for an auth collection's own `email`, which its accounts sign in with. */
function isAccountEmail(o, req) {
    const path = Array.isArray(o.path) ? o.path.join('.') : o.path;
    return path === 'email' && Boolean(collectionOf(o, req)?.auth);
}
/** True when the document being saved can have drafts: its data carries `_status`, or its collection has drafts. */
function hasDrafts(o, req) {
    const data = o.data;
    if (data !== null && typeof data === 'object' && '_status' in data)
        return true;
    const versions = collectionOf(o, req)?.versions;
    return versions !== null && typeof versions === 'object' && Boolean(versions.drafts);
}
/** Payload's request on the server: never in a browser, and only with the Payload instance attached. */
function onServer(req) {
    if (typeof globalThis.window !== 'undefined')
        return false;
    return (req !== undefined && req !== null && typeof req === 'object' && req.payload !== undefined && req.payload !== null);
}
