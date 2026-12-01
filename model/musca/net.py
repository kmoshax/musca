import torch
from torch import nn
import torch.nn.functional as F

from .features import ROLES

D = 192
E = 384


class Net(nn.Module):
    def __init__(self, layers: int = 4, heads: int = 4):
        super().__init__()
        self.heads = heads
        self.text = nn.Linear(E, D)
        self.role = nn.Embedding(len(ROLES) + 1, D)
        self.flags = nn.Embedding(3 * 5, D)
        self.box = nn.Linear(4, D)
        self.kind_tok = nn.Embedding(4, D)
        self.tree_bias = nn.Parameter(torch.zeros(heads, 3))
        self.blocks = nn.ModuleList(nn.TransformerEncoderLayer(D, heads, 4 * D, 0.1, batch_first=True, norm_first=True) for _ in range(layers))
        self.action_kind = nn.Embedding(6, D)
        self.back = nn.Parameter(torch.zeros(D))
        self.context = nn.Linear(E, D)
        self.node_sim = nn.Linear(1, D)
        self.cand_sim = nn.Linear(3, D)
        self.repeats = nn.Embedding(4, D)
        self.score = nn.Sequential(nn.Linear(5 * D, 2 * D), nn.GELU(), nn.Linear(2 * D, 1))

    def forward(self, b: dict, table: torch.Tensor) -> torch.Tensor:
        B, N = b["role"].shape
        emb = lambda ids: self.text(table[ids])
        goal_vec = table[b["goal"]].squeeze(1)
        name_vec = table[b["name"]]
        node_sim = (name_vec * goal_vec.unsqueeze(1)).sum(-1, keepdim=True)
        nodes = (
            self.node_sim(node_sim) + emb(b["name"]) + 0.5 * emb(b["value"]) + self.role(b["role"])
            + self.flags(b["flags"] + torch.arange(5, device=b["flags"].device) * 3).sum(-2) + self.box(b["box"])
        )
        goal = emb(b["goal"]) + self.kind_tok.weight[0]
        hist = emb(b["hist"]) + self.kind_tok.weight[1]
        req = emb(b["req"]) + self.kind_tok.weight[2]
        x = torch.cat([goal, hist, req, nodes], 1)
        H, R = hist.shape[1], req.shape[1]
        off = 1 + H + R
        pad = torch.cat([torch.zeros(B, 1, dtype=torch.bool, device=x.device), b["hist_pad"], b["req_pad"], b["node_pad"]], 1)
        L = x.shape[1]
        bias = torch.zeros(B, self.heads, L, L, device=x.device)
        par = b["parent"]
        idx = torch.arange(N, device=x.device)
        is_parent = (par.unsqueeze(2) == idx.view(1, 1, N)) | (par.unsqueeze(1) == idx.view(1, N, 1))
        sibling = (par.unsqueeze(2) == par.unsqueeze(1)) & (par.unsqueeze(2) >= 0)
        tb = self.tree_bias
        bias[:, :, off:, off:] = tb[:, 0].view(1, -1, 1, 1) * is_parent.unsqueeze(1) + tb[:, 1].view(1, -1, 1, 1) * sibling.unsqueeze(1)
        bias = bias.masked_fill(pad.view(B, 1, 1, L), float("-inf"))
        mask = bias.reshape(B * self.heads, L, L)
        for blk in self.blocks:
            x = blk(x, src_mask=mask)
        g = x[:, 0]
        node_ctx = x[:, off:]
        req_ctx = x[:, 1 + H : off]
        c = b["cands"]
        kind, node, rq, txt, rep = c[..., 0], c[..., 1], c[..., 2], c[..., 3], c[..., 4]
        gather = lambda t, i: torch.gather(t, 1, i.clamp(min=0).unsqueeze(-1).expand(-1, -1, D))
        target = torch.where((node >= 0).unsqueeze(-1), gather(node_ctx, node), self.back.expand(B, c.shape[1], D))
        if R:
            target = torch.where((rq >= 0).unsqueeze(-1), gather(req_ctx, rq), target)
        text = torch.where((txt >= 0).unsqueeze(-1), gather(emb(b["texts"]) + self.context(table[b["context"]]), txt), torch.zeros_like(target))
        raw = lambda t, i: torch.gather(t, 1, i.clamp(min=0).unsqueeze(-1).expand(-1, -1, t.shape[-1]))
        target_name = raw(name_vec, node) * (node >= 0).unsqueeze(-1)
        text_vec = raw(table[b["texts"]], txt) * (txt >= 0).unsqueeze(-1)
        ctx_vec = raw(table[b["context"]], txt) * (txt >= 0).unsqueeze(-1)
        sims = torch.stack([
            (target_name * goal_vec.unsqueeze(1)).sum(-1),
            (text_vec * goal_vec.unsqueeze(1)).sum(-1),
            (ctx_vec * target_name).sum(-1),
        ], -1)
        feats = torch.cat([target, self.action_kind(kind), text, g.unsqueeze(1).expand_as(target), self.cand_sim(sims) + self.repeats(rep.clamp(0, 3))], -1)
        return self.score(feats).squeeze(-1).masked_fill(b["cand_pad"], float("-inf"))


def loss_fn(scores: torch.Tensor, valid_mask: torch.Tensor) -> torch.Tensor:
    logp = F.log_softmax(scores, -1)
    return -(torch.logsumexp(logp.masked_fill(~valid_mask, float("-inf")), -1)).mean()
