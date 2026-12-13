# Interceptlet

**Stop any request. Rewrite it. Send it.**

A bookmarklet request interceptor. On any page, hook `fetch` / `XMLHttpRequest` / form submissions and edit the URL, method, headers and body before sending — or drop the request entirely.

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

On mobile: bookmark any page, edit it, and paste the copied code into the URL field.

## Limitations

- Plain navigation (link clicks, address bar) cannot be intercepted
- Iframes, WebSocket, and Service Worker traffic are out of scope
- Hooks disappear on navigation/reload — run it again on the next page
- File uploads can be sent as-is but not edited
- Forbidden headers (Origin, Cookie, Host, …) are set by the browser

## Safety

For your own sites and authorized testing. Interceptlet sends nothing anywhere — everything runs inside your browser.

Single HTML file, ja/en. `payload.js` is the readable source of the bookmarklet embedded in `index.html`.
