## Summary

<!-- Describe what this PR changes and why. Link any related issues. -->

## Type of Change

- [ ] Bug fix
- [ ] Feature / Module enhancement
- [ ] DevOps / Infrastructure / CI
- [ ] Documentation

## Checklist

- [ ] `npm run prisma:generate --workspace=server` and `npm run check` pass locally
- [ ] `npm run env:check` passes (all new env vars documented in `.env.example` files)
- [ ] Database migrations (if any) are backward-compatible and tested with `prisma migrate deploy`
- [ ] No `.env`, secrets, dumps, or large binary artifacts committed
- [ ] Relevant documentation updated (`docs/` or `README.md`)
