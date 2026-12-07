"""Tajweed notes for one ayah, read off the vowel marks of the Tanzil Simple text (Hafs ʿan ʿĀṣim).

Only rules that follow mechanically from the letters and marks are reported:
noon sākin / tanwīn (iẓhār, idghām, iqlāb, ikhfāʾ), mīm sākin, ghunnah on nّ/mّ, qalqalah,
madd (ṭabīʿī, muttaṣil, munfaṣil, lāzim, ʿāriḍ at the stop), lām of the word Allāh, sun letters, waqf signs.
The app tells the learner to confirm with a teacher.
"""
import re

FATHA, DAMMA, KASRA, SUKUN, SHADDA = "َ", "ُ", "ِ", "ْ", "ّ"
TAN = {"ً": "an", "ٌ": "un", "ٍ": "in"}
DAGGER, MADDAH = "ٰ", "ٓ"
MARKS = set("ًٌٍَُِّْٰٕٓٔ")
WAQF = {"ۖ": ("ṣalā", "stopping is allowed, but continuing is better"),
        "ۗ": ("qalā", "stopping here is better"),
        "ۚ": ("jīm", "you may stop or continue"),
        "ۛ": ("muʿānaqa", "stop at one of the two marks, not both"),
        "ۘ": ("mīm", "stop here (needed for the meaning)"),
        "ۙ": ("lā", "do not stop here")}
HAMZA = set("ءأإؤئآ")
THROAT = set("ءأإؤئآهعحغخ")
YANMU = set("ينمو")
QALQALA = set("قطبجد")
HEAVY = set("خصضغطقظ")
SUN = set("تثدذرزسشصضطظلن")


def units(word):
    """'بِسْمِ' -> [('ب', 'ِ'), ('س', 'ْ'), ('م', 'ِ')]"""
    out = []
    for ch in word:
        if ch in MARKS and out:
            out[-1][1] += ch
        elif ch not in MARKS:
            out.append([ch, ""])
    return [(b, m) for b, m in out]


def vowel(m):
    for v in (FATHA, DAMMA, KASRA):
        if v in m:
            return v
    for t in TAN:
        if t in m:
            return t
    return ""


def is_madd_letter(prev, cur):
    """cur is a long-vowel letter carried by prev's short vowel."""
    (pb, pm), (cb, cm) = prev, cur
    if cm:  # a madd letter carries no mark of its own
        return False
    if cb in "اى" and FATHA in pm and not any(t in pm for t in TAN):
        return True
    if cb == "ي" and KASRA in pm:
        return True
    if cb == "و" and DAMMA in pm:
        return True
    return False


def analyse(text):
    tokens = text.split()
    words = [w for w in tokens if not set(w) <= set(WAQF)]
    stops = [w for w in tokens if set(w) <= set(WAQF)]
    U = [units(w) for w in words]
    notes = {}

    def add(rule, word, how):
        notes.setdefault(rule, {"how": how, "words": []})
        if word not in notes[rule]["words"]:
            notes[rule]["words"].append(word)

    def next_letter(wi, ui):
        """First pronounced letter after unit ui of word wi (crossing into the next word)."""
        u = U[wi]
        j = ui + 1
        while j < len(u) and u[j][0] in "اى" and not u[j][1]:
            j += 1
        if j < len(u):
            return u[j]
        if wi + 1 < len(U):
            nu = U[wi + 1]
            # before hamzat al-waṣl the n / m takes a helping vowel, so none of these rules apply
            if nu and nu[0][0] == "ا" and not nu[0][1]:
                return None
            return nu[0]
        return None

    last = len(U) - 1
    for wi, u in enumerate(U):
        w = words[wi]
        bare = re.sub("[ً-ٰٕ]", "", w)
        # lām of Allāh
        if bare in ("الله", "لله", "بالله", "والله", "فالله", "تالله", "اللهم", "ولله", "فلله"):
            light = "After a kasra (i) the lām of Allāh is thin and light: bismi-llāh, lillāh."
            heavy = "After a or u (or when you start with it) the lām of Allāh is full and heavy (tafkhīm): qul huwa-llāh, rounded mouth."
            if bare in ("لله", "بالله", "ولله", "فلله"):
                add("Light lām in Allāh", w, light)
            elif bare in ("والله", "فالله", "تالله"):
                add("Heavy lām in Allāh", w, heavy)
            elif wi == 0:
                add("Heavy lām in Allāh", w, heavy)
            else:
                pu = U[wi - 1]
                pv = vowel(pu[-1][1]) or (vowel(pu[-2][1]) if len(pu) > 1 else "")
                add("Light lām in Allāh" if pv in (KASRA, "\u064D") else "Heavy lām in Allāh", w, light if pv in (KASRA, "\u064D") else heavy)
        # article: sun / moon
        if len(u) > 2 and u[0][0] == "ا" and not u[0][1] and u[1][0] == "ل":
            if bare.startswith("الله"):
                pass
            elif SHADDA in u[2][1] and u[2][0] in SUN:
                add("Sun letter (silent l)", w, "The l of al- is not pronounced; the next letter is doubled: ar-raḥmān, an-nās.")
            elif SUKUN in u[1][1]:
                add("Moon letter (clear l)", w, "The l of al- has a sukūn and is pronounced clearly: al-ḥamdu, al-falaq.")
        for ui, (b, m) in enumerate(u):
            final_of_ayah = wi == last and ui == len(u) - 1
            if SHADDA in m and b in "نم":
                add("Ghunnah", w, "A doubled n or m (with shadda) is nasalised: hold the sound in the nose for 2 counts.")
            if b in QALQALA and (SUKUN in m or final_of_ayah):
                add("Qalqalah", w, "ق ط ب ج د with no vowel (or at the stop) are released with a light echo or bounce: not a full vowel, just a small 'b-uh'." if not final_of_ayah else
                    "ق ط ب ج د with no vowel (or at the stop) are released with a light echo or bounce. At the end of an ayah the bounce is strongest.")
            # noon sākin / tanwīn
            tanween = any(t in m for t in TAN)
            if (b == "ن" and SUKUN in m) or tanween:
                if final_of_ayah or (tanween and wi == last and ui >= len(u) - 2):
                    continue
                nx = next_letter(wi, ui)
                if not nx:
                    continue
                nb = nx[0]
                same_word = not tanween and ui + 1 < len(u)
                label = "tanwīn" if tanween else "n with sukūn"
                if nb in THROAT:
                    add("Iẓhār (clear n)", w, f"The {label} comes before a throat letter (ء ه ع ح غ خ): say the n clearly, no nasal hold.")
                elif same_word:
                    if nb == "ب":
                        add("Iqlāb (n becomes m)", w, f"The {label} before ب turns into a hidden m sound with ghunnah (2 counts).")
                    elif nb in YANMU:
                        add("Iẓhār (clear n)", w, "Inside one word, n before ي و is said clearly.")
                    else:
                        add("Ikhfāʾ (hidden n)", w, f"The {label} is hidden: half-way between n and the next letter, with ghunnah (2 counts).")
                elif nb in YANMU:
                    add("Idghām with ghunnah", w, f"The {label} merges into the next ي ن م و, with a nasal hold of 2 counts.")
                elif nb in "لر":
                    add("Idghām without ghunnah", w, f"The {label} merges completely into the next ل or ر, without nasal sound.")
                elif nb == "ب":
                    add("Iqlāb (n becomes m)", w, f"The {label} before ب turns into a hidden m sound with ghunnah (2 counts).")
                else:
                    add("Ikhfāʾ (hidden n)", w, f"The {label} is hidden: half-way between n and the next letter, with ghunnah (2 counts).")
            if b == "م" and SUKUN in m and not final_of_ayah:
                nx = next_letter(wi, ui)
                if nx and nx[0] == "ب":
                    add("Ikhfāʾ shafawī (m before b)", w, "m with sukūn before ب: lips close gently, with ghunnah (2 counts).")
                elif nx and nx[0] == "م":
                    add("Idghām shafawī (m into m)", w, "m with sukūn merges into the next m, with ghunnah (2 counts).")
                elif nx and nx[0] in "وف":
                    add("Iẓhār shafawī (clear m)", w, "m with sukūn before و or ف: say the m clearly; take care not to hide it.")
            # madd
            if ui > 0 and is_madd_letter(u[ui - 1], (b, m)) or DAGGER in m:
                after = u[ui + 1] if ui + 1 < len(u) else None
                nxt = U[wi + 1] if wi < last else None
                if after is None and b == "ا" and re.sub("[\u064B-\u0655\u0670]", "", w) in ("أنا", "وأنا", "فأنا"):
                    if wi == last:
                        add("Madd ʿāriḍ at the stop (2, 4 or 6)", w, "Stopping on the last word: hold the long vowel 2, 4 or 6 counts.")
                    else:
                        add("Silent alif in anā", w, "The last alif of anā is NOT stretched when you read on: say 'ana'. Only when you stop on it, say 'anā'.")
                elif after is None and nxt and nxt[0][0] == "ا" and not nxt[0][1]:
                    add("Long vowel dropped before waṣl", w, "This word ends in a long vowel, but the next word starts with a silent alif (al-, ihdi…). Reading on, the long vowel becomes short: fid-dunyā, walaḍ-ḍāllīn. Only if you stop on this word is it long.")
                elif after and after[0] in HAMZA:
                    add("Madd muttaṣil (4–5 counts)", w, "A long vowel followed by hamza in the same word is stretched 4 or 5 counts.")
                elif after and SHADDA in after[1]:
                    add("Madd lāzim (6 counts)", w, "A long vowel followed by a doubled letter is stretched 6 counts: aḍ-ḍāāāllīn.")
                elif after is None and wi < last and U[wi + 1][0][0] in HAMZA and U[wi + 1][0][0] != "ا":
                    add("Madd munfaṣil (4–5 counts)", w, "A long vowel at the end of a word, and the next word starts with hamza: stretch 4 or 5 counts.")
                elif wi == last and ui == len(u) - 2:
                    add("Madd ʿāriḍ at the stop (2, 4 or 6)", w, "Stopping on the last word makes the final letter silent, so the long vowel before it may be held 2, 4 or 6 counts (keep the same length every time).")
                else:
                    add("Madd ṭabīʿī (2 counts)", w, "A natural long vowel ā, ī, ū: hold it exactly 2 counts (two finger taps).")
            if MADDAH in m:
                add("Madd sign ~ (long)", w, "The wavy madd sign means a long stretch: 4–6 counts.")
    heavy = [w for w in words if set(re.sub("[ً-ٰٕ]", "", w)) & HEAVY]
    if heavy:
        notes["Heavy letters"] = {"how": "خ ص ض غ ط ق ظ are always heavy (tafkhīm): raise the back of the tongue so the vowel sounds deep and full.", "words": heavy}
    for s in stops:
        name, how = WAQF[s]
        notes.setdefault("Pause sign " + s + " (" + name + ")", {"how": how, "words": []})
    lw = U[last]
    end = lw[-1]
    if "ً" in end[1] or (end[0] == "ا" and len(lw) > 1 and "ً" in lw[-2][1]):
        stop = "The ayah ends in -an: when you stop, say a long ā instead (ʿilman → ʿilmā)."
    elif end[0] == "ة":
        stop = "The ayah ends in ة: when you stop, it becomes a soft h."
    else:
        stop = "When you stop at the end of the ayah, drop the final short vowel or -un/-in: say the last letter with sukūn (ar-raḥīmi → ar-raḥīm)."
    order = ["Ghunnah", "Iẓhār (clear n)", "Idghām with ghunnah", "Idghām without ghunnah", "Iqlāb (n becomes m)", "Ikhfāʾ (hidden n)",
             "Ikhfāʾ shafawī (m before b)", "Idghām shafawī (m into m)", "Iẓhār shafawī (clear m)", "Qalqalah",
             "Madd lāzim (6 counts)", "Madd muttaṣil (4–5 counts)", "Madd munfaṣil (4–5 counts)", "Madd sign ~ (long)", "Madd ʿāriḍ at the stop (2, 4 or 6)",
             "Madd ṭabīʿī (2 counts)", "Long vowel dropped before waṣl", "Silent alif in anā", "Heavy lām in Allāh", "Light lām in Allāh", "Sun letter (silent l)", "Moon letter (clear l)", "Heavy letters"]
    ranked = sorted(notes.items(), key=lambda kv: order.index(kv[0]) if kv[0] in order else 99)
    return [{"rule": k, "how": v["how"], "words": v["words"]} for k, v in ranked], stop
