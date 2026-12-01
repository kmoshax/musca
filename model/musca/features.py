import torch

ROLES = [
    "link", "button", "clickable", "textbox", "combobox", "checkbox", "switch", "searchbox", "radio",
    "text", "heading", "img", "label", "group", "navigation", "banner", "contentinfo", "main",
    "complementary", "form", "article", "region", "list", "listitem", "dialog", "search",
]
ROLE_ID = {r: i + 1 for i, r in enumerate(ROLES)}
MAX_NODES = 1300
MAX_CANDS = 4000


def q(t: str) -> str:
    return f"query: {t}"


def p(t: str) -> str:
    return f"passage: {t}"


class Vocab:
    def __init__(self):
        self.ids: dict[str, int] = {"": 0}
        self.strings: list[str] = [""]

    def __call__(self, s: str) -> int:
        if s not in self.ids:
            self.ids[s] = len(self.strings)
            self.strings.append(s)
        return self.ids[s]


def tensorize(step: dict, v: Vocab) -> dict:
    nodes = step["nodes"][:MAX_NODES]
    keep = [i for i, c in enumerate(step["cands"]) if c[1] < MAX_NODES][:MAX_CANDS]
    ids = lambda xs: torch.tensor(xs, dtype=torch.long)
    return {
        "goal": ids([v(q(step["goal"]))]),
        "hist": ids([v(q(h)) for h in step["history"][-3:]]),
        "req": ids([v(p(r)) for r in step["requests"]]),
        "role": ids([ROLE_ID.get(n["role"], 0) for n in nodes]),
        "name": ids([v(p(n["name"])) if n["name"] else 0 for n in nodes]),
        "value": ids([v(p(n["value"])) if n["value"] else 0 for n in nodes]),
        "flags": ids([n["flags"] for n in nodes]) + 1,
        "box": torch.tensor([n["box"] for n in nodes], dtype=torch.float32).clamp(-2, 4).reshape(-1, 4),
        "parent": ids([n["parent"] for n in nodes]),
        "texts": ids([v(p(t)) for t in step["texts"]]),
        "context": ids([v(q(c)) if c else 0 for c in step.get("context", [""] * len(step["texts"]))]),
        "cands": ids([(step["cands"][i] + [0])[:5] for i in keep]).reshape(-1, 5),
        "keep": keep,
        "valid": ids([keep.index(x) for x in step.get("valid", []) if x in keep]),
    }


def pad(xs: list[torch.Tensor], value=0) -> tuple[torch.Tensor, torch.Tensor]:
    n = max(1, max(x.shape[0] for x in xs))
    shape = (len(xs), n, *xs[0].shape[1:])
    out = torch.full(shape, value, dtype=xs[0].dtype)
    mask = torch.ones(len(xs), n, dtype=torch.bool)
    for i, x in enumerate(xs):
        out[i, : x.shape[0]] = x
        mask[i, : x.shape[0]] = False
    return out, mask


def collate(items: list[dict]) -> dict:
    b = {}
    b["goal"] = torch.stack([it["goal"] for it in items])
    b["hist"], b["hist_pad"] = pad([it["hist"] for it in items])
    b["req"], b["req_pad"] = pad([it["req"] for it in items])
    b["role"], b["node_pad"] = pad([it["role"] for it in items])
    b["name"], _ = pad([it["name"] for it in items])
    b["value"], _ = pad([it["value"] for it in items])
    b["flags"], _ = pad([it["flags"] for it in items], 1)
    b["box"], _ = pad([it["box"] for it in items])
    b["parent"], _ = pad([it["parent"] for it in items], -1)
    b["texts"], _ = pad([it["texts"] for it in items])
    b["context"], _ = pad([it["context"] for it in items])
    b["cands"], b["cand_pad"] = pad([it["cands"] for it in items])
    valid = torch.zeros_like(b["cand_pad"])
    for i, it in enumerate(items):
        valid[i, it["valid"]] = True
    b["valid"] = valid
    return b
