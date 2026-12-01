# Baselines

## MiniWoB++ (130 tasks, 5 seeds each, at most 10 steps)

| Policy                        | Mean success | Notes                                         |
| ----------------------------- | ------------ | --------------------------------------------- |
| Random over the element graph | 10.9%        | 29 tasks above 0%; texts copied from the goal |

Solved by random: `click-dialog`, `click-test`, `focus-text` (100%), `click-test-2`,
`find-greatest` (80%), `buy-ticket`, `choose-list`, `click-button` (60%).

The action space has no coordinate click or drag yet, so canvas and drag tasks
(`drag-*`, `bisect-angle`, `circle-center`, ...) are out of reach for every policy until it does.

Cosine against random: better on 21 tasks, worse on 6, equal on 103. It wins where the goal names
the target (`click-link` 0→80%, `click-shape` 0→80%, `click-tab-2-easy` 20→80%) and loses where
the answer needs a comparison or an order (`find-greatest` 80→0%, `click-button-sequence` 40→0%),
because similarity reads meaning but not reasoning or sequence. Nine tasks reach 100%:
`click-button`, `click-dialog`, `click-dialog-2`, `click-test`, `click-test-2`,
`click-test-transfer`, `focus-text`, `navigate-tree`, `unicode-test`.

## Oracle on procedural sites (training data, not a baseline)

English only. Pages carry a header with search, a menu that is sometimes collapsed, an account
dropdown, category links, filters, product cards with ads and pagination, a footer, a cookie
banner (bar or blocking modal) and a newsletter popup: 62–207 elements per page (median 68,
pulled down by sign-in pages), against 189 on Wikipedia and 489–533 on GitHub and Craigslist.

The oracle reads the site's true spec, the server's session and hidden `data-oracle` tags, and
returns every valid next action (65% of steps have more than one: header search or page
search, button or Enter, card or item page, menu or account dropdown). The collector takes one
at random, or a random action instead for a share of steps, and records the full set.

| Forced mistakes | Episodes | Success | Notes                                                                                      |
| --------------- | -------- | ------- | ------------------------------------------------------------------------------------------ |
| 0%              | 60       | 100%    | sign in, search, save, create a listing, change a setting                                  |
| 25%             | 240      | 97.5%   | a cookie banner or popup in 208; the session expired in 7, 6 recovered; 5 ran out of steps |

The MiniWoB baselines above were measured before the observation kept grouping containers and
before press-Enter existed; they are rerun before any trained model is compared with them.

## First trained policy (proof of concept)

Trained on 480 oracle episodes (5,430 labelled steps, 120 procedural sites, 25% forced
mistakes), 2.2M parameters on top of frozen `multilingual-e5-small` embeddings, 20 epochs,
about 1.5 minutes on an RTX 4050. Evaluated end to end in headless Chrome on 40 sites never
seen in training (seeds 1000–1039), one task each, at most 25 actions.

| Policy                     | All       | Sign in | Search | Save | Create listing | Change setting |
| -------------------------- | --------- | ------- | ------ | ---- | -------------- | -------------- |
| Oracle (reads the answers) | 40/40     | 9/9     | 7/7    | 7/7  | 9/9            | 8/8            |
| **Musca v0**               | **26/40** | 9/9     | 7/7    | 6/7  | 1/9            | 3/8            |
| Cosine (e5, no training)   | 0/40      | 0/9     | 0/7    | 0/7  | 0/9            | 0/8            |
| Random                     | 0/40      | 0/9     | 0/7    | 0/7  | 0/9            | 0/8            |

Step accuracy on held-out sites: 84.5% (any of the oracle's valid actions counts).

Two bugs the first evaluation exposed, both fixed before this run: the oracle listed Enter as a
way to sign in on a form that Enter did not submit (Enter now submits forms, as on real sites),
and the model had no way to tie a value to its slot in the goal (each typed value now carries
the words before it, "password" before "pw19000"). Failures left: typing a listing's city into
the site's search box instead of the form's "City" field, and settings reached through the
account menu.

## Real sites (read-only, 11 tasks)

Wikipedia (search, open an article, history, talk page, random article, main page), GitHub
(issues, pull requests), Hacker News (newest, comments of the top story), MDN (search). Success
is read from the final URL; at most 12 actions; nothing is submitted.

| Policy                   | Solved   |
| ------------------------ | -------- |
| **Musca v0**             | **0/11** |
| Cosine (e5, no training) | 5/11     |
| Random                   | 3/11     |

Musca v0 learned the training distribution, not the web: every training goal carried a
username and password and most sites required signing in, so on every real site it heads for a
sign-in or password field (Wikipedia search → "Create account" and types the query into
Password). The procedural data needs goals without credentials, sites that need no sign-in,
and navigation tasks ("open the History tab", "open the comments") before v1.
