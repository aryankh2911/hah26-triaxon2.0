"""Team progress report, built from GitHub (needs the `gh` CLI, logged in).

For each person it shows: issue checklist progress, their branch's latest commit,
their PRs, and whether their output file is still a stub or real data.

Usage:  python scripts/progress_report.py            # prints markdown
        python scripts/progress_report.py --out progress.md
"""
import base64
import json
import re
import subprocess
import sys
from datetime import datetime, timezone

REPO = "aryankh2911/Triaxon2.0XHackAfterHours"
TEAM = [
    {"name": "Aryan (A)", "issue": 2, "branches": ["feat/fiscal", "feat/score"],
     "outputs": ["data/out/layer_fiscal.json", "data/out/hidden_cost_score.json"]},
    {"name": "Ayush (B)", "issue": 3, "branches": ["feat/digonce"],
     "outputs": ["data/out/layer_digonce.json"]},
    {"name": "Vedansh (C)", "issue": 4, "branches": ["feat/web", "feat/transit"],
     "outputs": ["data/out/layer_transit.json", "web/package.json"]},
]


def gh(*args):
    r = subprocess.run(["gh", *args], capture_output=True, text=True, encoding="utf-8")
    return json.loads(r.stdout) if r.returncode == 0 and r.stdout.strip() else None


def ago(iso):
    if not iso:
        return "never"
    d = datetime.now(timezone.utc) - datetime.fromisoformat(iso.replace("Z", "+00:00"))
    h = d.total_seconds() / 3600
    return f"{h * 60:.0f} min ago" if h < 1 else f"{h:.1f} h ago" if h < 48 else f"{h / 24:.0f} days ago"


def output_status(path, ref):
    f = gh("api", f"repos/{REPO}/contents/{path}?ref={ref}")
    if not f:
        return "missing"
    if not path.endswith(".json"):
        return "present"
    if f.get("encoding") == "base64" and f.get("content"):
        text = base64.b64decode(f["content"]).decode("utf-8", "replace")
    else:  # files > 1 MB come without inline content
        blob = gh("api", f"repos/{REPO}/git/blobs/{f['sha']}")
        text = base64.b64decode(blob["content"]).decode("utf-8", "replace") if blob else ""
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return "invalid JSON"
    vals = list(data.values()) if isinstance(data, dict) else []
    stubs = sum(1 for v in vals if isinstance(v, dict) and v.get("metrics", {}).get("stub"))
    if vals and stubs == len(vals):
        return "STUB (fake data)"
    return f"REAL ({len(vals)} areas)" if vals else "empty"


def main():
    prs = gh("pr", "list", "-R", REPO, "--state", "all", "--limit", "100",
             "--json", "number,title,state,headRefName,updatedAt,url") or []
    lines = [f"# Progress report — {datetime.now().strftime('%Y-%m-%d %H:%M')}", ""]
    summary = []
    for p in TEAM:
        issue = gh("issue", "view", str(p["issue"]), "-R", REPO, "--json", "title,body,state,assignees") or {}
        body = issue.get("body", "")
        done, todo = len(re.findall(r"- \[x\]", body, re.I)), len(re.findall(r"- \[ \]", body))
        pct = round(100 * done / (done + todo)) if done + todo else 0
        lines += [f"## {p['name']}", f"- Checklist (issue #{p['issue']}): **{done}/{done + todo} ({pct}%)**"]
        last_seen = None
        for b in p["branches"]:
            br = gh("api", f"repos/{REPO}/branches/{b}")
            if not br:
                lines.append(f"- Branch `{b}`: not pushed yet")
                continue
            c = br["commit"]["commit"]
            when = c["author"]["date"]
            last_seen = max(last_seen or when, when)
            lines.append(f"- Branch `{b}`: last commit {ago(when)} by {c['author']['name']} — \"{c['message'].splitlines()[0]}\"")
        for pr in [x for x in prs if x["headRefName"] in p["branches"]]:
            lines.append(f"- PR #{pr['number']} [{pr['state']}] {pr['title']} ({ago(pr['updatedAt'])})")
        for o in p["outputs"]:
            on_main = output_status(o, "main")
            on_branch = next((output_status(o, b) for b in p["branches"] if gh("api", f"repos/{REPO}/branches/{b}")), "n/a")
            lines.append(f"- `{o}`: main = {on_main}; own branch = {on_branch}")
        lines.append("")
        summary.append(f"| {p['name']} | {pct}% | {ago(last_seen)} |")
    lines[2:2] = ["| Person | Checklist | Last push |", "|---|---|---|", *summary, ""]
    report = "\n".join(lines)
    if "--out" in sys.argv:
        open(sys.argv[sys.argv.index("--out") + 1], "w", encoding="utf-8").write(report)
    print(report)


if __name__ == "__main__":
    main()
