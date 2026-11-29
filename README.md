# Musca

**Spiders crawl the web. Musca flies through it.**

Musca is a small, fast neural agent for the browser that is not a language model. It learns how
the web behaves (forms, lists, navigation, sign-in, the requests a page sends) and plans
inside that learned model before every action. Given a task on a site it has never seen, it
works out the steps itself instead of following a script someone wrote.

## Idea

- **A world model of the web.** Given a page and an action, predict the next page. It is
  trained on `(before, action, after)` transitions, which label themselves: every action
  anyone takes is a training example.
- **Planning, not recall.** A search (MCTS) runs inside the learned model and picks the action
  that moves the page closest to the goal. An empty required field that hides `Next`, the
  wrong starting page, an expired session: each is worked out from the model, not from a rule.
- **Requests are actions.** A request the page sent (GraphQL, XHR) is a candidate action next
  to a click, and the planner takes it when it reaches the goal sooner.
- **Shared memory that informs.** What one user's agent learns about a site (its states,
  transitions and endpoints, never their data) becomes a prior for the next user's agent. It
  guides the model's predictions. It never replays steps, and it loses trust when its
  predictions stop matching the page.
- **No LLM.** Goals are read by a small frozen text encoder. Everything else is a few million
  parameters, small enough to run inside the browser.

## Layout

| Path             | What                                                                                |
| ---------------- | ----------------------------------------------------------------------------------- |
| `env/`           | Bun + TypeScript. Procedural sites, page observation, actions, transition recording |
| `model/`         | Python + PyTorch. Encoder, dynamics, value, planner (next)                          |
| `docs/design.md` | The design and the first experiment                                                 |

## First experiment

Train only on procedural sites, then test on held-out sites for three failures taken from a
real production log: a form that hides its submit button until a required field is filled,
a task that starts on the wrong page, and a session that expires mid-task. Success on sites
the model never saw is the evidence of understanding rather than memorisation.

Chrome comes from `BUN_CHROME_PATH` or `~/.cache/puppeteer/chrome/*`, driven headless through
`Bun.WebView` (DevTools over a pipe, no open port).

```bash
cd env && bun install
bun run serve                                  # procedural sites on http://localhost:4917/s/<seed>/
bun run explore --sites 20 --steps 30          # Go-Explore over procedural sites into data/episodes.jsonl
bun run src/oracle/collect.ts --noise 0.25     # labelled oracle episodes with forced mistakes
```

## Benchmark

MiniWoB++ (MIT, 130 tasks with programmatic rewards) runs in the same harness, so results are
comparable with published web agents.

```bash
./scripts/fetch-miniwob.sh                     # pinned checkout into vendor/ (not committed)
cd env && bun run src/miniwob/run.ts --episodes 5 --tasks all
```
