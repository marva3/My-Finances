# Public launch status

Site: https://finances-zirabad.vercel.app

Production is public; previews retain Vercel protection. A public page does not grant access to financial records. Existing owner login remains valid. Each account sees only its own accounts, operations, budgets and backups.

## Email registration

- Native Supabase signup is enabled; email confirmation remains required.
- The former single-owner trigger is now a no-op. The bootstrap Edge Function responds 410.
- Form supports confirmation code or the exact project's Supabase confirmation URL. It never fetches arbitrary pasted URLs.
- Supabase built-in SMTP is a test service restricted to project team addresses. Public delivery requires custom SMTP. The tools in this session cannot update the managed Auth email settings. No email-confirmation bypass or auto-confirm was used.
- Set up sender SMTP in https://supabase.com/dashboard/project/gzddhjuixuklmhcahdcl/auth/smtp . Do not paste SMTP passwords into chat.
- Set Site URL and allowed redirects to https://finances-zirabad.vercel.app in https://supabase.com/dashboard/project/gzddhjuixuklmhcahdcl/auth/url-configuration . This is required for a smooth email-link return; copying a verification URL into the form is only a fallback.
- After setup, verify actual signup and delivery with a real address controlled by the tester, then verify signout/login. This end-to-end email step is still pending. Reserved example.com probe was rejected as an invalid address; it is not evidence of working delivery.
- Password recovery by email is not implemented in this version. Existing password changes require the current password.

## Telegram

Code is deployed but activation is pending BotFather. See TELEGRAM.md. Webhook secret and original-owner setup ID are stored on the server. Add only TELEGRAM_BOT_TOKEN to Vercel Production, redeploy, then use owner's Settings → Telegram → Connect. Until configured the webhook fails closed (503); no bot sends messages or has financial data access.

## Multi-user checks

`tests/sql/public-multiuser.sql` creates two synthetic accounts in a transaction, checks data and Storage isolation, validates version2 backup snapshots, and rolls back. Existing records are not changed. Backups are service-only and partitioned by owner_id. Historical single-owner backups contain only the original owner's records; new snapshots use per-user folders.

The backup worker is a sequential daily batch in Supabase. For large user counts, split work into paginated jobs before scaling traffic. Existing source remains in GitHub; Git automatic deploy is not connected because Vercel still needs the account's GitHub Login Connection. This release is uploaded explicitly through the authorized API.
