"""Build, verify or demo the two self-contained PromiseCheck skill bundles."""
import argparse
import hashlib
import json
import re
import stat
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
HOSTS = ("claude", "chatgpt")
PREFIX = "promisecheck/"
SHARED = {
    "review.html": "packages/promisecheck-review.html",
    "scripts/check.mjs": "dist/check.mjs",
    "references/input.md": "docs/input.md",
    "references/request-v1.json": "schema/request-v1.json",
    "examples/flagship.json": "examples/flagship.json",
    "LICENSE": "LICENSE",
    "licenses/Zod.txt": "node_modules/zod/LICENSE",
}
EXPECTED = {PREFIX, PREFIX + "SKILL.md", *(PREFIX + name for name in SHARED)}

def sources(host):
    return {"SKILL.md": f"skills/{host}/promisecheck/SKILL.md", **SHARED}

def archive_path(host):
    return ROOT / "packages" / f"promisecheck-{host}.zip"

def require(ok, message):
    if not ok:
        raise ValueError(message)

def write_member(archive, name, data, directory=False):
    info = ZipInfo(name, date_time=(1980, 1, 1, 0, 0, 0))
    info.create_system = 3
    info.external_attr = ((stat.S_IFDIR | 0o755) if directory else (stat.S_IFREG | 0o644)) << 16
    info.compress_type = ZIP_STORED
    archive.writestr(info, data)

def build(host):
    target = archive_path(host)
    target.parent.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as folder:
        staged = Path(folder) / target.name
        with ZipFile(staged, "w") as archive:
            write_member(archive, PREFIX, b"", directory=True)
            for name, path in sorted(sources(host).items()):
                write_member(archive, PREFIX + name, (ROOT / path).read_bytes())
        staged.replace(target)
    target.chmod(0o644)

def validate_layout(archive):
    names = archive.namelist()
    require(len(names) == len(EXPECTED) and set(names) == EXPECTED, "Unexpected ZIP members")
    require(archive.testzip() is None, "ZIP failed CRC verification")
    for entry in archive.infolist():
        expected_type = stat.S_ISDIR if entry.filename == PREFIX else stat.S_ISREG
        require(expected_type(entry.external_attr >> 16), "Unexpected ZIP entry type")
    manifest = archive.read(PREFIX + "SKILL.md").decode("utf-8")
    meta = re.match(r"^---\nname: ([a-z0-9-]{1,64})\ndescription: ([^\n<>]{1,200})\n---\n", manifest)
    require(meta and meta.group(1) + "/" == PREFIX, "Invalid name, description or skill folder")
    for relative in re.findall(r"\]\(([^)#]+)\)", manifest):
        require(PREFIX + relative in EXPECTED, "Missing packaged skill reference")

def exercise(host, demo=False):
    path = archive_path(host)
    with ZipFile(path) as archive, tempfile.TemporaryDirectory() as folder:
        validate_layout(archive)
        if not demo:
            for name, source in sources(host).items():
                require(archive.read(PREFIX + name) == (ROOT / source).read_bytes(), "Stale member: " + name)
        archive.extractall(folder)
        work = Path(folder) / "promisecheck"
        input_data = (work / "examples/flagship.json").read_bytes()
        args = ["node", "scripts/check.mjs"]
        if demo:
            subprocess.run(args, cwd=work, input=input_data, check=True)
            return
        def run(payload):
            proc = subprocess.run([*args, "--json"], cwd=work, input=payload, capture_output=True, check=True)
            require(not proc.stderr, "Helper wrote unexpected diagnostics")
            return json.loads(proc.stdout)
        report = run(input_data)
        findings = report["findings"]
        require([f["status"] for f in findings] == ["conditional", "changed/new"], "Flagship status mismatch")
        require(findings[0]["advice"]["text"] == "Targeting Friday, subject to QA", "Lost conditional wording")
        require(findings[0]["citations"][0]["locator"] == "Decision book §1", "Incorrect locator")
        require([g["text"] for g in report["coverage"]["unreviewed"]] == [" and ", "."], "Incorrect coverage")
        empty = json.loads(input_data)
        empty["candidates"] = []
        result = run(json.dumps(empty).encode())
        require(result["coverage"]["unreviewed"] == [{"start": 0, "end": 28, "text": empty["draft"]}], "Hidden draft")
        require(result["disposition"] == "human-review-required" and result["unknowns"], "Missing review obligation")
        raw = json.loads(input_data)
        del raw["candidates"]
        suggested = subprocess.run([*args, "--suggest"], cwd=work, input=json.dumps(raw).encode(), capture_output=True, check=True)
        proposed = json.loads(suggested.stdout)["candidates"]
        require([item["value"] for item in proposed] == ["Friday", "SSO"] and all(item["review"] == "suggested" for item in proposed), "Suggestion helper did not return unreviewed claims")
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    print(f"{path.name}  {digest}  layout, metadata, payloads and extracted helper passed")

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("build", "check", "demo"))
    action = parser.parse_args().action
    if action == "demo":
        exercise("claude", demo=True)
        return
    require((ROOT / "dist/request-v1.json").read_bytes() == (ROOT / "schema/request-v1.json").read_bytes(),
            "Published JSON Schema differs from the runtime contract")
    screen = (ROOT / "dist/promisecheck-review.html").read_bytes()
    target = ROOT / "packages/promisecheck-review.html"
    if action == "build":
        target.write_bytes(screen)
    require(target.read_bytes() == screen, "Published review screen differs from source")
    for host in HOSTS:
        if action == "build":
            build(host)
        exercise(host)

if __name__ == "__main__":
    main()
