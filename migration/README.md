# SQL migrations

Drop any `*.sql` file here (sorted by filename).  
`pnpm migration` / `pnpm dev` runs **only new** files that are not yet recorded.

## Naming

```text
001_base_auth_tables.sql
002_add_posts.sql
003_add_post_index.sql
```

## Rules

- Use a numeric prefix so order is stable
- One logical change per file
- Prefer `IF NOT EXISTS` / guarded `ALTER` for safer re-runs on fresh DBs
- Never edit a file that already ran in shared environments — add a new file instead
