# NocBridge Career

A free, public, general-purpose career workspace — **not** NocBridge's corporate recruiting site. This release adapts the original personal job search dashboard into a static site for independent visitors.

## Deploy on GitHub and Netlify

1. Extract this archive. Create a **new** GitHub repository named `NocBridge-Career`. Do not upload the old `job-search-ai.zip`; it contains private settings and profile data. 
2. In Terminal, change into the extracted `nocbridge-career` directory (the one containing this README). To preserve the `public/`, `scripts/` and hidden `.github/` folders, use Git:

   ```sh
   git init
   git add .
   git commit -m "Launch NocBridge Career"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/NocBridge-Career.git
   git push -u origin main
   ```

   Replace YOUR-USERNAME with your GitHub username. Create the repository empty to avoid a conflicting initial commit.
3. In Netlify, import the GitHub repository as a new project. Build command: **leave empty**. Publish directory: **public**. The included `netlify.toml` sets this. Confirm the Netlify site opens and test the navigation.
4. In GitHub, open **Actions → Refresh public job catalog → Run workflow**. Allow Actions to run and, if necessary, ensure its repository workflow permissions permit committing catalog updates. The workflow also runs daily and on changes to its source configuration. Check its log for successful sources, then check that Netlify has deployed the new commit. If Netlify does not automatically deploy the bot commit, trigger a fresh production deploy of the latest branch.
5. Set your chosen Netlify site name. In Netlify Domain management, add **career.nocbridge.com** as the custom domain. At your authoritative DNS provider, follow Netlify's instructions to set the `career` CNAME to the assigned Netlify hostname. Wait for DNS and HTTPS verification. The proposed production canonical domain throughout the HTML, sitemap and robots file is `https://career.nocbridge.com`. If you choose another final domain, update all occurrences before submitting to search engines.
6. In Google Search Console, verify that exact site's ownership, add `sitemap.xml`, inspect the homepage and public tool URLs, and request indexing when the site is available. The listings and personal workspace intentionally use noindex. Do not submit the syndicated listings to Google Jobs.

## Features

- Job listings from approved public sources, with keyword, skill, company, category and location search, remote filters, source filters and sorting. Source links lead to the original posting. The initial feed is remote-focused; employer and broader job-board links offer additional places to search.
- Direct career-site directory using the original project's 35 employer board seeds. Their continued availability is not guaranteed.
- Application tracker, weekly application goals, manual entries, statuses and notes.
- Optional local career profile, transferable to the builders; export workspace JSON or clear local data.
- Resume and cover-letter editors with live preview, PDF, DOCX and print. Enter real information, review, then download. No watermarks. PDF uses standard Latin fonts; if characters cannot be encoded, use DOCX or browser print-to-PDF, which supports the device's installed fonts.
- Responsive layout, original NocBridge logo and favicon, SEO metadata, canonical routes, sitemap and robots.

## Public sources

The included refresh script uses Remotive and Remote OK's public feeds with attribution and a direct link to the original provider on listings. It does not republish job-description text, or submit listing data to third-party job aggregators. Review the source terms regularly: https://remotive.com/api and https://remoteok.com/terms. Run a manual refresh only when needed; the daily schedule is intended to avoid excessive API requests.

The initial public catalog is intentionally empty. Once the workflow succeeds, the actual fetched listings populate it. A failed source may retain its last successful listings for up to 48 hours and is labeled stale; expired stored listings are removed on refresh. Dates, locations and employment terms can change; check the original posting. No blanket claim of coverage of all jobs or job categories is made.

`scripts/employers.json` retains the original Greenhouse, Lever and Ashby connector configuration, with redistribution disabled. Only set an individual employer's `publish` flag to true after confirming you are authorized to republish that employer's postings and complying with its source terms. Otherwise, the employer is available as a direct career-board link.

## Privacy and scope

Nothing from the original personal profile, uploaded resumes, SQLite database, .env, virtual environment, API credentials or application history is included. This version does not call AI APIs and does not share visitor data across browsers. Keyword matching is a simple exact skills overlap, not an AI or hiring score. Data is stored in localStorage on the visitor's device, not encrypted or backed up by NocBridge. Do not use the app on shared browser profiles for sensitive notes. The JSON export is a readable private backup, not an import/sync feature.

The original personal FastAPI app can remain on your Mac, unchanged. A future hosted AI version should be designed separately with authentication, per-user data isolation, safe server-side key storage, quotas and explicit AI consent.

## Local development

The site requires no packages to render. On macOS, use a local Netlify-compatible server for clean routes, or serve `public/` using a static server and open the physical `*-page.html` files. The provided Netlify redirects handle clean paths in production.

Refresh the real feeds from a machine with normal internet access (Python 3.10+):
```sh
python3 scripts/refresh_jobs.py
```

Run offline checks:
```sh
python3 -m unittest discover -s tests -p 'test_*.py'
node tests/test-career.cjs
```
