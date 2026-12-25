# Changelog

Newest first. Versions follow [Semantic Versioning](https://semver.org/).

## v0.2.0 (2026-12-24)

- AI use-case review agent skill: gathers the numbers, runs the bundled ROI model and scorecard, and writes a one-page Go / Pilot / Park memo; self-contained for Claude Code and Claude apps; worked example; tests keep its bundled scripts in sync with the repo's tools
- Scorecard and ROI model print "1 summary" rather than "1 summaries"
- Roadmap reorganized around the FDE lifecycle

## v0.1.0 (2026-12-20)

First public release.

- MCP starter security fixes from a review: failed-auth throttling per address (429 and no audit flooding), linear-time host parsing, no key details in startup or error messages (closes three CodeQL alerts)
- MCP starter: `pnpm start:http` works on Windows (`--http` flag); MCP Inspector pinned; TypeScript 7, Vitest 5, MCP SDK 1.32.3; 53 tests
- ROI model rejects fractional horizons and adoption lists longer than the horizon
- Dependabot keeps Node 22 and matching type definitions; CI actions updated
- README badges for CI, license and security policy
- ROI model: low/base/high scenarios with adoption ramp and realization, full build and run costs, NPV, ROI, payback, break-even improvement, suggested scorecard scores; worked example and 21 tests
- Use-case scorecard: new run-cost criterion; guidance on calibrating thresholds, pilot exit criteria and benefits reviews; examples linked to the ROI model
- START-HERE guide: glossary, MCP request-flow diagram, learning path and exercises
- README lists only shipped tools; placeholder folders removed (still on the roadmap); `requirements.txt` for the Python tools
- MCP starter: `ALLOWED_HOSTS` accepts full URLs and is case-insensitive; rejected hosts are written to the audit log; troubleshooting table in the README
- MCP server starter: API-key authentication (hashed keys, constant-time check, fails closed), JSON audit log with redaction, per-client token-bucket rate limits, HTTP transport with body limits and DNS rebinding protection, safe error handling, validated configuration, key generator, Dockerfile (non-root, health check); 48 tests; CI builds and checks the container
- MCP server starter (TypeScript): stdio server with `search_products`, `get_product` and `list_categories` over a fictional catalog; validated inputs, output schemas, read-only annotations; 22 unit and end-to-end tests; CI job for lint, test and build
- Use-case scorecard: 12-criterion rubric across Value, Feasibility, Risk and Adoption; YAML template; `score.py` with ranked table, one-page summaries, JSON output and decision gates; three sample use cases; tests
- Repo structure, README, license and CI
