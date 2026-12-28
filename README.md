# email-validation.org for Payload CMS

A Payload 3 config plugin that checks email addresses with the email-validation.org API when they are saved: in the
fields you choose, in auth collections' sign-ups and email changes, and in the form builder plugin's submissions. A
refused address gets one neutral message on its field (never the status the check found); a check that cannot be made
lets the save through unless you set `failClosed`.

Setup guide: https://email-validation.org/docs/guides/payload/.

## Where the API key lives

On the server only, in the environment:

| Variable | What | Default |
| --- | --- | --- |
| `EMAIL_VALIDATION_ORG_API_KEY` | The API key (dashboard → API keys; the "Validate addresses" permission is enough). Wins over the `apiKey` option. | none |
| `EMAIL_VALIDATION_ORG_REGION` | `eu` sends checks to the EU host (same keys and credits). Wins over the `region` option. With any other value than `us` and `eu`, a blank one too, nothing is checked. | `us` |

The key is read at each check (not when the config is built), goes only to `https://api.email-validation.org` or
`https://api-eu.email-validation.org` in the `Authorization: Bearer` header, and a redirect is never followed. Never
put it in a `NEXT_PUBLIC_` variable. Without a key nothing is sent, saves go through (fields with `failClosed` are
refused) and Payload's log gets one warning an hour.

## Install

**Payload 3.97.0 or later**, on a Node.js version it asks for: 22.23.5, 24.22.3 or 26.13.1, or a newer one of these lines. Older versions have [published
weaknesses](https://github.com/payloadcms/payload/security/advisories) of critical and high severity, in Payload
itself and not in this plugin. Have an older one? Update it first, together with your `@payloadcms/*` packages, all to
the same version.

Payload runs on Next.js. The package is ESM with its types:

```bash
npm install @email-validation/payload-plugin
```

```ts
// payload.config.ts
import { buildConfig } from 'payload';
import { formBuilderPlugin } from '@payloadcms/plugin-form-builder';
import { emailValidationOrg } from '@email-validation/payload-plugin';

export default buildConfig({
  // …
  plugins: [
    formBuilderPlugin({}),
    emailValidationOrg({
      fields: ['leads.email'],
      authCollections: ['customers'],
      formSubmissions: true,
      stopOnRemove: true,
      trustedIpHeader: 'x-real-ip',
    }),
  ],
});
```

Payload 2 is not supported: its admin panel bundles the config into the browser and runs field validation there.

### Options

| Option | What | Default |
| --- | --- | --- |
| `fields` | `<collection slug>.<field path>` entries to check, e.g. `leads.email`, `leads.contact.email` (named groups, named tabs, arrays; blocks as `<blocks field>.<block slug>.<field>`) | `[]` |
| `authCollections` | Auth collections whose own `email` is checked (sign-up, email change) | `[]` |
| `formSubmissions` | `true`, or `{ formsSlug, submissionsSlug }`: check the email fields of form builder submissions | off |
| `refuse` | Statuses refused (`invalid`, `disposable`, `catch_all`, `unknown`), a list or `'invalid, disposable'` | `['invalid', 'disposable']` |
| `stopOnRemove` | Also refuse every address whose action is `remove`, whatever its status: known spam traps and complainers, which are `valid` | `false` |
| `failClosed` | Refuse the address when the check cannot be made (no key, an API error, a time-out, a visitor cap reached) | `false` |
| `visitorLimit` | Paid checks one visitor may cause in an hour; `0` turns it off | `20` |
| `visitorHourlyTotal` | Paid checks all visitors together may cause in an hour; `0` turns it off | `500` |
| `trustedIpHeader` | The header your proxy or platform sets to the visitor's IP address: `cf-connecting-ip`, `x-real-ip` or `x-forwarded-for` (its last entry) | none |
| `isVisitor` | `(req) => boolean` (or a Promise of one): who is a visitor (see below) | see below |
| `message` | The message on a refused field | "This email address cannot be accepted. Please check it or use another one." |
| `uncheckedMessage` | The message when the check could not be made and `failClosed` is on | "This email address could not be checked right now. Please try again shortly." |
| `apiKey` | The key, if it cannot come from the environment | none |
| `region` | `'us'` or `'eu'` | `'us'` |

A typo (an unknown option, a status that does not exist, a `fields` entry that matches no Email, Text or Textarea
field) stops Payload at start instead of silently checking nothing.

## Which fields are checked

- **A field you opt in** (Email, Text or Textarea, anywhere: collections, globals, shared blocks):
  ```ts
  { name: 'email', type: 'email', custom: { 'email-validation-org': { check: true, refuse: ['invalid'], failClosed: false } } }
  ```
  `refuse` and `failClosed` there win over the plugin's; `check: false` wins over a `fields` entry.
- **A field named in `fields`.**
- **An auth collection's `email`** (`authCollections`). Payload adds that field after the plugins run and merges a field
  of the same name into it, so the plugin defines `email` with a `validate` that runs Payload's built-in email validation
  first; Payload's other email settings (required, unique, lower-casing) stay as they are.
- **Form builder submissions** (`formSubmissions`): a `beforeValidate` hook on the submissions collection reads the form
  and checks every value of an `email` block; the error points at `submissionData.<n>.value`. Put `emailValidationOrg()`
  after `formBuilderPlugin()` (the plugin also sets Payload's `order: 100`, which runs it last where Payload supports it).

The field's own `validate` (or Payload's built-in one) always runs first; only a value that passes it and looks like an
address is sent. No credit is spent when nothing could be refused (`refuse: []` without `stopOnRemove` and `failClosed`), when an update
keeps the address it had, or for an answer kept from the last hour: answers are kept in the server's memory for an hour
under an HMAC-SHA-256 of the host and the address (A to Z and the domain in lower case), keyed with a random secret made at start (never the
address itself; `unknown` answers are not kept). Payload does not validate draft saves (unless the collection's
`versions.drafts.validate` is on), so a draft is checked when it is published; with drafts the unchanged-address
shortcut is off, because the stored value may be a draft that was never checked. The `email` of an auth collection keeps
the shortcut, so an account with an address from before the plugin can still reset its password and change its name.

## Visitors and the caps

A visitor is any write that is not Payload's Local API and not a signed-in user Payload lets into the admin panel (as
Payload decides it: the user's collection's `access.admin` when it has one, else the collection is `admin.user`): a public
REST or GraphQL create (a form, a sign-up), a signed-in customer of another auth collection, or a customer in the same
`users` collection whom `access.admin` keeps out of the admin panel. A visitor causes
at most `visitorLimit` paid checks an hour and all visitors together at most `visitorHourlyTotal`; beyond a cap nothing is
sent and the check counts as not made (the save goes through unless `failClosed`). Admin users and the Local API are not
capped.

- Payload 3 runs inside Next.js, which gives no client IP address, so the plugin can tell visitors apart only by the
  header your proxy or platform sets: `trustedIpHeader`. Name only a header that the proxy in front of the site always
  overwrites (on Vercel `x-real-ip`, behind Cloudflare `cf-connecting-ip`, behind your own nginx the `x-forwarded-for`
  entry it appends). Without it, or when the header is missing or not an IP address, all such visitors share one cap and
  Payload's log says so once an hour.
- One visitor is an IPv4 address, or an IPv6 address's /64 (one subscriber's network). Counters are kept under a keyed
  hash, never the IP address (warnings name no visitor). At most 10,000 visitors are counted per hour; when that table is
  full a new visitor gets no paid check until the oldest count expires, so no stream of new addresses can push a counter
  out and reset a cap.
- The caps live in one server process's memory: with several instances (serverless, Vercel, a cluster) each has its own,
  and a cold start resets them. Set the key's "Daily credit cap" (dashboard → API keys) as the hard ceiling.
- The caps fail open, like a failed check: a visitor who uses up the total (or, without `trustedIpHeader`, the shared
  cap of 20 an hour) turns checking off for visitors until the hour ends; set `failClosed` where an unchecked address
  must never be saved.
- Your site's own server code (a Next.js server action, a route handler) that creates documents for visitors through the
  Local API is not capped by default: pass `isVisitor`, e.g. `isVisitor: (req) => !req.user`, and set its `req` headers.

## Server only

The key and the API call never reach the admin panel's browser bundle:

- Payload builds the admin panel's client config without `validate`, `hooks` and `custom` (payload 3.93.0
  `dist/fields/config/client.js`), and the plugin adds no admin components (nothing enters the import map).
- The check runs only where Payload's request (`req.payload`) exists and no `window` does; anywhere else it returns
  "valid" without a call.
- The admin panel's form state is built on the server on every change and calls `validate` with `event: 'onChange'`
  (`@payloadcms/ui` `addFieldStatePromise.js`); the plugin never calls the API then. Only a real create or update calls
  it (`event: 'submit'`), so typing costs nothing and the field shows the message after Save.
- Import the plugin only in `payload.config.ts`, never in a client component.

## Licence

MIT: see [LICENSE](LICENSE) (copyright Email Validation LLC).
