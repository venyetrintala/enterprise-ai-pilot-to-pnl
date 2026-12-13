# enterprise-ai-pilot-to-pnl

Field-tested tools for getting enterprise AI into production.

Most enterprise AI stalls between a good demo and a measurable result.
This repo collects the templates, starters and checklists I use to close
that gap: scoring use cases, deploying MCP servers safely, running
Forward Deployed Engineering engagements, and proving value.

## What's here

| Folder | Use it when you need to... |
| --- | --- |
| [playbooks/](playbooks/) | run an FDE engagement or stand up an AI program |
| [templates/](templates/) | score a use case, model ROI, plan evals, check governance |
| [mcp/](mcp/) | ship an MCP server with auth, audit logs and rate limits |
| [skills/](skills/) | give an agent a repeatable review workflow |
| [evals/](evals/) | test model output before and after you change it |
| [snippets/](snippets/) | drop in fallback routing, cost metering, redaction |
| [examples/](examples/) | see the pieces working together end to end |

## Quick start

1. Score a use case: [`templates/use-case-scorecard/`](templates/use-case-scorecard/)
2. Stand up an MCP server: [`mcp/typescript-starter/`](mcp/typescript-starter/)
3. Plan the engagement: [`playbooks/fde-engagement/`](playbooks/fde-engagement/)

## Roadmap

- [x] Use-case scorecard: rubric, template and scoring script
- [x] MCP server starter: core server, sample tools and tests
- [ ] v0.1.0 — Enterprise MCP server starter with auth, audit logs and rate limits
- [ ] v0.2.0 — FDE engagement playbook
- [ ] v0.3.0 — AI use-case review agent skill
- [ ] v0.4.0 — Model fallback routing
- [ ] v0.5.0 — Token and cost metering

See [CHANGELOG.md](CHANGELOG.md) for what has shipped.

## About

Built by Venkat Yetrintala, technology executive focused on taking
enterprise AI from pilot to P&L. A personal project, written from scratch
on my own time. All examples use sample data.

Licensed under [Apache 2.0](LICENSE). See [NOTICE](NOTICE).
