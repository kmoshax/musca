# Who Moved My Button? (WMMB) leaderboard

Generated from the result files next to this one. Success is the share of episodes whose final page passes the task's check, ± standard error √(p(1−p)/N); an episode that errors counts as a failure. Live sites change, so compare rows within one task set and read the date.

## Task set quick-7t-f7ed82

| #   | Policy | Model                   | Success %       | Solved | code | docs | encyclopedia | forum | news | shop | video | Avg steps | Errors | Date       | Commit          |
| --- | ------ | ----------------------- | --------------- | ------ | ---- | ---- | ------------ | ----- | ---- | ---- | ----- | --------- | ------ | ---------- | --------------- |
| 1   | musca  | musca-v2.pt@8e1655a0    | **71.4** ± 17.1 | 5/7    | 0/1  | 1/1  | 1/1          | 0/1   | 1/1  | 1/1  | 1/1   | 1.4       | 0      | 2026-12-02 | `cb3e48e-dirty` |
| 2   | cosine | multilingual-e5-small   | **28.6** ± 17.1 | 2/7    | 0/1  | 0/1  | 0/1          | 0/1   | 1/1  | 1/1  | 0/1   | 1.5       | 0      | 2026-12-01 | `8c75599-dirty` |
| 3   | musca  | musca-v1.pt@06cab49f    | **14.3** ± 13.2 | 1/7    | 0/1  | 0/1  | 0/1          | 0/1   | 0/1  | 0/1  | 1/1   | 1.0       | 0      | 2026-12-01 | `8c75599-dirty` |
| 4   | random | uniform over candidates | **14.3** ± 13.2 | 1/7    | 0/1  | 0/1  | 0/1          | 1/1   | 0/1  | 0/1  | 0/1   | 1.0       | 0      | 2026-12-01 | `8c75599-dirty` |
| 5   | musca  | musca-v0.pt@edb02d22    | **14.3** ± 13.2 | 1/7    | 0/1  | 0/1  | 0/1          | 0/1   | 0/1  | 0/1  | 1/1   | 1.0       | 0      | 2026-12-01 | `8c75599`       |

### Per task

✓ solved · ✗ failed · ! error

| Task              | musca (musca-v2.pt) | cosine (multilingual-e5-small) | musca (musca-v1.pt) | random (uniform over candidates) | musca (musca-v0.pt) |
| ----------------- | ------------------- | ------------------------------ | ------------------- | -------------------------------- | ------------------- |
| `github-issues`   | ✗                   | ✗                              | ✗                   | ✗                                | ✗                   |
| `hn-comments`     | ✗                   | ✗                              | ✗                   | ✓                                | ✗                   |
| `news-section`    | ✓                   | ✓                              | ✗                   | ✗                                | ✗                   |
| `python-tutorial` | ✓                   | ✗                              | ✗                   | ✗                                | ✗                   |
| `shop-category`   | ✓                   | ✓                              | ✗                   | ✗                                | ✗                   |
| `wiki-search`     | ✓                   | ✗                              | ✗                   | ✗                                | ✗                   |
| `yt-open`         | ✓                   | ✗                              | ✓                   | ✗                                | ✓                   |

## Task set full-23t-c6f180

| #   | Policy | Model                 | Success %       | Solved | code | docs | encyclopedia | forum | news | search | shop | video | Avg steps | Errors | Date       | Commit          |
| --- | ------ | --------------------- | --------------- | ------ | ---- | ---- | ------------ | ----- | ---- | ------ | ---- | ----- | --------- | ------ | ---------- | --------------- |
| 1   | musca  | musca-v2.pt@8e1655a0  | **47.8** ± 10.4 | 11/23  | 1/2  | 1/2  | 4/6          | 1/3   | 1/2  | 0/1    | 2/3  | 1/4   | 1.5       | 0      | 2026-12-02 | `cb3e48e-dirty` |
| 2   | cosine | multilingual-e5-small | **30.4** ± 9.6  | 7/23   | 1/2  | 0/2  | 3/6          | 1/3   | 0/2  | 0/1    | 2/3  | 0/4   | 1.0       | 4      | 2026-12-02 | `cb3e48e-dirty` |

### Per task

✓ solved · ✗ failed · ! error

| Task              | musca (musca-v2.pt) | cosine (multilingual-e5-small) |
| ----------------- | ------------------- | ------------------------------ |
| `ddg-search`      | ✗                   | ✗                              |
| `github-issues`   | ✗                   | ✗                              |
| `github-pulls`    | ✓                   | ✓                              |
| `hn-comments`     | ✗                   | ✗                              |
| `hn-newest`       | ✓                   | ✗                              |
| `lobsters-recent` | ✗                   | ✓                              |
| `mdn-search`      | ✗                   | ✗                              |
| `news-business`   | ✗                   | !                              |
| `news-section`    | ✓                   | !                              |
| `python-tutorial` | ✓                   | ✗                              |
| `shop-category`   | ✓                   | ✓                              |
| `shop-next`       | ✗                   | ✓                              |
| `shop-product`    | ✓                   | ✗                              |
| `wiki-article`    | ✗                   | ✗                              |
| `wiki-history`    | ✓                   | ✓                              |
| `wiki-main`       | ✗                   | ✗                              |
| `wiki-random`     | ✓                   | ✓                              |
| `wiki-search`     | ✓                   | ✗                              |
| `wiki-talk`       | ✓                   | ✓                              |
| `yt-open`         | ✗                   | !                              |
| `yt-play`         | ✗                   | !                              |
| `yt-search`       | ✗                   | ✗                              |
| `yt-shorts`       | ✓                   | ✗                              |
