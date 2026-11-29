# Baselines

## MiniWoB++ (130 tasks, 5 seeds each, at most 10 steps)

| Policy                        | Mean success | Notes                                         |
| ----------------------------- | ------------ | --------------------------------------------- |
| Random over the element graph | 10.9%        | 29 tasks above 0%; texts copied from the goal |

Solved by random: `click-dialog`, `click-test`, `focus-text` (100%), `click-test-2`,
`find-greatest` (80%), `buy-ticket`, `choose-list`, `click-button` (60%).

The action space has no coordinate click or drag yet, so canvas and drag tasks
(`drag-*`, `bisect-angle`, `circle-center`, ...) are out of reach for every policy until it does.
