# Security

Zabaan is a static study app on GitHub Pages. It has **no server, no login, no API keys and no third-party scripts or requests**: fonts, audio and data are all served from this site.

- **Content Security Policy** (in `index.html`): scripts, styles, fonts, audio and data load only from this site (`'self'`). No inline JavaScript, no `eval`, no CDN. Plugins, `<base>` and form submission are blocked.
- **No referrer** is sent; HTTPS is enforced and the CSP has `upgrade-insecure-requests`.
- **Sanitised content**: lesson text is HTML-escaped by `scripts/build.py`; only the build's own markup reaches the page.
- **Service worker** caches only same-origin GET requests.
- **Private by design**: progress stays in your phone's `localStorage`. Backups are files you export yourself; imports are size-limited and validated field by field.
- Pronunciation audio for lessons uses the phone's own text-to-speech; nothing is sent anywhere by the app.

Report problems as a GitHub issue (no personal data, please).
