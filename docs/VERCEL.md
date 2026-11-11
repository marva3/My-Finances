# Vercel hosting

Production: https://finances-zirabad.vercel.app

- Project: `finances` / `prj_nyL7pDqoRd2FXAoAaiAUbJif8QAm`
- Team: `zirabad` / `team_wGsTfZo8ij25asjD0Hs4mfwS`
- First deployment: `dpl_FXBmEX7i5DHebykaNhJpJ8WdbT6k`
- Application: v0.4.0
- Deployed source: `f52eb357887369fd6a80fd6ea874317eab9d300c`
- Build: `npm ci`, `npm run build`, static output `dist`, Node 24.
- Production is public. Vercel Authentication remains enabled for preview deployments only.

Vercel rejected Git import because the account has no GitHub Login Connection. The current release was uploaded from the reviewed GitHub source through the authenticated Vercel API. Automatic deployment on Git pushes is **not yet connected**. Connect GitHub in Vercel account settings, then connect `marva3/Marva-s-first-project` to this existing project; do not create a second project.

The database, authentication and daily financial backups remain in the existing Supabase **Finances** project. No service role secret is present in frontend source or Vercel env. The existing Sites deployment remains available as a fallback.

The owner-setup Edge Function still accepts the original Sites origin. The owner account already exists; sign-in, financial CRUD and backups use the regular Supabase API from either host. If first-owner provisioning ever needs to be repeated, update the allowed setup origin as part of that administrative procedure.
