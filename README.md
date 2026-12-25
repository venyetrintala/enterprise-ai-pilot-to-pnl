# enterprise-ai-pilot-to-pnl

[![CI](https://github.com/venyetrintala/enterprise-ai-pilot-to-pnl/actions/workflows/ci.yml/badge.svg)](https://github.com/venyetrintala/enterprise-ai-pilot-to-pnl/actions/workflows/ci.yml)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](LICENSE)
[![Security policy](https://img.shields.io/badge/security-policy-brightgreen.svg)](SECURITY.md)

Field-tested tools for taking enterprise AI from pilot to P&L.

Most enterprise AI stalls between a good demo and a measurable result.
This repo collects working tools for closing that gap: deciding which use
cases deserve money, proving they pay back, and connecting AI to company
systems in a way security teams will approve.

**New to these ideas?** Read [START-HERE.md](START-HERE.md) first: plain
explanations, a glossary, and hands-on exercises.

## What's here

| Tool | Use it to... | Language |
| --- | --- | --- |
| [Use-case scorecard](templates/use-case-scorecard/) | Decide Go, Pilot or Park for an AI idea, with the reasoning written down | Python |
| [ROI model](templates/roi-model/) | Put numbers on it: benefit range, full costs, NPV, payback, and the break-even the pilot must beat | Python |
| [Enterprise MCP server starter](mcp/typescript-starter/) | Give an AI assistant safe access to an internal system, with auth, audit logs and rate limits | TypeScript |
| [AI use-case review skill](skills/ai-use-case-review/) | Let Claude run the scorecard and ROI model for you and write a one-page Go / Pilot / Park memo | Agent skill |

They work as one flow:

```text
idea ──► scorecard ──► ROI model ──► pilot with exit criteria ──► MCP server in production
         (worth it?)    (pays back?)   (beat break-even?)            (secure, auditable)
```

## Quick start

```bash
git clone https://github.com/venyetrintala/enterprise-ai-pilot-to-pnl
cd enterprise-ai-pilot-to-pnl
pip install -r requirements.txt

# Score three sample use cases
python templates/use-case-scorecard/score.py templates/use-case-scorecard/examples/*.yaml

# Model the ROI of one of them
python templates/roi-model/roi.py templates/roi-model/examples/support-reply-drafting.yaml

# Run the MCP server's 53 tests (needs Node.js 20+ and pnpm)
cd mcp/typescript-starter && pnpm install && pnpm test
```

## Roadmap

- [x] Use-case scorecard: rubric, template and scoring script
- [x] ROI model: scenarios, payback, break-even, scorecard inputs
- [x] v0.1.0: Enterprise MCP server starter with auth, audit logs and rate limits
- [x] AI use-case review agent skill
- [ ] Evaluation harness and eval-set-builder skill
- [ ] Governance checklist and security-review-prep skill
- [ ] Executive readout skill: pilot results to a go/no-go memo
- [ ] FDE engagement playbook: discovery, data readiness, rollout and handoff
- [ ] Model fallback routing
- [ ] Token and cost metering per client

See [CHANGELOG.md](CHANGELOG.md) for what has shipped.

## About

Built by Venkat Yetrintala, technology executive focused on taking
enterprise AI from pilot to P&L. A personal project, written from scratch
on my own time. All examples use fictional data.

Licensed under [Apache 2.0](LICENSE). See [NOTICE](NOTICE).
