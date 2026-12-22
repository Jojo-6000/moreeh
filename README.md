# Moreeh

Admin dashboard for J@rd and future apps: https://moreeh.aurocene.com

- Sign in with an admin account. No secret keys live here: every action is checked by the app's server.
- To connect another app, open **Help → Connect a new app** in Moreeh, or use the files in `connector/`:
  - `connector/setup.sql` — run once in the app's Supabase SQL Editor.
  - `connector/moreeh/index.ts` — deploy as the Edge Function `moreeh` (Verify JWT off).

## Files

- `index.html` holds the styles and security policy, `app.js` the dashboard, `vendor/` a fixed copy of the sign-in library.
- When you change `app.js`, raise the number in `app.js?v=…` in `index.html` so browsers pick it up.

## Tests

They run the real page in a browser with a pretend server, so no real account is touched:

    pip install playwright && playwright install chromium
    python3 tests/test_dashboard.py

GitHub runs them on every pull request.
