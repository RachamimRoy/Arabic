# Arabic
A web app for practicing Palestinian Arabic vocabulary through example sentences, Hebrew transliteration, and progress tracking.

## Worker security configuration

The live Worker needs the existing D1 database binding named `DB` for progress storage and rate-limit counters.

Configure these values in Cloudflare Workers & Pages → your live Worker → Settings → Variables and Secrets:

| Name | Type | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | Secret | Calls OpenAI for example generation, answer evaluation, and speech. |
| `ADMIN_TOKEN` | Secret | Authorizes pilot and bulk audio generation. Use a randomly generated token of at least 32 characters. |
| `ENVIRONMENT` | Plain text | Set to `production` for the live Worker. |
| `ALLOW_LOCALHOST_ORIGIN` | Plain text | Leave unset or set to `false` in production. Set to `true` only on a separate development Worker where `ENVIRONMENT=development`. |

The only local development origin currently allowed is `http://localhost:8000`, and only when both development settings are present. Never enable the localhost origin on the production Worker.

Generate a compatible 64-character token locally in PowerShell, then add the output to Cloudflare as a secret:

```powershell
[Convert]::ToHexString([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
```

Keep `ADMIN_TOKEN` out of source files, GitHub, query strings, and logs. The audio pilot and batch pages ask for it at runtime and keep it only in page memory. Configure production and preview secrets separately in Cloudflare.

The per-IP, per-action limits are: example generation 5/minute, answer evaluation 30/minute, pilot speech 10/minute, bulk speech 20/minute. Rate limiting uses the `DB` binding. The batch tool waits between audio requests to stay below its limit.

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
