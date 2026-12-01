import numpy as np
import torch
from transformers import AutoModel, AutoTokenizer

MODEL = "intfloat/multilingual-e5-small"


class Encoder:
    def __init__(self, device: str):
        self.device = device
        self.tok = AutoTokenizer.from_pretrained(MODEL)
        self.model = AutoModel.from_pretrained(MODEL, torch_dtype=torch.float16).to(device).eval()
        self.cache: dict[str, np.ndarray] = {}

    @torch.no_grad()
    def _run(self, texts: list[str]) -> np.ndarray:
        batch = self.tok(texts, padding=True, truncation=True, max_length=48, return_tensors="pt").to(self.device)
        out = self.model(**batch).last_hidden_state
        mask = batch["attention_mask"].unsqueeze(-1).to(out.dtype)
        pooled = (out * mask).sum(1) / mask.sum(1).clamp(min=1)
        return torch.nn.functional.normalize(pooled.float(), dim=-1).cpu().numpy()

    def encode(self, texts: list[str]) -> np.ndarray:
        missing = [t for t in dict.fromkeys(texts) if t not in self.cache]
        for i in range(0, len(missing), 512):
            chunk = missing[i : i + 512]
            for t, v in zip(chunk, self._run(chunk)):
                self.cache[t] = v
        return np.stack([self.cache[t] for t in texts]) if texts else np.zeros((0, 384), np.float32)
