# NocBridge Jobs — Global discovery upgrade

This is a **patch**, not a replacement for the whole GitHub repository. Copy it over your existing `NocBridge-jobs` repo; do not delete existing files. It does not include `public/jobs.json` or change the existing refresh workflow. Your refreshed public listings, site files and other career tools remain intact.

## Install

Extract the archive into Downloads. On your Mac:

```sh
cd ~/Downloads/NocBridge-jobs
git pull --ff-only origin main
cp -R ~/Downloads/nocbridge-jobs-global/. ./
git add public netlify tests GLOBAL-SEARCH-SETUP.md
git commit -m "Add global job discovery and partner search"
git push origin main
```

Netlify should deploy the new commit and the two Netlify Functions automatically. No packages or build command are needed. Publish directory remains `public`. Check Functions in the Netlify dashboard; see also `/api/job-context` on your own site. This endpoint returns approximate location and enabled market options, never secrets. If it is not deployed successfully, the browser falls back to manual market selection and the original public catalog.

## Activate authorized partners

All partner integrations are **disabled by default**. No API credential is included or exposed to browsers. Do not post keys to GitHub, to chat, or into public JS. Add them to Netlify's environment variables with Functions runtime access and redeploy. Obtain approval and appropriate usage limits for public operation before enabling any connector.

### Adzuna: larger, multi-country job-search coverage

- Developer portal: https://developer.adzuna.com/
- API terms: https://developer.adzuna.com/docs/terms_of_service
- The free key is for evaluation; ongoing commercial/public product usage can require written approval and a license. Confirm intended use as a free public branded job-search service and agree attribution, quotas, pricing, and allowed country markets before enabling.
- Add `ADZUNA_APP_ID`, `ADZUNA_APP_KEY`, `ADZUNA_MARKETS` (comma-separated approved ISO market codes, for example US,GB,CA), `ADZUNA_APPROVED=true`.
- Adzuna searches each selected market separately. The default near-me view passes approximate city to the provider; the country view broadens the search. Results show direct provider links and attribution. If coordinates are available, the nearest sort ranks the returned page by approximate straight-line distance. It does not globally rank the provider's entire matching inventory by distance.

### Jooble: regional job search with keyword

- US registration: https://jooble.org/api/about
- Docs: https://help.jooble.org/en/support/solutions/articles/60001448238-rest-api-documentation
- Register separate keys for each country that you want to enable. The included connector supports US, GB, DE, FR, CA, AU, IN and ZA endpoints; verify each regional endpoint and key with Jooble before activation.
- Add `JOOBLE_APPROVED=true` and country-specific keys, e.g. `JOOBLE_KEY_US` or `JOOBLE_KEY_GB`.
- Jooble requires a keyword, so blank searches won't use an invented keyword. The documented free allowance is currently 100 requests per day per country/key. Do not enable if that quota is incompatible with your expected public traffic. Provider quota errors show a friendly notice.

### USAJOBS: U.S. federal opportunities

- Request access: https://developer.usajobs.gov/apirequest/
- Add `USAJOBS_EMAIL`, `USAJOBS_API_KEY`, `USAJOBS_APPROVED=true` after accepting terms and confirming the intended use and limits.
- Lists publicly eligible U.S. federal opportunities. Unlike broad commercial sources, USAJOBS does not represent all U.S. jobs.

## How the experience works

- Default market: approximate visitor country/city from Netlify request context. No exact GPS requested. If no location is available, choose a market manually.
- The visitor may choose a different country, search the country as a whole, or use worldwide public feeds.
- Explicit title/location filters and the optional **Use my profile** button override the default. Only chosen search terms and location are submitted; contact details and full resume are not transmitted.
- Live searches happen on the server with secrets kept outside the public directory. Deliberate clicks/changes trigger partner searches rather than every typed letter. Netlify function configuration includes an IP-based rate limit, but this is not a site-wide spending cap. Check hosting quotas, API plans, upstream daily limits and billing settings before activation.
- The job feed already present on your site continues to work even if the partner service is unconfigured or temporarily down. Catalog numbers distinguish total loaded listings from filter matches; provider counts are separately labeled and may include duplicates. The worldwide view covers authorized public feeds, while partner searches are by market.
- Job listings from different providers are not counted as unique global vacancies. The application tracker, PDF builders, cover letters and profile are unchanged.
- This patch deliberately does not claim that ten million active vacancies are available. To achieve that target, secure licensed international feed access or contract for an indexed multi-market catalog, then build a database/search index with deduplication, expiry, geo-ranking and server pagination. No bulk harvesting of provider results is implemented.

## Checks

Run `node tests/global-search.test.mjs` (Node 18+). The offline test uses fictional fixtures only, never production listings or real credentials. Verify real provider behavior and deployed function routing after the keys and approvals are configured.
