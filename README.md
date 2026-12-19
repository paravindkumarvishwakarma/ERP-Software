# Padam ERP

[Open Padam ERP](https://paravindkumarvishwakarma.github.io/ERP-Software/). GitHub Pages uses Supabase for employee login. The local administrator database stays separate.

To onboard employees in the configured project, start at step 4 in [Authentication → Users](https://supabase.com/dashboard/project/yydhkunsabntblfgraqd/auth/users).

## Hosted employee access

1. Use a dedicated Supabase project. Enable email and password sign-in, disable public signups, and set a minimum password length of 12. Keep the Data API enabled for the public schema.
2. Apply [the employee migration](supabase/migrations/202612190001_employees.sql) once in the SQL editor. It creates inactive profiles for existing and new Auth users. No browser role can edit access.
3. Set projectRef and publishableKey in employee-auth.js using the project reference and an sb_publishable_ key. Never commit a secret key, database password, employee roster or service role token. Publish the change on main.
4. In Supabase Authentication → Users, create each employee with their verified work address and a unique temporary password. Confirm the address only after checking ownership. In Table Editor → employees, match the Auth user UUID, set display_name and activate the row. Share temporary credentials privately and have each employee select **Change password** after signing in.
5. To revoke access set active to false, then ban or remove the Auth user. The profile query checks approval on every read. The dashboard checks again every minute. Deleting a user deletes the linked profile.

The access token stays in memory until logout, page reload or expiry. Staff must sign in again after refreshing. Password resets are handled by the administrator. Future business tables need their own row-level policies for active employees. The current dashboard contains no company transaction data.

## Run locally

Use Node.js 24. No package installation is needed. On Windows double-click **Start ERP.cmd** or run `node server.mjs` and visit http://127.0.0.1:4180/.

Select **Create admin account** on first use. Choose a password of at least 12 characters and save it in your password manager. Email recovery is unavailable. **Explore demo** works without signing in.

The SQLite account file lives under `%LOCALAPPDATA%\PadamERP` on Windows. Restarting the server ends all sessions. Remember me extends a session to up to seven days while the server is running.

This version runs on one PC. Do not expose it to the network. The overview is a starting layout. Sales, orders, inventory and invoices do not yet have transaction modules.

## Test

Run `node test.mjs` to check authentication using an isolated in-memory database on port 4181.

Run `node employee-test.mjs` for simulated Auth and profile responses. To check the SQL migration locally, install the test dependency with `npm install --no-save --package-lock=false @electric-sql/pglite@0.6.3` and run `node database-test.mjs`. This uses disposable PostgreSQL with simulated Auth roles.
