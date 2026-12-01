# Model input

What the network sees at each step, built from one recorded `Observation` plus the episode so far.

## Tokens

| Token   | Built from                                                                                           | Notes                                                                     |
| ------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Goal    | the task text, embedded by a frozen `multilingual-e5-small`                                          | one token                                                                 |
| History | the last k actions taken: kind, the role and name of the element acted on, typed text, outcome error | one token each; this is what tells the model which steps are already done |
| Element | role (learned embedding), name and value (e5), flags, box, tree position, `covered`, icon crop       | one per node                                                              |
| Request | method, templated path, body keys, status                                                            | one per captured request; a candidate action like any element             |

### Element features

- `role`: a fixed vocabulary, unknown roles share one id
- `name`, `value`: e5 embeddings, cached by text
- flags: `disabled`, `required`, `invalid`, `checked`, `covered` (the element is under something
  that would take the click: a modal backdrop, a fixed bar), each as 0/1 with "unknown" when null
- `box`: x, y, width, height relative to the viewport, so below-the-fold elements read as y > 1
- tree: the parent index feeds an attention bias, so a button and the product name in the same
  card are close; containers that group two or more elements are nodes of their own
- `crop`: for elements with no name, a 32×32 picture of the icon (×, cart, bell, search ...),
  encoded by a small image encoder. Named elements carry none

## Never an input

- `hint` (`data-oracle`): the oracle's handle on the page. Dropped before anything reaches the model
- the URL beyond its path, the site name, the session state: these are labels or oracle inputs

## Outputs

For every element and request: a score for "this is the next action", an action kind
(click / type / press Enter / select / request), and for typing a span copied from the goal.
The training target is the oracle's set of valid actions; any of them is right.
