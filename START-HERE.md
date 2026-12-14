# Start here

A guide for anyone new to enterprise AI: students, new graduates, or
engineers moving into AI work. It explains the ideas behind this repo,
the words people use, and how to learn by changing the code.

## The problem in one paragraph

Building an AI demo takes a weekend. Getting a company to rely on one takes
months, and most never make it. The demo was never the hard part. The hard
parts are choosing a problem worth solving, proving it saves more than it
costs, connecting it to real company systems safely, and getting people to
use it. Each tool in this repo tackles one of those.

## Words you'll see

| Term | What it means |
| --- | --- |
| **Pilot** | A small, time-limited trial with real users, run to decide whether to invest more |
| **P&L** | Profit and loss: the company's income minus its costs. "Pilot to P&L" means getting from a trial to a result that shows up in the numbers |
| **ROI** | Return on investment: what you gain compared with what you spend |
| **NPV** | Net present value: future gains and costs added up, with money later counted as worth less than money now |
| **Payback period** | How long until the gains cover the money spent to start |
| **Baseline** | How the work performs today, before AI. Without it you can't prove improvement |
| **Break-even** | The smallest improvement at which the project stops losing money |
| **FDE** | Forward Deployed Engineer: an engineer who works directly with a customer to get technology deployed and producing value |
| **LLM** | Large language model, such as Claude: the AI that reads and writes text |
| **MCP** | Model Context Protocol: an open standard for connecting AI assistants to tools and data. Think "USB-C for AI": one way to plug many tools in |
| **MCP server** | A program that offers tools (such as "search products") that an AI assistant can call |
| **Tool** | One action an MCP server offers, with a name, a description and an input schema |
| **Schema** | A precise description of what input is allowed: types, lengths, ranges |
| **stdio / HTTP** | Two ways to connect to an MCP server: stdio for a program on your own computer, HTTP for one on a network |
| **Audit log** | A record of who did what and when, so actions can be reviewed later |
| **Rate limit** | A cap on how often a client can call, to protect the system behind it |
| **Evals** | Tests for AI output quality, run before and after every change |

## How an MCP request flows

When you ask Claude a question and it decides to use the catalog server,
this happens:

```mermaid
sequenceDiagram
    participant U as You
    participant C as Claude (MCP client)
    participant H as HTTP layer (src/http.ts)
    participant G as Guard (src/server.ts)
    participant D as Data layer (src/catalog.ts)
    U->>C: "Find wireless products under $250"
    C->>H: tools/call search_products + API key
    H->>H: Check key (src/auth.ts)
    alt bad or missing key
        H-->>C: 401 Unauthorized (logged)
    end
    H->>G: Validated input
    G->>G: Rate limit (src/rateLimit.ts)
    G->>D: searchProducts(...)
    D-->>G: Matching products
    G->>G: Audit log entry (src/audit.ts)
    G-->>C: Structured results + text summary
    C-->>U: Answer in plain language
```

Each box is one file, and each file does one job. That separation is the
most reusable idea in the starter.

## A learning path

Go in this order; each step takes an hour or two.

1. **Run the scorecard** on its three examples and read one
   [summary](templates/use-case-scorecard/examples/summaries/). Ask yourself
   why the pricing agent is parked even though its value score is decent.
   (Answer: the gates. See [scorecard.md](templates/use-case-scorecard/scorecard.md).)
2. **Run the ROI model** and change one number at a time in the example:
   `realization`, then `adoption`, then `people_per_year`. Watch which one
   moves payback the most. That is the lesson most business cases miss.
3. **Run the MCP server locally** and connect it to Claude Desktop or Claude
   Code, following its [README](mcp/typescript-starter/README.md). Set
   `AUDIT_LOG_PATH=./audit.log` in the server's environment, ask Claude
   questions, and watch the audit log fill up.
4. **Read the tests** in `mcp/typescript-starter/test/`. Tests are the best
   documentation of what code is supposed to do.

## Exercises

Each exercise has a way to check you got it right.

### 1. Add a tool to the MCP server

Add `count_by_category`, which returns how many products are in each
category.

- Add a pure function to `src/catalog.ts` and a unit test for it.
- Register the tool in `src/server.ts`, wrapped in `guard(...)`, with an
  output schema and read-only annotations.
- **Check:** `pnpm test` passes, and the tool appears in `pnpm inspect`.

### 2. Model a use case of your own

Pick a process you know: grading assignments, answering an inbox,
reviewing pull requests.

- Copy `templates/roi-model/template.yaml` and fill it in with your best estimates.
- **Check:** can you name the one assumption that, if wrong, would make it
  lose money? That assumption is what a pilot should test first.

### 3. Break the security on purpose

In `test/http.test.ts`, write a test that tries to get around the
authentication: a key with different capitalization, a key with one
character changed, a request with no `Bearer` prefix.

- **Check:** every attempt should get a 401. If one doesn't, you found a
  bug; open an issue.

## Using an AI assistant to learn

Open the repo in Claude Code and ask it questions such as:

- "Explain how `guard` in src/server.ts works, line by line."
- "Why does the audit log redact some fields? Which ones?"
- "Walk me through what happens in roi.py when adoption is 0."

Then check its answers against the code and tests. Reading code critically,
including AI-written explanations, is the skill that matters most.
