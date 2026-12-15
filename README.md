# Arabic
A web app for practicing Palestinian Arabic vocabulary through example sentences, Hebrew transliteration, and progress tracking.

## Worker security configuration

The live Worker needs the existing D1 database binding named `DB` for progress storage and rate-limit counters.

Configure these values in Cloudflare Workers & Pages → your live Worker → Settings → Variables and Secrets:

| Name | Type | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | Secret | Calls OpenAI for example generation, answer evaluation, and speech. |
| `ADMIN_GOOGLE_EMAIL` | Plain text | Exact Google email authorized to generate audio in the batch tool. Leave unset to disable Google admin access. |
| `ADMIN_TOKEN` | Secret | Optional compatibility access for the older audio pilot and batch clients. Use a random token of at least 32 characters. |
| `ENVIRONMENT` | Plain text | Set to `production` for the live Worker. |
| `ALLOW_LOCALHOST_ORIGIN` | Plain text | Leave unset or set to `false` in production. Set to `true` only on a separate development Worker where `ENVIRONMENT=development`. |

The only local development origin currently allowed is `http://localhost:8000`, and only when both development settings are present. Never enable the localhost origin on the production Worker.

For the batch tool, set `ADMIN_GOOGLE_EMAIL` on the production Worker to the Google account you will use. Open the audio batch page and select “Sign in with Google”. The Worker verifies the Google credential and issues a one hour admin session. The session is held in page memory. Sign in again after expiry or refresh. The existing Google OAuth client must allow the GitHub Pages origin `https://rachamimroy.github.io`.

The older audio pilot still supports `ADMIN_TOKEN`. Keep secrets out of source files, GitHub, query strings, and logs. Configure production and preview separately.

The per-IP, per-action limits are: example generation 5/minute, answer evaluation 30/minute, pilot speech 10/minute, bulk speech 20/minute. Rate limiting uses the `DB` binding. The batch tool waits between audio requests to stay below its limit.

## Audio storage

Bind a Cloudflare R2 bucket to the production Worker as `AUDIO_BUCKET` before deploying. New vocabulary audio is saved there immediately after generation and can be played through the Worker. Existing files in `audio/` on GitHub continue to work. The batch scanner checks both locations. ZIP export remains available for backup.

The bucket can remain private. Only the Worker binding needs access. Generation requires admin authorization and refuses to call OpenAI if the bucket is missing. To share the same new audio with Staging, bind the same bucket to the staging Worker as `AUDIO_BUCKET` and deploy the updated Worker there as well. Staging progress remains in its separate D1 database.

R2 has a free usage allowance and charges beyond it. Check the current Cloudflare pricing and account billing settings before enabling it.

## Staging environment

The test app is hosted separately at <https://arabic-test-5t1.pages.dev> from the `staging/separate-progress` branch. It reads the same vocabulary spreadsheet as the live app, but uses its own Worker (`arabic-staging-api`) and its own empty D1 database (`arabic-app-progress-staging`). Practice progress in Staging therefore does not change Production progress. The D1 database is on the existing Cloudflare account's free plan; usage remains subject to the plan's free quotas.

Staging is configured to avoid OpenAI charges: `DISABLE_OPENAI=true` makes answer checking use normalized listed translations rather than AI evaluation. Audio generation is not enabled/configured for Staging. This means Staging is suitable for checking the regular learning flow, but answer matching can be stricter than the live app and audio generation cannot be tested there.

The Cloudflare Worker for Staging must stay connected to branch `staging/separate-progress`, with the deploy command:

```sh
npx wrangler deploy --config wrangler.staging.toml
```

That config explicitly selects the staging Worker name, Staging Pages origin, and Staging D1 database. Keep it separate from the live Worker's configuration. No secret values belong in this repository.

## Tests

Run the security tests with Node.js 20 or newer:

```sh
node --test
```
