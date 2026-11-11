// Obsolete private bootstrap endpoint. Public accounts use Supabase Auth signup.
Deno.serve(()=>Response.json({error:'Use the public registration form'},{status:410}));
