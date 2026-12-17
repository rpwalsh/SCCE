# @scce/ui — deprecated legacy surface

**Status: deprecated. Do not add features here.**

The canonical workbench is [`packages/workbench`](../workbench) (React/Relay,
served by the server at `/workbench/`; `/` redirects there). This package is
the older single-file surface plus the shared `workbench-model` module. It
remains only because two consumers still need it:

1. The static Pages export (`tools/export-static-workbench.mjs`, see
   `STATIC_PAGES.md`), which renders `renderWorkbench` as a static page that
   connects back to a loopback server.
2. The server, which serves `workbench-model.js` at `/ui/workbench-model.js`
   for that page and uses the developer-surface state helpers.

## Migration path

- New UI work goes in `packages/workbench`.
- When the Pages export is rebuilt on the workbench bundle, delete this
  package, remove `@scce/ui` from `packages/server/package.json`, drop it
  from the root build list, and remove the `/ui/workbench-model.js` route.
- Until then: bug fixes and decline/auth rendering parity only, so the legacy
  surface never shows a raw reason id or bypasses the token policy.
