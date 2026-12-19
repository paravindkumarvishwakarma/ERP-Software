# Padam ERP

[Open Padam ERP](https://paravindkumarvishwakarma.github.io/ERP-Software/). GitHub Pages uses Supabase for employee login. The local administrator database stays separate.

## Manage employees

Sign in as the administrator and open **Admin panel** on the home page. Select **Add employee**, enter a verified work email, name and unique password, and choose whether to activate access immediately. Share credentials privately. Employees can use **Change password** on their home page.

Use **Edit** for names and login emails, **Reset password** to replace a password, and **Deactivate** to block ERP access. The dashboard rechecks access every minute. A deactivated employee stays in the directory and can be reactivated. The panel excludes administrators and displays up to 1,000 employees. No automated invitations are sent.

## Roles and module access

Open **Admin panel → Roles & permissions** to create or edit a role. Sales team, Warehouse, Accounts and Operations manager are starting templates. Editing a shared role affects everyone assigned to it. Reassign employees before deleting a role.

Open **Employees → Access** to assign one role per person. Each module can inherit the role, be allowed explicitly or be blocked explicitly. Choose **No role** and inherit all four defaults to return someone to Home only. Inactive accounts cannot use their assignments. Administrator privileges are separate from module access.

Each module has View, Add, Edit and Delete. Existing module permissions give View only. A role uses checkboxes. Employee overrides use Role ✓ (inherited allow), Role – (inherited deny), Allow or Block. View is required for the other three actions. Individual exceptions stay saved when a role changes, even while View is blocked. Administrators have full access. Permissions apply to all records of the selected module.

The four modules support basic dated entries with a description and an amount in rupees or stock quantity. Dashboard cards show this month's sales in India time, open orders, inventory item count and pending invoices. These are independent lists, without accounting postings, stock movements or tax calculations. Deletion requires confirmation and is permanent. The database checks each operation. The interface refreshes within one minute or when a module opens.

## Activity Log

Administrators can open **Admin panel → Activity Log** or use Recent activity on Home. Search by employee name, email, record description or ID. Filter by module, action or inclusive dates in India time. Select a row for the before and after values. The first page refreshes every minute while open.

Logging starts when the migration is applied. A database trigger captures committed inserts, changed updates and deletes in erp_records. Changes without a signed-in user are labeled System. The log preserves record snapshots and the employee name, email and ID even if the source is later deleted. There is no automatic expiry. ERP clients have no permission to change history. This log does not track sign-ins or changes to employee accounts and roles.

## Hosted employee access

1. Use a dedicated Supabase project. Enable email and password sign-in, disable public signups, and set a minimum password length of 12. Keep the Data API enabled for the public schema.
2. Apply [the employee migration](supabase/migrations/202612190001_employees.sql) once in the SQL editor. It creates inactive profiles for existing and new Auth users. No browser role can edit access.
3. Set projectRef and publishableKey in employee-auth.js using the project reference and an sb_publishable_ key. Never commit a secret key, database password, employee roster or service role token. Publish the change on main.
4. Apply [the admin migration](supabase/migrations/202612190002_admin.sql). Deploy [manage-employees](supabase/functions/manage-employees/index.ts) as a Supabase Edge Function. The function verifies the caller with Auth and checks their active administrator profile before making privileged requests. Use the matching site origin for CORS.
5. Bootstrap the owner once in Supabase Authentication → Users. Match the owner's UUID in employees, set display_name, active and is_admin. Use the ERP admin panel for subsequent employee management.
6. Apply [the permissions migration](supabase/migrations/202612190003_permissions.sql) before publishing the roles interface.
7. Apply [the action policies and records migration](supabase/migrations/202612190004_actions.sql).
8. Apply [the activity log migration](supabase/migrations/202612190005_activity.sql).

The access token stays in memory until logout, page reload or expiry. Staff must sign in again after refreshing. Password resets are handled by the administrator. Future business tables must enforce the corresponding public.erp_can permissions.

## Run locally

Use Node.js 24. No package installation is needed. On Windows double-click **Start ERP.cmd** or run `node server.mjs` and visit http://127.0.0.1:4180/.

Select **Create admin account** on first use. Choose a password of at least 12 characters and save it in your password manager. Email recovery is unavailable. **Explore demo** works without signing in.

The SQLite account file lives under `%LOCALAPPDATA%\PadamERP` on Windows. Restarting the server ends all sessions. Remember me extends a session to up to seven days while the server is running.

The local version runs on one PC. Do not expose it to the network. Employee administration, roles and records are available on the hosted website only.

## Test

Run `node test.mjs` to check authentication using an isolated in-memory database on port 4181.

Run `node employee-test.mjs` for simulated Auth and profile responses. To check the SQL migration locally, install the test dependency with `npm install --no-save --package-lock=false @electric-sql/pglite@0.6.3` and run `node database-test.mjs`. This uses disposable PostgreSQL with simulated Auth roles.
