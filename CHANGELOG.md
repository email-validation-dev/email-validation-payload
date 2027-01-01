# Changelog

## [1.0.3] - 2027-01-01

- The instructions in the download now install the package from npm. No change in the code. Please update to
  1.0.3.

## [1.0.2] - 2026-12-31

- Security fixes. Please update to 1.0.2.

## [1.0.1] - 2026-12-28

- Comments only. No change in behaviour.

## [1.0.0] - 2026-12-23

- Needs Payload 3.97.0 or later.
- A Payload 3 config plugin, `emailValidationOrg(options)`: checks Email, Text and Textarea fields opted in with
  `custom: { 'email-validation-org': { check: true } }` or named in `fields`, auth collections' `email`
  (`authCollections`) and the form builder plugin's email fields (`formSubmissions`).
- `stopOnRemove: true` also refuses every address whose action is `remove`, such as a known spam trap, which is `valid`.
  Off when not set.
- Runs the field's own or Payload's built-in validation first; one neutral message for a refused address (never the
  status); a check that cannot be made lets the save through unless `failClosed`.
- Server only: no admin components; the API is never called from the admin panel's form state (`event: 'onChange'`) or
  where a `window` exists.
- Saves of one address at the same moment share one check, so it is paid once.
- A region that is neither `us` nor `eu`, or set but empty, checks nothing and says so in the log.
- The key from `EMAIL_VALIDATION_ORG_API_KEY`, only to our two API hosts, no redirects; answers kept an hour under a keyed
  hash (`unknown` not kept); visitors capped per IPv4 address or IPv6 /64 (`visitorLimit`, 20 an hour) and in total
  (`visitorHourlyTotal`, 500 an hour), with a counter table that cannot be flushed to reset a cap.
