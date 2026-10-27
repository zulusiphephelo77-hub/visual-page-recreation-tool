<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Rules

- Application tables live in `public`, each with RLS enabled and explicit `GRANT`s in the same migration, because the Data API grants no default privileges and RLS alone leaves the table unreachable.
- Access is signed-in only — no `anon` grants — since every record surface sits behind the login gate; the pitch page at `/` needs no data.
- Roles live only in `public.user_roles`, read through the security-definer `has_role()` / `is_staff()` helpers, never on `profiles`, so a user cannot edit their own privileges.
- The signup trigger gives the first account ever created the `admin` role; keep that bootstrap until a real admin account exists, otherwise nobody can manage roles.
- Reads and writes go through the `createServerFn`s in `src/lib/dashboard.functions.ts` behind `requireSupabaseAuth`, so role checks and the stock/history pairing stay in one place instead of being repeatable from the browser.
- A stock change always happens together with a `stock_movements` row and a low-stock notification check; never update `stock.quantity` on its own.
- Protected screens go under `src/routes/_authenticated/` (the managed gate redirects to `/auth`); the public pitch page stays a top-level route so it remains shareable.
