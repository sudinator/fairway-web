"""212.216 (owner, Dec 31: "the list is not complete … Francis Byrne is obviously missing") - favorite_courses.group_id is the club that FIRST added a
course. A club's own list is group_courses, read by loadCoursesForGroup (lib/courses). No screen or route may look courses up by that old column."""
import pathlib, re, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
bad, n = [], 0
for d in ("components", "lib", "app"):
    for f in (ROOT / d).rglob("*.ts*"):
        if ".test." in f.name or "e2e" in f.name: continue
        s = f.read_text(encoding="utf-8")
        for m in re.finditer(r'from\("favorite_courses"\)', s):
            n += 1
            if re.search(r'\.(eq|in)\("group_id"', s[m.start():s.find(";", m.start())]): bad.append(f"{f.relative_to(ROOT).as_posix()}:{s.count(chr(10), 0, m.start()) + 1}: courses looked up by the club that first added them - use loadCoursesForGroup")
if n < 10: bad.append(f"only {n} reads found - the check is miswired")
if bad: print("COURSE LISTS: FAIL\n  " + "\n  ".join(bad)); sys.exit(1)
print(f"course lists come from the club's own list: PASS ({n} uses)")
