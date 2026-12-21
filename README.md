# Interceptlet

[日本語README](README.ja.md)

**Stop any request. Rewrite it. Send it.**

A bookmarklet request interceptor. On any page, hook `fetch` / `XMLHttpRequest` / form submissions and edit the URL, method, headers and body before sending — or drop the request entirely.

Unlike Burp Suite or mitmproxy, there is no proxy to configure and no certificate to install: **no install, works on your phone too, and because it runs in the page's own origin, CORS does not apply** to same-origin requests.

- No install, no extension, no proxy
- Runs in the page's own origin, so **CORS does not apply**
- Form fields (including hidden ones) can be edited, added, and removed
- Send forms with navigation, or via fetch without leaving the page
- Busy-site safe: fetch / XHR are record-only by default and stop only on URL-pattern match; form submits always stop
- Exclude patterns (substring, `*wildcard*`, or `/regex/`, one per line) default to analytics traffic (Google Analytics, Cloudflare Insights, …) and are editable in the panel; edits are saved per-origin in the target site's `localStorage`, and excluded requests are neither stopped nor recorded
- Only one request is held at a time — everything else passes through; an edit timeout (60s default) sends as-is
- History with status + response body, same-origin-only scope toggle, pause/resume, clean uninstall

## Use

1. Open https://kurimob-cmd.github.io/Interceptlet/
2. Drag the **Interceptlet** button onto your bookmarks bar
3. Open any page, click the bookmarklet, then submit a form — it stops in the panel. To stop fetch / XHR, type a URL pattern (substring, `*wildcard*`, or `/regex/`) in the panel first
4. Edit it, then **Send** or **Drop**

On mobile: copy the short loader (~1,260 chars) from the distribution page, bookmark any page, edit it — name it `interceptlet` and replace the whole URL field with the code (check it starts with `javascript:`; pasting into the address bar strips the prefix). **Android Chrome: on the target page, type `interceptlet` in the address bar and tap the bookmark suggestion with the star — opening it from the bookmarks list does NOT run it.** iPhone Safari: tap it in your bookmarks while viewing the target page. The full version is ~60,000 characters and can get truncated in a mobile bookmark editor. The loader fetches `payload.js` externally, so strict-CSP sites may block it — use the full version on desktop there.

## Limitations

- Plain navigation (link clicks, address bar) cannot be intercepted
- Iframes, WebSocket, and Service Worker traffic are out of scope
- Hooks disappear on navigation/reload — run it again on the next page
- File uploads can be sent as-is but not edited
- Forbidden headers (Origin, Cookie, Host, …) are set by the browser

## Safety

For your own sites and authorized testing. The mobile loader connects to kurimob-cmd.github.io to fetch its payload, but never sends your request data anywhere.

Single HTML file, ja/en. `payload.js` is the readable source of the bookmarklet embedded in `index.html`.

<!-- redeploy trigger: GitHub Pages deploy timed out on 2026-12-14 -->
