#!/usr/bin/env python3
"""Build Zabaan's data from the lesson sources in content/.

    python3 scripts/build.py

Reads content/*.txt, checks every lesson and writes data/lessons.json and data/plan.json.

Lesson format (many lessons per file):

=== LESSON <id> | <track S|U|A> | <title>
> one line: why this lesson matters
## Learn | ## Grammar | ## Tip      text: paragraphs, "- " bullets, **bold**, [[script]] or [[ur:script]]
## Letters[: ur]    glyph | name | sound | Devanagari | note
## Words[: ur|ar]   script | transliteration | meaning        (these become flashcards)
## Phrases[: ..]    script | transliteration | meaning        (flashcards too)
## Dialogue[: ..]   A: script | transliteration | meaning
## Read[: ..]       script | transliteration | meaning        (read-aloud drill, answer hidden)
## Quran            <sura>:<ayah>[ w<from>-<to>] | transliteration | meaning   (text copied from the Quran file)
## Quiz             "? question", "- wrong", "+ right", "= explanation"

Track S = shared script lessons (Arabic letters by default), U = Urdu, A = Arabic.
"""
import html
import json
import re
import sys
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONTENT, DATA = ROOT / "content", ROOT / "data"
TRACKS = {"S": "Script", "U": "Urdu", "A": "Arabic"}
DEFAULT_LANG = {"S": "ar", "U": "ur", "A": "ar"}
errors = []


def err(where, msg):
    errors.append(f"{where}: {msg}")


def has_letters(s):
    return any(unicodedata.bidirectional(c) in ("AL", "R") for c in s)


QURAN = json.loads((ROOT / "scripts" / "quran" / "quran-simple.json").read_text(encoding="utf-8"))["surahs"]
QWORDS = {w for s in QURAN.values() for a in s["ayahs"] for w in a.split()}
QMARKS = set("ۖۗۘۙۚۛۜ۩۞")


def quran_words(sura, ayah):
    text = QURAN[str(sura)]["ayahs"][ayah - 1]
    return [w for w in text.split() if not set(w) <= QMARKS]


def quran_ref(ref, where):
    """'1:6' or '1:6 w2-3' -> (exact text, label). Text is taken from the Tanzil file, never typed."""
    m = re.fullmatch(r"(\d+):(\d+)(?:\s+w(\d+)(?:-(\d+))?)?", ref.strip())
    if not m:
        err(where, f"bad Quran reference: {ref}")
        return None
    s, a = int(m.group(1)), int(m.group(2))
    if str(s) not in QURAN or not 1 <= a <= len(QURAN[str(s)]["ayahs"]):
        err(where, f"no such ayah: {ref}")
        return None
    words = quran_words(s, a)
    if m.group(3):
        w1 = int(m.group(3)); w2 = int(m.group(4) or w1)
        if not 1 <= w1 <= w2 <= len(words):
            err(where, f"word range outside ayah ({len(words)} words): {ref}")
            return None
        text = " ".join(words[w1 - 1:w2])
    else:
        text = QURAN[str(s)]["ayahs"][a - 1]
    return text, f"{QURAN[str(s)]['name']} {s}:{a}"


def is_rtl(s):
    return any(unicodedata.bidirectional(c) in ("AL", "R", "AN") for c in s)


def script_span(text, lang):
    return f'<span class="sc {lang}" lang="{lang}" dir="rtl">{text}</span>'


WHERE = [""]


def qspan(m):
    got = quran_ref(m.group(1), WHERE[0])
    if not got:
        return ""
    return script_span(got[0], "ar") + f' <span class="qref">{got[1]}</span>'


def inline(s, lang):
    s = html.escape(s, quote=False)
    s = re.sub(r"\{\{q:([^}]+)\}\}", qspan, s)

    def sc(m):
        body = m.group(1)
        lg = lang
        mm = re.match(r"(ur|ar):(.*)", body, re.S)
        if mm:
            lg, body = mm.group(1), mm.group(2)
        return script_span(body, lg)

    s = re.sub(r"\[\[(.+?)\]\]", sc, s)
    s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
    return s


def text_blocks(lines, lang, where):
    out, para, items = [], [], []

    def flush():
        nonlocal para, items
        if para:
            out.append("<p>" + inline(" ".join(para), lang) + "</p>")
            para = []
        if items:
            out.append("<ul>" + "".join("<li>" + inline(i, lang) + "</li>" for i in items) + "</ul>")
            items = []

    for ln in lines:
        t = ln.strip()
        if not t:
            flush()
        elif t.startswith("- "):
            if para:
                out.append("<p>" + inline(" ".join(para), lang) + "</p>")
                para = []
            items.append(t[2:])
        elif ln.startswith("  ") and items:
            items[-1] += " " + t
        else:
            if items:
                flush()
            para.append(t)
    flush()
    res = "".join(out)
    # Arabic-script text outside [[ ]] would render without the right font/direction
    plain = re.sub(r'<span class="sc[^>]*>.*?</span>', "", res)
    if "اللّٰه" in res or "لِلّٰه" in res:
        err(where, "use the Quran spelling اللَّه, or a {{q:…}} reference")
    if is_rtl(plain):
        err(where, "Arabic-script text outside [[ ]]: " + re.sub(r"<[^>]+>", "", plain)[:80])
    return res


def rows(lines, n, where, name):
    out = []
    for ln in lines:
        if not ln.strip():
            continue
        p = [x.strip() for x in ln.split("|")]
        if len(p) < n:
            err(where, f"{name} line needs {n} fields: {ln}")
            continue
        out.append(p)
    return out


def parse_file(path):
    lessons, cur, sec = [], None, None
    for raw in path.read_text(encoding="utf-8").splitlines():
        if raw.startswith("=== LESSON"):
            p = [x.strip() for x in raw[len("=== LESSON"):].split("|")]
            cur = {"id": p[0], "tr": p[1], "t": p[2], "hook": "", "secs": [], "file": path.name,
                   "strict": len(p) > 3 and p[3] == "quran-strict"}
            lessons.append(cur)
            sec = None
        elif cur is None:
            continue
        elif raw.startswith("> ") and sec is None:
            cur["hook"] = raw[2:].strip()
        elif raw.startswith("## "):
            name, _, arg = raw[3:].partition(":")
            sec = {"name": name.strip().lower(), "arg": arg.strip(), "lines": []}
            cur["secs"].append(sec)
        elif sec is not None:
            sec["lines"].append(raw)
    return lessons


def build_section(sec, L, where):
    n, lines = sec["name"], sec["lines"]
    lang = sec["arg"] if sec["arg"] in ("ur", "ar") else DEFAULT_LANG[L["tr"]]
    if n in ("learn", "grammar", "tip"):
        return {"k": "text", "h": {"learn": "Learn", "grammar": "Grammar", "tip": "Study tip"}[n],
                "html": text_blocks(lines, lang, where)}
    if n == "letters":
        items = []
        for g, name, sound, dev, *note in rows(lines, 4, where, "letter"):
            lg = lang
            mm = re.match(r"(ur|ar):(.*)", g)
            if mm:
                lg, g = mm.group(1), mm.group(2).strip()
            if not is_rtl(g):
                err(where, f"letter glyph is not Arabic script: {g}")
            items.append({"g": g, "n": name, "s": sound, "d": dev, "x": inline(note[0], lg) if note else "", "l": lg})
        return {"k": "letters", "items": items}
    if n in ("words", "phrases", "read"):
        items = []
        for sc, tr, mean, *_ in rows(lines, 3, where, n):
            lg = lang
            mm = re.match(r"(ur|ar):(.*)", sc)
            if mm:
                lg, sc = mm.group(1), mm.group(2).strip()
            if not is_rtl(sc):
                err(where, f"{n}: script column is not Arabic script: {sc}")
            if has_letters(tr) or has_letters(mean):
                err(where, f"{n}: Arabic script in transliteration/meaning: {tr} | {mean}")
            items.append({"w": sc, "t": tr, "m": mean, "l": lg})
        return {"k": n, "items": items}
    if n == "quran":
        items = []
        for ref, tr, mean, *_ in rows(lines, 3, where, "quran"):
            got = quran_ref(ref, where)
            if got:
                items.append({"w": got[0], "ref": got[1], "t": tr, "m": mean, "l": "ar", "q": 1})
        return {"k": "quran", "items": items}
    if n == "dialogue":
        items = []
        for ln in lines:
            t = ln.strip()
            if not t:
                continue
            m = re.match(r"(\w+):\s*(.*)", t)
            if not m:
                err(where, f"dialogue line needs 'Name: ...': {t}")
                continue
            p = [x.strip() for x in m.group(2).split("|")]
            lg = lang
            mm = re.match(r"(ur|ar):(.*)", p[0]) if p else None
            if mm:
                lg, p[0] = mm.group(1), mm.group(2).strip()
            if len(p) < 3 or not is_rtl(p[0]):
                err(where, f"dialogue line needs script | translit | meaning: {t}")
                continue
            items.append({"who": m.group(1), "w": p[0], "t": p[1], "m": p[2], "l": lg})
        return {"k": "dialogue", "items": items}
    if n == "quiz":
        qs, cur = [], None
        for ln in lines:
            t = ln.strip()
            if t.startswith("? "):
                cur = {"q": inline(t[2:], lang), "o": [], "a": -1, "x": ""}
                qs.append(cur)
            elif t.startswith(("- ", "+ ")) and cur:
                if t[0] == "+":
                    if cur["a"] >= 0:
                        err(where, f"two right answers: {t}")
                    cur["a"] = len(cur["o"])
                cur["o"].append(inline(t[2:], lang))
            elif t.startswith("= ") and cur:
                cur["x"] = inline(t[2:], lang)
            elif t:
                err(where, f"quiz line not understood: {t}")
        for q in qs:
            if q["a"] < 0 or len(q["o"]) < 2:
                err(where, f"quiz question without a right answer: {q['q']}")
            if len(set(q["o"])) != len(q["o"]):
                err(where, f"duplicate options: {q['q']}")
        return {"k": "quiz", "items": qs}
    err(where, f"unknown section '{n}'")
    return None


def build_daily():
    """data/ayah.json: one ayah a day. Arabic from the Tanzil file; translations, word meanings and audio from
    scripts/quran/daily-src.json (see fetch_daily_ayah.py); tajweed notes computed by tajweed.py."""
    sys.path.insert(0, str(ROOT / "scripts"))
    from tajweed import analyse
    src = json.loads((ROOT / "scripts" / "quran" / "daily-src.json").read_text(encoding="utf-8"))
    strip = lambda t: re.sub(r"<[^>]+>", "", t or "").strip()
    days = []
    for d in src["days"]:
        where = f"daily ayah day {d['d']} ({d['s']}:{d['a']})"
        sura = QURAN[str(d["s"])]
        text = sura["ayahs"][d["a"] - 1]
        words = quran_words(d["s"], d["a"])
        # Uthmani script (used by the word-by-word source) writes يَا أَيُّهَا as one word
        for i in range(len(words) - 1):
            bare = lambda x: re.sub("[\u064B-\u0655\u0670]", "", x)
            if bare(words[i]) == "يا" and bare(words[i + 1]).startswith("أي"):
                words[i:i + 2] = [words[i] + " " + words[i + 1]]
                break
        if len(words) != len(d["words"]):
            err(where, f"word count {len(words)} (Tanzil) != {len(d['words'])} (word-by-word)")
            continue
        audio = f"{d['s']:03d}{d['a']:03d}.mp3"
        for folder in ("husary", "muallim"):
            if not (ROOT / "audio" / folder / audio).exists():
                err(where, f"missing audio/{folder}/{audio}")
        notes, stop = analyse(text)
        days.append({"d": d["d"], "s": d["s"], "a": d["a"], "name": sura["name"], "sar": sura["ar"], "n": len(sura["ayahs"]),
                     "ar": text, "tl": strip(d["tl"]), "ur": strip(d["ur"]), "hi": strip(d["hi"]), "en": strip(d["en"]),
                     "w": [{"ar": a, "tr": strip(x["tr"]), "ur": strip(x["ur"]), "en": strip(x["en"])} for a, x in zip(words, d["words"])],
                     "tj": notes, "stop": stop, "audio": audio})
    # aʿūdhu (2:67) + bi-llāhi mina sh-shayṭāni r-rajīm (16:98): the words of the istiʿādha, each taken from the Quran text
    bare = lambda x: re.sub("[\u064B-\u0655\u0670]", "", x)
    w67, w98 = quran_words(2, 67), quran_words(16, 98)
    a = [w for w in w67 if bare(w) == "أعوذ"]
    i = [k for k, w in enumerate(w98) if bare(w) == "بالله"]
    if not a or not i or [bare(w) for w in w98[i[0]:i[0] + 4]] != ["بالله", "من", "الشيطان", "الرجيم"]:
        err("istiʿādha", "words not found in 2:67 / 16:98")
        taawwudh = ""
    else:
        taawwudh = " ".join([a[0]] + w98[i[0]:i[0] + 4])
    return {"days": days, "taawwudh": taawwudh, "basmala": QURAN["1"]["ayahs"][0], "tartil": QURAN["73"]["ayahs"][3],
            "credits": "Arabic: Tanzil Quran Text (Simple), tanzil.net. Urdu: Fateh Muhammad Jalandhry. Hindi: Suhel Farooq Khan & Saifur Rahman Nadwi. English: Saheeh International (via Tanzil / api.alquran.cloud). Word by word: Quran.com. Recitation: Sheikh Mahmoud Khalil Al-Husary (everyayah.com)."}


def main():
    DATA.mkdir(exist_ok=True)
    daily = build_daily()
    lessons, ids = [], set()
    for f in sorted(CONTENT.glob("*.txt")):
        for L in parse_file(f):
            where = f"{f.name}:{L['id']}"
            WHERE[0] = where
            if L["id"] in ids:
                err(where, "duplicate id")
            ids.add(L["id"])
            if L["tr"] not in TRACKS:
                err(where, f"unknown track {L['tr']}")
                continue
            blocks = [b for b in (build_section(s, L, where) for s in L["secs"]) if b]
            if L["strict"]:
                # every hand-typed Arabic word (inside [[ ]]) must be a real word of the Quran text
                for sec in L["secs"]:
                    for ln in sec["lines"]:
                        for frag in re.findall(r"\[\[(?:ar:)?(.+?)\]\]", ln):
                            for w in frag.split():
                                if sum(has_letters(c) for c in w) > 2 and w not in QWORDS:
                                    err(where, f"typed word is not in the Quran text, use a {{{{q:…}}}} reference: {w}")
            kinds = [b["k"] for b in blocks]
            if "text" not in kinds or "quiz" not in kinds:
                err(where, "needs a Learn and a Quiz section")
            if not ({"words", "phrases", "letters", "quran"} & set(kinds)):
                err(where, "needs Words, Phrases or Letters")
            lessons.append({"id": L["id"], "tr": L["tr"], "t": inline(L["t"], DEFAULT_LANG[L["tr"]]),
                            "hook": inline(L["hook"], DEFAULT_LANG[L["tr"]]), "b": blocks})
    plan = json.loads((ROOT / "scripts" / "plan.json").read_text())
    planned = []
    for i, day in enumerate(plan["days"], 1):
        if day["d"] != i:
            err("plan", f"day {day['d']} out of order")
        for lid in day.get("lessons", []):
            if lid not in ids:
                err(f"plan day {day['d']}", f"unknown lesson {lid}")
            planned.append(lid)
    for lid in sorted(ids - set(planned)):
        err("plan", f"lesson {lid} is not in any day")
    if errors:
        print("\n".join(errors))
        sys.exit(1)
    order = {lid: i for i, lid in enumerate(planned)}
    lessons.sort(key=lambda l: order[l["id"]])
    cards = {}
    for l in lessons:
        for b in l["b"]:
            if b["k"] in ("words", "phrases", "quran"):
                for it in b["items"]:
                    cards.setdefault((it["l"], it["w"]), l["id"])
    (DATA / "lessons.json").write_text(json.dumps({"tracks": TRACKS, "lessons": lessons}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (DATA / "ayah.json").write_text(json.dumps(daily, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    (DATA / "plan.json").write_text(json.dumps(plan, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    nq = sum(len(b["items"]) for l in lessons for b in l["b"] if b["k"] == "quiz")
    nl = sum(len(b["items"]) for l in lessons for b in l["b"] if b["k"] == "letters")
    by = {t: sum(1 for l in lessons if l["tr"] == t) for t in TRACKS}
    print(f"ok: {len(lessons)} lessons {by}, {len(cards)} flashcards, {nl} letters, {nq} quiz questions, {len(plan['days'])} days, {len(daily['days'])} daily ayahs")


if __name__ == "__main__":
    main()
