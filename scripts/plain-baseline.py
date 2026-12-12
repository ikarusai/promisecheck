"""Opt-in synthetic benchmark only. Stream one blind local-model prediction per line."""
import argparse
import json
import sys
from pathlib import Path
from urllib.request import ProxyHandler, Request, build_opener

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("--model", default="qwen2.5:7b")
args = parser.parse_args()
opener = build_opener(ProxyHandler({}))
endpoint = "http://127.0.0.1:11434/api/"
models = json.load(opener.open(endpoint + "tags", timeout=5))["models"]
model = next((m for m in models if m["name"] == args.model), None)
if not model or "cloud" in args.model.lower() or model.get("remote_model") or model.get("remote_host"):
    sys.exit("Select an installed local Ollama model.")
prompt = (ROOT / "benchmark/plain-prompt.md").read_text()
for line in (ROOT / "benchmark/inputs.jsonl").read_text().splitlines():
    case = json.loads(line)
    body = {"model": args.model, "stream": False, "format": "json",
            "messages": [{"role": "system", "content": prompt},
                         {"role": "user", "content": json.dumps(case["input"], ensure_ascii=False)}],
            "options": {"temperature": 0, "seed": 41, "num_ctx": 8192, "num_predict": 750}}
    request = Request(endpoint + "chat", json.dumps(body).encode(), {"Content-Type": "application/json"})
    result = json.load(opener.open(request, timeout=180))
    content = result["message"]["content"]
    try:
        prediction = json.loads(content)
    except json.JSONDecodeError:
        prediction = {"invalidResponse": content}
    print(json.dumps({"id": case["id"], "prediction": prediction}, ensure_ascii=False), flush=True)
