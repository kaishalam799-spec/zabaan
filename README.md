# Zabaan · Urdu & Arabic in 60 days

A phone-first study app for a **complete beginner** (no reading or writing yet) to learn to read, write and speak **Urdu** and **Arabic** in 60 days, with **one Quran ayah a day**. It works offline once opened.

## 📲 Install on your phone: **https://kaishalam799-spec.github.io/zabaan/install.html**

Free, and **no GitHub account or sign-in is needed**. Open the link in Chrome (Android) or Safari (iPhone) and tap **Install**. If it opened inside WhatsApp or Instagram, tap **⋮ → Open in Chrome** first. You don't need to download anything from this GitHub page. To send it to friends, use **More → Share Zabaan** in the app.

## The 60-day plan (about 50–60 min a day)
| Days | What |
|---|---|
| 1–13 | **The script** (shared by both languages): 28 Arabic letters in small groups, joining, vowel marks (zabar/zer/pesh), Urdu's extra letters (پ ٹ چ ڈ ڑ گ ں ے ھ), Nastaliq, numbers. Review on day 7. |
| 14 | Review |
| 15–55 | **Urdu and Arabic take turns**, one lesson a day: greetings, family, numbers, verbs, food, time, travel, Arabic roots and verb patterns, Urdu poetry and formal Urdu. Review every 7th day. |
| 56 | Surah Al-Fatiha and Al-Ikhlas, word by word |
| 57–60 | Final tests: Urdu, Arabic, script, full mock |

Every day also has **one Quran ayah**: Al-Fatiha, Al-Ikhlas, Al-Falaq, An-Nas, Al-Kawthar, Al-Asr, Quraysh, An-Nasr, Al-Kafirun, Ayat al-Kursi, Al-Fil, Ash-Sharh, the du'a of Musa (20:25–28) and 2:201.

**49 lessons · 641 flashcards · 249 quiz questions · 39 letters with tracing · 60 daily ayahs.**

## What's inside
- **Lessons**: explanation, words and phrases with 🔊 audio (phone text-to-speech), conversations, read-aloud drills, quiz.
- **Letters**: every letter in its 4 joined shapes, and a **tracing pad** to practise writing with your finger.
- **Cards**: spaced-repetition flashcards (script → meaning and meaning → script) from every finished lesson.
- **Quran (daily ayah)**: verified Arabic text, transliteration, tarjama in **Urdu, Hindi and English**, word-by-word meanings, recitation by **Sheikh Mahmoud Khalil Al-Husary** (normal and his slower teaching recording) with repeat and slow speed, and **tajwīd notes** for that ayah (ghunnah, qalqalah, madd lengths, noon sākin rules, lām of Allāh, stopping), plus a full "How to recite" guide.

## Quran text: how it is kept correct
- All Quranic Arabic comes from the **Tanzil Quran Text (Simple)** in `scripts/quran/quran-simple.json`. It is never typed by hand: lessons refer to it by surah:ayah and word number (`{{q:1:6 w2-3}}` or a `## Quran` section), and the build copies the exact text.
- The source adds the Bismillah at the start of ayah 1 of surahs 2–114. It was removed, as in Tanzil's own text, where the Bismillah is not counted as part of those ayahs.
- The build **fails** if a reference doesn't exist, if word-by-word data doesn't line up with the ayah, or if a hand-typed word in the Quran lesson is not found in the Quran text.
- Tajwīd notes are worked out by `scripts/tajweed.py` from the vowel marks (Hafs ʿan ʿĀṣim). Please also recite to a qualified teacher.

## Sources and credits
- Quran text: Tanzil (tanzil.net), Simple edition, used verbatim under its terms (https://tanzil.net/docs/text_license).
- Urdu translation: Fateh Muhammad Jalandhry. Hindi: Suhel Farooq Khan & Saifur Rahman Nadwi. English: Saheeh International. Transliteration: Tanzil. All via api.alquran.cloud.
- Word by word: Quran.com API.
- Recitation: Sheikh Mahmoud Khalil Al-Husary, from everyayah.com.
- Fonts: Noto Nastaliq Urdu and Noto Naskh Arabic, SIL Open Font License 1.1 (`fonts/OFL.txt`).

## Editing
Lessons are plain text in `content/*.txt` (format at the top of `scripts/build.py`). Rebuild with:
```
python3 scripts/build.py
```
`scripts/fetch_daily_ayah.py` downloads the translations, word meanings and audio for the daily ayahs (already done and committed).

See [SECURITY.md](SECURITY.md).
