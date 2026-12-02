import argparse
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import Lock

import torch

from .features import Vocab, collate, tensorize
from .net import Net
from .text import Encoder

lock = Lock()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="../data/musca.pt")
    ap.add_argument("--port", type=int, default=4930)
    ap.add_argument("--without", nargs="*", default=[], choices=["box", "covered"])
    args = ap.parse_args()
    device = "cuda"
    enc = Encoder(device)
    net = Net().to(device)
    net.load_state_dict(torch.load(args.model, map_location=device)["net"])
    net.eval()

    def choose(step: dict) -> int:
        vocab = Vocab()
        item = tensorize(step, vocab)
        if "box" in args.without:
            item["box"].zero_()
        if "covered" in args.without:
            item["flags"][:, 4] = 0
        table = torch.from_numpy(enc.encode(vocab.strings)).to(device)
        table[0] = 0
        b = {k: v.to(device) if torch.is_tensor(v) else v for k, v in collate([item]).items()}
        with torch.no_grad(), torch.autocast("cuda", dtype=torch.bfloat16):
            scores = net(b, table).float()
        tried = b["cands"][..., 4] >= 1
        if not tried.all():
            scores = scores.masked_fill(tried, float("-inf"))
        best = scores.argmax(-1).item()
        return item["keep"][best]

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self):
            step = json.loads(self.rfile.read(int(self.headers["content-length"])))
            with lock:
                index = choose(step)
            body = json.dumps({"index": index}).encode()
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.send_header("content-length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *_):
            pass

    print(f"musca model on :{args.port}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()


if __name__ == "__main__":
    main()
