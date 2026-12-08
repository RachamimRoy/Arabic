# Arabic
A web app for practicing Palestinian Arabic vocabulary through example sentences, Hebrew transliteration, and progress tracking.

## Worker security configuration

The Worker needs the existing D1 database binding named `DB` for progress storage and rate-limit counters.

Configure these values in Cloudflare Workers & Pages → your Worker → Settings → Variables and Secrets:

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

## Tests

Run the security tests with Node.js 20 or newer:

```sh
node --test
```
