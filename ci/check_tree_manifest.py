#!/usr/bin/env python3
"""212.174: the tree CI runs must be the tree that was packaged.

212.173's CI failed with "season entry 9 -> 6, season wrapped 28 -> 24": the commit carried the new assertion
baseline but the OLD test files — two files of the package never reached the repo. Nothing said which. So every
package now ships ci/tree_manifest.json (sha256 of every file in it), written as the last step of packaging, and CI's
first step checks the checked-out tree against it and NAMES every file that differs or is missing.

  python3 ci/check_tree_manifest.py --write   # packaging: write the manifest for the tree as it is now
  python3 ci/check_tree_manifest.py           # CI: verify

Skipped: anything git ignores for a checkout (node_modules, .next, build output), .git, and files that change on
every run (.test-report.txt, the manifest itself). Files the repo has but the package doesn't are not an error
(a checkout may hold extras); files the package had that are missing or different are.
"""
import hashlib, json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST = ROOT / "ci" / "tree_manifest.json"
SKIP_DIRS = {".git", "node_modules", "out", "coverage", "backup", "ci-timings"}   # + every dot-folder but .github (.next, .testout*, .vercel, .design-gallery …)
SKIP_FILES = {".test-report.txt", "ci/tree_manifest.json", "tsconfig.tsbuildinfo", ".DS_Store", "CHANGES.md", ".freshness-tsconfig.json"}
SKIP_SUFFIX = (".log",)
SKIP_PREFIX = (".env",)

def files():
    for p in sorted(ROOT.rglob("*")):
        if not p.is_file(): continue
        parts = p.relative_to(ROOT).parts
        rel = "/".join(parts)
        if any(part in SKIP_DIRS or (part.startswith(".") and part != ".github") for part in parts[:-1]): continue
        if rel in SKIP_FILES or rel.endswith(SKIP_SUFFIX) or (parts[-1].startswith(SKIP_PREFIX) and parts[-1] != ".env.example"): continue
        yield rel, p

def digest(p: Path) -> str:
    # line endings normalised: a Windows checkout may carry CRLF for the same content
    return hashlib.sha256(p.read_bytes().replace(b"\r\n", b"\n")).hexdigest()

def main() -> int:
    if "--write" in sys.argv:
        m = {rel: digest(p) for rel, p in files()}
        MANIFEST.write_text(json.dumps({"files": m}, indent=0, sort_keys=True) + "\n")
        print(f"tree manifest: {len(m)} files written")
        return 0
    if not MANIFEST.exists():
        print("tree manifest: none (ci/tree_manifest.json missing) — skipped"); return 0
    want = json.loads(MANIFEST.read_text())["files"]
    have = {rel: p for rel, p in files()}
    missing = [r for r in want if r not in have]
    differ = [r for r in want if r in have and digest(have[r]) != want[r]]
    if not missing and not differ:
        print(f"tree manifest: PASS ({len(want)} files match the package)"); return 0
    print("TREE MANIFEST FAILED — this checkout is not the package that was tested:")
    for r in missing: print(f"  missing   {r}")
    for r in differ:  print(f"  differs   {r}")
    print("  Re-extract these files from the release zip over the repo and commit them.")
    return 1

if __name__ == "__main__":
    sys.exit(main())
