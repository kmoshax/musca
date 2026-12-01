# Design

## Observation

A page is a graph of elements, not pixels and not HTML. Each node carries:
- `role`: from the tag, the ARIA role, or how it behaves (an element with a click handler or a
  pointer cursor is clickable even without a role)
- `name`: the accessible name (aria-label, label, placeholder, text, title, alt)
- `value`, `disabled`, `required`, `invalid`, `checked`
- `box`: position and size, normalised to the viewport
- `parent`: the nearest observed ancestor, where containers that group two or more observed
  elements (a product card, a form, a dialog) are kept as nodes of their own
- `hint`: the generator's `data-oracle` tag, read only by the oracle and dropped before any
  model sees the page

Next to the graph sit the **requests** the page sent (method, path with ids replaced by
`:id`, body keys). Each one is a candidate action.

Text (node names and the goal) is embedded by a frozen multilingual encoder. The trained
network only sees the vectors and the structure.

## Actions

`click(node)` · `type(node, text)` · `press(node, Enter)` · `select(node, option)` · `back` · `request(k)`

Text typed comes from the goal (copied spans) or from the page, so the action space stays
finite.

## Model

| Part         | Input → output                                                                |
| ------------ | ----------------------------------------------------------------------------- |
| Encoder      | element graph + requests → latent `z` (graph transformer)                     |
| Dynamics     | `(z, action)` → next `z`, plus "did the page change" and "is this reversible" |
| Value        | `(z, goal)` → distance to the goal                                            |
| Policy prior | `(z, goal)` → which actions are worth searching                               |
| Planner      | MCTS over the dynamics model; one real action per decision                    |

Following _Web Agents with World Models_ (ICLR 2025), the dynamics target is what changed
between pages, not the whole next page.

## Data

All of it labels itself:
1. **Procedural sites** (`env/src/sitegen`): seeded sites, English first, with randomised labels, layouts, nesting, clickable styles, field sets, submit gates, login
   requirements and session expiry. The server keeps the true state, so every goal is checked
   exactly.
2. **Exploration**: random and, later, curiosity-driven actions record
   `(observation, action, observation', state, state')`.
3. **Hindsight goals**: any state an episode reached is a solved goal for that episode.
4. **Sandboxed real apps** (WebArena images) for exploration that can submit anything.
5. **Real sites, read only**: navigation with no submits, to cover real page shapes.

Exploration never runs freely on a real account: random actions there post, send and get
accounts banned.

## Shared memory

Per site, store structure only: state clusters, transitions with their observed outcomes,
request shapes. Values (names, text, ids, tokens, cookies) are stripped before anything is
stored; this is enforced at write time, not filtered later. Entries become trusted only when
several users' observations agree with the model's predictions, which also limits poisoning.

## First experiment

Held-out procedural sites, three task families from a real failure log:
1. **Hidden submit**: the submit control is hidden, disabled, or errors until every required
   field is filled.
2. **Wrong start**: the episode starts on a random page, away from the goal.
3. **Expired session**: the session ends after a random number of requests; protected pages
   redirect to sign-in.

Baselines: random policy, and cosine similarity between the goal and node names. The model
must beat both on sites it never saw.
