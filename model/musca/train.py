import argparse
import json
import random
import time
from pathlib import Path

import torch

from .features import Vocab, collate, tensorize
from .net import Net, loss_fn
from .text import Encoder


def to(b: dict, device: str) -> dict:
    return {k: v.to(device, non_blocking=True) if torch.is_tensor(v) else v for k, v in b.items()}


def accuracy(net, table, items, device, bs=16) -> float:
    net.eval()
    hit = 0
    with torch.no_grad(), torch.autocast("cuda", dtype=torch.bfloat16):
        for i in range(0, len(items), bs):
            b = to(collate(items[i : i + bs]), device)
            best = net(b, table).float().argmax(-1)
            hit += b["valid"].gather(1, best.unsqueeze(1)).sum().item()
    net.train()
    return hit / max(1, len(items))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", nargs="+", default=["../data/train.jsonl"])
    ap.add_argument("--out", default="../data/musca.pt")
    ap.add_argument("--epochs", type=int, default=12)
    ap.add_argument("--val-seed", type=int, default=50)
    ap.add_argument("--without", nargs="*", default=[], choices=["box", "covered"])
    args = ap.parse_args()
    device = "cuda"
    rows = [json.loads(l) for path in args.data for l in Path(path).read_text().splitlines()]
    vocab = Vocab()
    items = [(r["seed"], tensorize(r, vocab)) for r in rows]
    for _, it in items:
        if "box" in args.without:
            it["box"].zero_()
        if "covered" in args.without:
            it["flags"][:, 4] = 0
    t0 = time.time()
    enc = Encoder(device)
    table = torch.from_numpy(enc.encode(vocab.strings)).to(device)
    table[0] = 0
    print(f"{len(rows)} steps, {len(vocab.strings)} strings embedded in {time.time() - t0:.0f}s")
    held = lambda s: (args.val_seed < s < 1000) or (s >= 1000 and s % 10 == 0)
    train = [it for s, it in items if not held(s)]
    val = [it for s, it in items if held(s)]
    net = Net().to(device)
    print(f"{sum(p.numel() for p in net.parameters()) / 1e6:.2f}M parameters; train {len(train)} val {len(val)}")
    opt = torch.optim.AdamW(net.parameters(), lr=3e-4, weight_decay=0.01)
    steps = args.epochs * ((len(train) + 15) // 16)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=3e-4, total_steps=steps, pct_start=0.1)
    best = 0.0
    for epoch in range(args.epochs):
        random.shuffle(train)
        train.sort(key=lambda it: it["role"].shape[0] // 40 + random.random())
        batches = [train[i : i + 16] for i in range(0, len(train), 16)]
        random.shuffle(batches)
        total, t1 = 0.0, time.time()
        for chunk in batches:
            b = to(collate(chunk), device)
            with torch.autocast("cuda", dtype=torch.bfloat16):
                loss = loss_fn(net(b, table).float(), b["valid"])
            opt.zero_grad(set_to_none=True)
            loss.backward()
            torch.nn.utils.clip_grad_norm_(net.parameters(), 1.0)
            opt.step()
            sched.step()
            total += loss.item()
        acc = accuracy(net, table, val, device)
        print(f"epoch {epoch + 1}: loss {total / len(batches):.3f}, unseen-site step accuracy {acc:.1%}, {time.time() - t1:.0f}s")
        if acc >= best:
            best = acc
            torch.save({"net": net.state_dict()}, args.out)
    print(f"best unseen-site step accuracy {best:.1%} → {args.out}")


if __name__ == "__main__":
    main()
