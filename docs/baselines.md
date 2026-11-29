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

The oracle reads the site's true spec and the server's session, and decides the next action
from wherever it is. A share of its steps is replaced by a random action; every step records
both what was done and what the oracle would have done, so recovery is labelled too.

| Forced mistakes | Episodes | Success         | Notes                                                     |
| --------------- | -------- | --------------- | --------------------------------------------------------- |
| 0%              | 36       | 100%            | sign in, search, save, create a listing, change a setting |
| 20%             | 120      | 100%            |                                                           |
| 25%             | 200      | 100%            | the session expired mid-task in 13, all recovered         |
| 35%             | 120      | 92–100% by task | 4 ran out of steps                                        |
