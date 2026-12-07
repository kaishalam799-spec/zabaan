#!/usr/bin/env python3
"""Download the sources for the 60 daily ayahs (run once; results are committed).

    python3 scripts/fetch_daily_ayah.py

- Translations + transliteration: api.alquran.cloud (Tanzil translations)
    ur.jalandhry (Fateh Muhammad Jalandhry), hi.hindi (Suhel Farooq Khan & Saifur Rahman Nadwi),
    en.sahih (Saheeh International), en.transliteration
- Word-by-word meanings (Urdu, English) + word transliteration: api.quran.com v4
- Recitation audio: everyayah.com, Mahmoud Khalil Al-Husary (Murattal 64 kbps and the Mu'allim teaching recitation)
The Arabic text shown in the app is NOT taken from here: it comes from scripts/quran/quran-simple.json (Tanzil).
"""
import json
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "scripts" / "quran" / "daily-src.json"
AUDIO = ROOT / "audio"
UA = {"User-Agent": "zabaan-study-app-builder"}

# 60 days: Al-Fatiha, then short surahs recited in daily prayer, then two du'as.
DAYS = ([(1, a) for a in range(1, 8)] + [(112, a) for a in range(1, 5)] + [(113, a) for a in range(1, 6)]
        + [(114, a) for a in range(1, 7)] + [(108, a) for a in range(1, 4)] + [(103, a) for a in range(1, 4)]
        + [(106, a) for a in range(1, 5)] + [(110, a) for a in range(1, 4)] + [(109, a) for a in range(1, 7)]
        + [(2, 255)] + [(105, a) for a in range(1, 6)] + [(94, a) for a in range(1, 9)]
        + [(20, a) for a in range(25, 29)] + [(2, 201)])
assert len(DAYS) == 60, len(DAYS)


def get(url, binary=False):
    for i in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
                data = r.read()
                return data if binary else json.loads(data)
        except Exception as e:  # retry transient network errors
            if i == 3:
                raise
            time.sleep(2 + i * 2)


def main():
    out = {"days": []}
    for d, (s, a) in enumerate(DAYS, 1):
        tr = get(f"https://api.alquran.cloud/v1/ayah/{s}:{a}/editions/ur.jalandhry,hi.hindi,en.sahih,en.transliteration")["data"]
        t = {e["edition"]["identifier"]: e["text"] for e in tr}
        wur = get(f"https://api.quran.com/api/v4/verses/by_key/{s}:{a}?words=true&language=ur")["verse"]["words"]
        wen = get(f"https://api.quran.com/api/v4/verses/by_key/{s}:{a}?words=true&language=en")["verse"]["words"]
        words = [{"ur": u["translation"]["text"], "en": e["translation"]["text"], "tr": e["transliteration"]["text"]}
                 for u, e in zip(wur, wen) if u.get("char_type_name") == "word"]
        out["days"].append({"d": d, "s": s, "a": a, "ur": t["ur.jalandhry"], "hi": t["hi.hindi"], "en": t["en.sahih"],
                            "tl": t["en.transliteration"], "words": words})
        name = f"{s:03d}{a:03d}.mp3"
        for folder, src in (("husary", "Husary_64kbps"), ("muallim", "Husary_Muallim_128kbps")):
            p = AUDIO / folder / name
            if not p.exists():
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_bytes(get(f"https://everyayah.com/data/{src}/{name}", binary=True))
        print(d, f"{s}:{a}", len(words), "words")
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
