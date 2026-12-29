# OLX MCP

Tool inputs and responses live in src/tools, shared types in src/core, validation in src/validation and browser extraction in src/scrapers/olx.

Run `npm ci` to install, `npm run build` to compile and `npm run test:tools` for tool changes. For a scraper change run `npm test -- src/scrapers/olx/dom-extractors.test.ts`. Run `npm run ci` before landing.

Keep domain-specific behavior scoped to its portal. Colocate Vitest tests with TypeScript sources and run Prettier on touched files.

This fork is published as `@mtajchert/olx-mcp`. Upstream is `l-margiela/olx-mcp`. Keep `olx-pl-search-filters` (upstream PR #5) free of fork-only changes such as the package name, and port upstream PRs with their original author preserved.
