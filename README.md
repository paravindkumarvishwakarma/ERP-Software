# Padam ERP

First release with a single local administrator, login, a home dashboard and a separate demo with sample data.

[Open the public demo](https://paravindkumarvishwakarma.github.io/ERP-Software/). Choose **Sign in as guest** to view sample figures. The GitHub Pages site does not accept credentials or connect to your local database.

## Run locally

Use Node.js 24. No package installation is needed. On Windows double-click **Start ERP.cmd** or run `node server.mjs` and visit http://127.0.0.1:4180/.

Select **Create admin account** on first use. Choose a password of at least 12 characters and save it in your password manager. Email recovery is unavailable. **Explore demo** works without signing in.

The SQLite account file lives under `%LOCALAPPDATA%\PadamERP` on Windows. Restarting the server ends all sessions. Remember me extends a session to up to seven days while the server is running.

This version runs on one PC. Do not expose it to the network. The overview is a starting layout. Sales, orders, inventory and invoices do not yet have transaction modules.

## Test

Run `node test.mjs` to check authentication using an isolated in-memory database on port 4181.
