import json
from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit, unquote
from datetime import datetime, timezone

root = Path(__file__).resolve().parents[1]
checks = []
def record(name, ok, detail=""):
    checks.append(dict(name=name, passed=bool(ok), detail=detail))

class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.ids = set()
        self.duplicates = set()
        self.links = []
        self.viewport = False
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get("id") and "{{" not in a["id"] and "{%" not in a["id"]:
            if a["id"] in self.ids: self.duplicates.add(a["id"])
            self.ids.add(a["id"])
        if tag == "meta" and a.get("name") == "viewport": self.viewport = True
        if tag == "script" and a.get("src"): self.links.append(a["src"])
        if tag == "link" and a.get("rel") == "stylesheet" and a.get("href"): self.links.append(a["href"])

for name in ("index.html", "chat.html", "team.html"):
    path = root / name
    record(name + ": exists", path.is_file())
    if not path.is_file(): continue
    page = Page()
    page.feed(path.read_text(encoding="utf-8"))
    record(name + ": viewport", page.viewport)
    record(name + ": unique IDs", not page.duplicates, ", ".join(sorted(page.duplicates)))
    for link in page.links:
        u = urlsplit(link)
        if u.scheme or u.netloc or u.path.startswith("/") or not u.path: continue
        record(name + ": " + u.path, (path.parent / unquote(u.path)).is_file())

report = {"timestamp": datetime.now(timezone.utc).isoformat(), "checks": checks}
(root / "diagnostics-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
for c in checks: print(("PASS" if c["passed"] else "FAIL"), c["name"], c["detail"])
raise SystemExit(0 if all(c["passed"] for c in checks) else 1)
