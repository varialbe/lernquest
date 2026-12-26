# LernQuest

**An open-source, self-hosted learning app that turns lecture notes into quizzes, flashcards and a knowledge graph, using an automated Codex pipeline.**

🏆 **1st place at the [AI Builders Demo Night](https://luma.com/ky2m1r6o)** by TUM.ai and explaino, Munich, 17 December 2026 ([details](#1st-place-at-ai-builders-demo-night))

[Live demo, no account needed](https://lernquest.app/demo) · [App](https://lernquest.app) · [How Codex is used](#how-codex-is-used) · [Engine beta](#beta-bring-your-own-material) · [Self-hosting](#run-it-locally) · [Betriebsdoku (Deutsch)](docs/BETRIEB.md)

![Overview with the next level, modules, daily goal and quests](docs/images/overview.png)

I built LernQuest for three first-year computer science courses at TUM: Discrete Structures (DS), Introduction to Programming (EIP) and Computer Architecture (ERA). Every night it checks my notes repository for new lectures. Codex writes the learning material, further Codex runs review and test it, and the result goes live in the app.

## Features

- **Learning path:** four levels per lecture plus a real-world practice level
- **Targeted practice:** spaced repetition, weak-spot rounds and timed mock exams
- **Knowledge base:** a glossary for each lecture, flashcards and a prerequisite graph
- **Interactive labs:** graphs, CPU caches and Java
- **Playing together:** duels, leagues and live rounds for a lecture hall
- **German and English**, as an installable web app with offline support, plus an iOS build

| Learning path | Graph lab |
|---|---|
| ![Lecture list and levels of the learning path](docs/images/learning-path.png) | ![Shortest path in the interactive graph lab](docs/images/graph-lab.png) |

![Knowledge gaps and due reviews, shown with demo data](docs/images/knowledge-gaps.png)

*The screenshots show seeded test data and demo data, not real users.*

## How Codex is used

Codex is a working part of the product. The pipeline calls [`codex exec`](pipeline/src/codex.ts) non-interactively with a read-only sandbox setting and a JSON schema for the output.

```mermaid
flowchart LR
  notes["New lecture notes<br/>(private Git repo)"] --> gen["Codex<br/>writes questions"]
  gen --> review["Codex<br/>reviews every question"]
  review --> gate{"Quality gate"}
  gate -->|fails| repair["Codex repairs<br/>(max. 2 attempts)"]
  repair --> gate
  gate -->|passes| know["Codex writes glossary<br/>and prerequisites"]
  know --> tr["Codex translates<br/>to English"]
  tr --> app["Git commit<br/>and app"]
```

1. **Trigger:** n8n starts the pipeline at midnight. It compares the notes repository with the last processed commit.
2. **Generate and review:** one Codex run writes the unit. A second run checks each question against the notes, then fixes or removes bad ones.
3. **Quality gate:** calculation, algorithm and code questions can come with a Python script that recomputes the answer. A separate Codex run also solves the questions blind, without seeing the lecture.
4. **Repair or drop:** failed questions are regenerated and tested again. After two failed attempts they are dropped.
5. **Publish:** Zod validates the content, which is then committed to Git and imported into the app.

The code is in [`pipeline/src`](pipeline/src), the prompts are in [`pipeline/prompts`](pipeline/prompts). Model and reasoning effort are configurable in `.env`.

## Beta: bring your own material

The LernQuest Engine opens the app up beyond the three TUM courses. Every account gets its own space, uploads its own material and can invite others by link to learn with it.

- **Upload:** Markdown, text, PDF, Word, PowerPoint and OpenDocument files
- **Processing:** Codex turns each file into questions, a practice level and a knowledge base. File conversion and generated check scripts run in a Docker sandbox without network access.
- **Private by default:** only members of a space can see its content, and leagues and duels stay between people who share a space

**Try it:** [dev.lernquest.app](https://dev.lernquest.app). Uploading requires an invite code and is limited to three files a day. Uploaded material is processed with OpenAI models, and generated content is currently in German only.

**Code:** the [`feat/engine`](https://github.com/varialbe/lernquest/tree/feat/engine) branch, under the same license as `main`. The design is described in [`docs/ENGINE.md`](https://github.com/varialbe/lernquest/blob/feat/engine/docs/ENGINE.md) (German). It is not part of lernquest.app yet and has no regular users so far.

## Status and usage

LernQuest is at an early stage and is maintained by one person. Figures from the production database on **26 December 2026**, excluding admin and test accounts:

| Usage | |
|---|---:|
| Registered accounts | 12 |
| Accounts seen in the last 30 days | 6 |
| Accounts that have answered quiz questions | 1 |
| Quiz answers (most recent: 4 November 2026) | 113 |

| Pipeline and content | |
|---|---:|
| Lectures turned into units | 56 |
| Levels | 280 |
| Active questions | 3,015 |
| Successful pipeline runs since 30 October 2026 | 27 |

So the pipeline runs regularly, while regular use by other students is still ahead.

## 1st place at AI Builders Demo Night

LernQuest won first place at the [AI Builders Demo Night: Memory, Knowledge Transfer & Learning](https://luma.com/ky2m1r6o), hosted by TUM.ai and explaino at the TUM.ai Homebase in Munich on 17 December 2026. The jury selected it "for an outstanding live pitch". The event page lists 132 attendees.

I presented the open-source, self-hosted approach and the Codex pipeline. You can click through the [interactive demo](https://lernquest.app/demo) yourself.

<img src="docs/images/demo-night-certificate.jpg" alt="Certificate of Achievement: 1st place, awarded to Mateen for LernQuest" width="640">

## Run it locally

You need Node.js 22 or newer and pnpm 10. The existing content is included, so you don't need Codex to try the app.

```bash
git clone https://github.com/varialbe/lernquest.git
cd lernquest
pnpm install
pnpm seed        # creates accounts, passwords are written to CREDENTIALS.local.md
pnpm dev:api     # terminal 1
pnpm dev:web     # terminal 2, then open http://127.0.0.1:5173
```

To generate content from your own notes, install and sign in to the Codex CLI, copy `.env.example` to `.env` and adjust at least `DATABASE_PATH`, `STUDIUM_REPO`, `STUDIUM_DIRS`, `LERNQUEST_REPO` and `GIT_PUSH`. Preview a run with `pnpm pipeline dry-run`. On `main`, the modules are fixed to DS, EIP and ERA. The [engine beta](#beta-bring-your-own-material) removes that limit.

The [operations guide](docs/BETRIEB.md) (German) covers the production setup with systemd, Apache, n8n and backups.

## Development

```bash
pnpm test
pnpm typecheck
```

| Folder | Contents |
|---|---|
| `apps/web` | React, Vite, Tailwind, PWA and Capacitor for iOS |
| `apps/api` | Fastify, Drizzle and SQLite |
| `pipeline` | Codex pipeline, prompts and quality gate |
| `packages/shared` | Shared Zod schemas and game rules |
| `content`, `wissen` | Generated questions and knowledge base |

Bug reports and pull requests are welcome.

## Also by me

[**Inbox MCP**](https://github.com/varialbe/inbox-mcp) is an MCP server that gives ChatGPT and Claude access to your own inboxes on German housing portals. It is based on [flatsearch](https://github.com/alwinpaul1/flatsearch) by alwinpaul1 and includes an optional sandboxed Codex agent for lookups.

## License

The source code is licensed under the [GNU AGPL v3.0](LICENSE) (`AGPL-3.0-only`). If you run a modified version as a network service, you must offer its users the source code.

The learning material in `content/`, `wissen/` and `apps/web/src/features/demo/fixtures/` is **not** covered by that license. It was generated from personal notes on TUM lectures, and no license is granted for reusing it. LernQuest is not an official TUM project.
