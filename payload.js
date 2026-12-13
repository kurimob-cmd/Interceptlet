function interceptletMain() {
  'use strict';
  if (window.__interceptlet) { window.__interceptlet.show(); return; }
  var JA = (navigator.language || '').toLowerCase().indexOf('ja') === 0;
  var L = JA ? {
    title: 'Interceptlet', waiting: 'フォーム送信待ち… fetch / XHR は記録のみです（URLパターン一致で停止）',
    on: '横取り中', off: '停止中', scopeAll: '全部', scopeSame: '同一オリジンのみ',
    send: '送信', sendFetch: 'fetchで送信（遷移なし）', drop: '破棄', sendAll: '待機中を全部そのまま送信',
    method: 'メソッド', url: 'URL', headers: 'ヘッダ（1行に Name: value）', body: 'ボディ',
    fields: 'フィールド', addField: '＋ フィールド追加', queue: '待機', history: '履歴',
    result: '結果', dropped: '破棄しました', noBody: '（ボディなし）',
    fileNote: 'ファイルを含むためボディは編集できません。そのまま送信できます。',
    close: '終了（フック解除）', collapse: '最小化', expand: '開く',
    formNote: '送信するとページ遷移します。fetch送信なら遷移せず結果を表示します。',
    pattern: '停止するURLパターン（fetch / XHR 用）', patternPh: '例: /api/checkout  *order*  /regex/',
    patternNote: 'フォーム送信は常に停止。fetch / XHR はパターン一致時のみ停止し、それ以外は記録のみ。同時に止めるのは1件までで、他は素通りします。',
    exclude: '除外パターン（1行に1つ。停止も記録もしない）',
    excludePh: '部分一致 / *ワイルドカード* / /正規表現/',
    excludeNote: '初期値はアナリティクス系。行を消せばその除外も解除されます。# で始まる行はコメント。設定はこのサイト（オリジン）の localStorage に保存されます。',
    excludeReset: '除外を初期値に戻す',
    timeout: '編集タイムアウト（そのまま送信）', timeoutOff: 'なし', autoSend: 'あと {s} 秒でそのまま送信します（入力で延長）', rec: '記録'
  } : {
    title: 'Interceptlet', waiting: 'Waiting for a form submit… fetch / XHR are record-only (stopped only on URL pattern match)',
    on: 'Intercepting', off: 'Paused', scopeAll: 'All origins', scopeSame: 'Same-origin only',
    send: 'Send', sendFetch: 'Send via fetch (no navigation)', drop: 'Drop', sendAll: 'Send all queued as-is',
    method: 'Method', url: 'URL', headers: 'Headers (one "Name: value" per line)', body: 'Body',
    fields: 'Fields', addField: '+ Add field', queue: 'queued', history: 'History',
    result: 'Result', dropped: 'Dropped', noBody: '(no body)',
    fileNote: 'Contains files: body cannot be edited, but can be sent as-is.',
    close: 'Close (remove hooks)', collapse: 'Minimize', expand: 'Open',
    formNote: 'Send navigates the page. Fetch-send shows the result without navigating.',
    pattern: 'Stop URL pattern (for fetch / XHR)', patternPh: 'e.g. /api/checkout  *order*  /regex/',
    patternNote: 'Form submits always stop. fetch / XHR stop only on pattern match, otherwise record-only. Only one request is held at a time; others pass through.',
    exclude: 'Exclude patterns (one per line; never stopped or recorded)',
    excludePh: 'substring / *wildcard* / /regex/',
    excludeNote: 'Defaults cover analytics traffic. Delete a line to stop excluding it. Lines starting with # are comments. Saved in this site\'s (origin\'s) localStorage.',
    excludeReset: 'Reset exclusions to defaults',
    timeout: 'Edit timeout (send as-is)', timeoutOff: 'Off', autoSend: 'Sending as-is in {s}s (typing extends)', rec: 'REC'
  };

  var origFetch = window.fetch;
  var xhrProto = XMLHttpRequest.prototype;
  var origOpen = xhrProto.open, origSetHeader = xhrProto.setRequestHeader,
      origSend = xhrProto.send, origAbort = xhrProto.abort;
  var formProto = HTMLFormElement.prototype;
  var origFormSubmit = formProto.submit;

  var DEFAULT_EXCLUDE = ['google-analytics.', 'analytics.google.', 'googletagmanager.',
    'cloudflareinsights.', 'doubleclick.', 'connect.facebook.', 'hotjar.', 'segment.io',
    'segment.com', 'mixpanel.', 'amplitude.', 'sentry.io', 'fullstory.', 'clarity.ms',
    'bat.bing.', 'scorecardresearch.', 'quantserve.', 'newrelic.', 'nr-data.net',
    'datadoghq.', 'bugsnag.', 'rollbar.', 'loggly.'].join('\n');
  var EXCLUDE_KEY = 'interceptlet.exclude.v1';
  function loadExclude() {
    try {
      var saved = window.localStorage.getItem(EXCLUDE_KEY);
      return saved === null ? DEFAULT_EXCLUDE : saved;
    } catch (e) { return DEFAULT_EXCLUDE; }
  }
  function saveExclude() {
    try { window.localStorage.setItem(EXCLUDE_KEY, state.exclude); } catch (e) {}
  }

  var state = { on: true, sameOnly: false, queue: [], current: null, history: [], collapsed: false,
                pattern: '', exclude: loadExclude(), timeoutSec: 60, timer: null, tick: null, deadline: 0 };

  /* ---------- panel UI (Shadow DOM) ---------- */
  var host = document.createElement('div');
  host.id = 'interceptlet-host';
  host.style.cssText = 'position:fixed;left:8px;right:8px;bottom:8px;z-index:2147483647;width:auto;max-width:470px;margin-left:auto;';
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML =
    '<style>' +
    ':host{all:initial}' +
    '*{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI","Hiragino Sans","Noto Sans JP",sans-serif}' +
    '.panel{background:#11161d;color:#e6edf3;border:1px solid #3a4552;border-radius:14px;box-shadow:0 16px 48px rgba(0,0,0,.65);overflow:hidden;font-size:14px;line-height:1.5;max-height:94dvh;display:flex;flex-direction:column}' +
    '.head{display:flex;align-items:center;gap:8px;padding:10px 12px;background:#1a2230;border-bottom:1px solid #30363d;flex-wrap:wrap}' +
    '.title{font-weight:900;font-size:15px;color:#f0b429;letter-spacing:.5px}' +
    '.badge{background:#7a2d12;color:#ffd8a8;border-radius:999px;padding:2px 10px;font-size:12px;font-weight:800}' +
    '.sp{flex:1}' +
    'button{cursor:pointer;border-radius:9px;border:1px solid #3a4552;background:#232d3b;color:#e6edf3;font-weight:700;font-size:13.5px;min-height:44px;padding:8px 13px}' +
    'button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid #79c0ff;outline-offset:1px}' +
    '.tog[aria-pressed="true"]{background:#f0b429;color:#241a00;border-color:#f0b429}' +
    '.body{overflow:auto;padding:12px;min-height:0}' +
    '.settings{padding:10px 12px;border-bottom:1px solid #30363d;background:#0f141c;overflow:auto;max-height:52dvh}' +
    '.settings textarea.exclude{min-height:76px;font-size:13.5px}' +
    '.settings .reset{margin-top:8px}' +
    '.settings label{margin:0 0 4px}' +
    '.setrow{display:flex;align-items:center;gap:8px;margin-top:8px}.setrow label{margin:0;flex:1}' +
    '.kind{display:inline-block;font-family:ui-monospace,monospace;font-weight:800;font-size:12px;background:#123524;color:#7ee787;border:1px solid #2a5c3e;border-radius:6px;padding:2px 8px;text-transform:uppercase}' +
    'label{display:block;font-size:12.5px;font-weight:800;color:#a8b8c8;margin:10px 0 4px}' +
    'input[type=text],textarea,select{width:100%;background:#0a0e14;color:#e6edf3;border:1px solid #3a4552;border-radius:9px;padding:10px;font-size:16px}' +
    'textarea{font-family:ui-monospace,monospace;font-size:13.5px;min-height:74px;resize:vertical}' +
    '.row{display:flex;gap:8px}.row>*{flex:1}.row .m{flex:0 0 118px}' +
    '.frow{display:flex;gap:6px;margin:6px 0}.frow input{flex:1;min-width:0}' +
    '.frow .del{flex:0 0 44px;padding:8px 0;color:#ff9d97}' +
    '.actions{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap;position:sticky;bottom:-12px;background:#11161d;padding:10px 0 12px}' +
    '.send{background:#166e2e;color:#fff;border-color:#166e2e;flex:1;font-size:15px}' +
    '.sendf{background:#1c4d7a;color:#fff;border-color:#1c4d7a;flex:1}' +
    '.drop{background:#b62324;color:#fff;border-color:#b62324;flex:0 0 96px}' +
    '.note{color:#a8b8c8;font-size:12.5px;margin-top:8px}' +
    '.waiting{color:#a8b8c8;text-align:center;padding:18px 6px;font-weight:700}' +
    '.result{background:#0a0e14;border:1px solid #30363d;border-radius:10px;padding:10px;margin-top:12px;font-family:ui-monospace,monospace;font-size:12.5px;white-space:pre-wrap;word-break:break-all;max-height:200px;overflow:auto;color:#c8f7d4}' +
    '.hist{margin-top:12px}.hist h4{margin:0 0 6px;font-size:12.5px;color:#a8b8c8}' +
    '.hitem{display:block;width:100%;text-align:left;font-family:ui-monospace,monospace;font-size:12px;min-height:44px;margin:4px 0;word-break:break-all}' +
    '.st{font-weight:900}.ok{color:#7ee787}.ng{color:#ff9d97}' +
    'select{width:auto;min-height:44px;font-size:13.5px;font-weight:700}' +
    '@media (max-width:520px){.panel{max-height:96dvh}.settings{max-height:30dvh;padding:8px 10px}' +
    '.settings textarea.exclude{min-height:44px}.head{gap:6px;padding:8px 10px}button{padding:8px 10px}' +
    '.body{padding:10px}.actions{bottom:-10px}.drop{flex-basis:80px}.row .m{flex-basis:104px}}' +
    '</style>' +
    '<div class="panel" role="dialog" aria-label="Interceptlet">' +
      '<div class="head">' +
        '<span class="title">🪝 ' + L.title + '</span>' +
        '<span class="badge" id="qBadge" hidden></span>' +
        '<span class="sp"></span>' +
        '<button class="tog" id="onBtn" aria-pressed="true">' + L.on + '</button>' +
        '<select id="scopeSel" aria-label="scope"><option value="all">' + L.scopeAll + '</option><option value="same">' + L.scopeSame + '</option></select>' +
        '<button id="collapseBtn" aria-label="' + L.collapse + '">−</button>' +
        '<button id="closeBtn" aria-label="' + L.close + '">✕</button>' +
      '</div>' +
      '<div class="settings" id="settingsEl">' +
        '<label for="patternIn">' + L.pattern + '</label>' +
        '<input type="text" id="patternIn" placeholder="' + L.patternPh + '" autocomplete="off" spellcheck="false">' +
        '<label for="excludeIn">' + L.exclude + '</label>' +
        '<textarea class="exclude" id="excludeIn" rows="4" placeholder="' + L.excludePh + '" autocomplete="off" spellcheck="false" aria-describedby="excludeNote"></textarea>' +
        '<div class="note" id="excludeNote">' + L.excludeNote + '</div>' +
        '<button type="button" class="reset" id="excludeReset">' + L.excludeReset + '</button>' +
        '<div class="setrow"><label for="timeoutSel">' + L.timeout + '</label>' +
        '<select id="timeoutSel"><option value="0">' + L.timeoutOff + '</option><option value="5">5s</option><option value="15">15s</option><option value="30">30s</option><option value="60" selected>60s</option><option value="120">120s</option></select></div>' +
        '<div class="note">' + L.patternNote + '</div>' +
      '</div>' +
      '<div class="body" id="bodyEl"></div>' +
    '</div>';
  (document.body || document.documentElement).appendChild(host);
  var bodyEl = root.getElementById('bodyEl');
  var settingsEl = root.getElementById('settingsEl');
  var patternIn = root.getElementById('patternIn');
  patternIn.oninput = function () { state.pattern = patternIn.value; };
  var excludeIn = root.getElementById('excludeIn');
  excludeIn.value = state.exclude;
  excludeIn.oninput = function () { state.exclude = excludeIn.value; saveExclude(); };
  root.getElementById('excludeReset').onclick = function () {
    state.exclude = DEFAULT_EXCLUDE;
    excludeIn.value = DEFAULT_EXCLUDE;
    saveExclude();
  };
  root.getElementById('timeoutSel').onchange = function (e) {
    state.timeoutSec = parseInt(e.target.value, 10) || 0;
    if (state.current) { startTimer(); render(); }
  };
  bodyEl.addEventListener('input', function () { if (state.current) startTimer(); });
  var qBadge = root.getElementById('qBadge');

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function updateBadge() {
    var n = state.queue.length;
    qBadge.hidden = n === 0;
    qBadge.textContent = n + ' ' + L.queue;
  }

  /* ---------- queue / editor ---------- */
  function enqueue(req) {
    return new Promise(function (resolve) {
      req.resolve = resolve;
      state.queue.push(req);
      updateBadge();
      pump();
    });
  }
  function clearTimer() {
    if (state.timer) clearTimeout(state.timer);
    if (state.tick) clearInterval(state.tick);
    state.timer = null; state.tick = null; state.deadline = 0;
  }
  function startTimer() {
    clearTimer();
    if (!state.current || !state.timeoutSec) return;
    state.deadline = Date.now() + state.timeoutSec * 1000;
    state.timer = setTimeout(function () {
      var req = state.current;
      if (!req) return;
      decide({ action: 'send', viaFetch: false, method: req.method, url: req.url,
               headers: req.headers, bodyText: req.bodyText, bodyChanged: false, asIs: true, timedOut: true });
    }, state.timeoutSec * 1000);
    state.tick = setInterval(function () {
      var n = root.getElementById('countNote');
      if (n) n.textContent = L.autoSend.replace('{s}', Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000)));
    }, 500);
  }
  function busy() { return !!state.current || state.queue.length > 0; }
  function pump() {
    if (state.current || !state.queue.length) { render(); return; }
    state.current = state.queue.shift();
    updateBadge();
    render();
    startTimer();
  }
  function decide(decision) {
    clearTimer();
    var req = state.current;
    state.current = null;
    if (req) req.resolve(decision);
    pump();
  }
  function headersToText(headers) {
    return headers.map(function (h) { return h[0] + ': ' + h[1]; }).join('\n');
  }
  function textToHeaders(text) {
    var out = [];
    text.split('\n').forEach(function (line) {
      var i = line.indexOf(':');
      if (i > 0) out.push([line.slice(0, i).trim(), line.slice(i + 1).trim()]);
    });
    return out;
  }

  function render() {
    bodyEl.innerHTML = '';
    if (state.collapsed) { bodyEl.style.display = 'none'; settingsEl.style.display = 'none'; return; }
    bodyEl.style.display = ''; settingsEl.style.display = '';
    var req = state.current;
    if (!req) {
      bodyEl.appendChild(el('div', 'waiting', L.waiting));
    } else {
      var kind = el('span', 'kind', req.kind);
      bodyEl.appendChild(kind);
      if (state.timeoutSec) {
        var cn = el('div', 'note', L.autoSend.replace('{s}', state.timeoutSec));
        cn.id = 'countNote'; cn.setAttribute('aria-live', 'polite');
        bodyEl.appendChild(cn);
      }
      var row = el('div', 'row');
      var mWrap = el('div', 'm');
      mWrap.appendChild(el('label', null, L.method));
      var methodIn = el('input'); methodIn.type = 'text'; methodIn.value = req.method;
      methodIn.setAttribute('aria-label', L.method);
      mWrap.appendChild(methodIn);
      var uWrap = el('div');
      uWrap.appendChild(el('label', null, L.url));
      var urlIn = el('input'); urlIn.type = 'text'; urlIn.value = req.url;
      urlIn.setAttribute('aria-label', L.url);
      uWrap.appendChild(urlIn);
      row.appendChild(mWrap); row.appendChild(uWrap);
      bodyEl.appendChild(row);

      var headersIn = null, bodyIn = null, fieldRows = null;
      if (req.kind !== 'form') {
        bodyEl.appendChild(el('label', null, L.headers));
        headersIn = el('textarea'); headersIn.value = headersToText(req.headers);
        headersIn.setAttribute('aria-label', L.headers);
        bodyEl.appendChild(headersIn);
        bodyEl.appendChild(el('label', null, L.body));
        bodyIn = el('textarea');
        bodyIn.value = req.bodyText == null ? '' : req.bodyText;
        bodyIn.placeholder = L.noBody;
        bodyIn.setAttribute('aria-label', L.body);
        if (!req.bodyEditable) bodyIn.disabled = true;
        bodyEl.appendChild(bodyIn);
        if (!req.bodyEditable && req.bodyText != null) bodyEl.appendChild(el('div', 'note', L.fileNote));
      } else {
        bodyEl.appendChild(el('label', null, L.fields));
        fieldRows = el('div');
        req.fields.forEach(function (f) { fieldRows.appendChild(makeFieldRow(f)); });
        bodyEl.appendChild(fieldRows);
        var addBtn = el('button', null, L.addField);
        addBtn.type = 'button';
        addBtn.onclick = function () {
          var f = { name: '', value: '', control: null, added: true };
          req.fields.push(f);
          fieldRows.appendChild(makeFieldRow(f));
        };
        bodyEl.appendChild(addBtn);
        bodyEl.appendChild(el('div', 'note', L.formNote));
      }

      function makeFieldRow(f) {
        var r = el('div', 'frow');
        var n = el('input'); n.type = 'text'; n.value = f.name; n.placeholder = 'name';
        n.setAttribute('aria-label', 'field name');
        var v = el('input'); v.type = 'text'; v.value = f.value; v.placeholder = 'value';
        v.setAttribute('aria-label', 'field value');
        if (f.file) { v.disabled = true; v.value = '(file)'; }
        n.oninput = function () { f.name = n.value; };
        v.oninput = function () { f.value = v.value; };
        var del = el('button', 'del', '✕'); del.type = 'button';
        del.setAttribute('aria-label', 'remove field');
        del.onclick = function () {
          f.removed = true;
          r.remove();
        };
        r.appendChild(n); r.appendChild(v); r.appendChild(del);
        return r;
      }

      var actions = el('div', 'actions');
      var sendBtn = el('button', 'send', L.send); sendBtn.type = 'button';
      sendBtn.onclick = function () {
        decide({
          action: 'send', viaFetch: false,
          method: methodIn.value.trim().toUpperCase() || req.method,
          url: urlIn.value.trim() || req.url,
          headers: headersIn ? textToHeaders(headersIn.value) : req.headers,
          bodyText: bodyIn ? bodyIn.value : req.bodyText,
          bodyChanged: bodyIn ? bodyIn.value !== (req.bodyText || '') : false
        });
      };
      actions.appendChild(sendBtn);
      if (req.kind === 'form') {
        var sfBtn = el('button', 'sendf', L.sendFetch); sfBtn.type = 'button';
        sfBtn.onclick = function () {
          decide({
            action: 'send', viaFetch: true,
            method: methodIn.value.trim().toUpperCase() || req.method,
            url: urlIn.value.trim() || req.url,
            headers: req.headers, bodyText: null, bodyChanged: false
          });
        };
        actions.appendChild(sfBtn);
      }
      var dropBtn = el('button', 'drop', L.drop); dropBtn.type = 'button';
      dropBtn.onclick = function () { decide({ action: 'drop' }); };
      actions.appendChild(dropBtn);
      bodyEl.appendChild(actions);

      if (state.queue.length) {
        var allBtn = el('button', null, L.sendAll + ' (' + state.queue.length + ')');
        allBtn.type = 'button'; allBtn.style.marginTop = '8px'; allBtn.style.width = '100%';
        allBtn.onclick = function () {
          var pending = state.queue.splice(0);
          updateBadge();
          pending.forEach(function (r) {
            r.resolve({ action: 'send', viaFetch: false, method: r.method, url: r.url,
                        headers: r.headers, bodyText: r.bodyText, bodyChanged: false, asIs: true });
          });
          render();
        };
        bodyEl.appendChild(allBtn);
      }
      setTimeout(function () { urlIn.focus(); urlIn.select(); }, 30);
    }
    renderResultAndHistory();
  }

  var lastResult = null;
  function renderResultAndHistory() {
    if (lastResult) {
      var box = el('div', 'result');
      box.textContent = lastResult;
      bodyEl.appendChild(box);
    }
    if (state.history.length) {
      var hist = el('div', 'hist');
      hist.appendChild(el('h4', null, L.history));
      state.history.slice(-12).reverse().forEach(function (h) {
        var b = el('button', 'hitem');
        b.type = 'button';
        var st = el('span', 'st ' + (h.status >= 200 && h.status < 400 ? 'ok' : 'ng'),
                    h.status == null ? 'DROP' : String(h.status));
        b.appendChild(st);
        b.appendChild(document.createTextNode(' ' + (h.recordOnly ? L.rec + ' ' : '') + h.method + ' ' + h.url));
        b.onclick = function () {
          lastResult = h.method + ' ' + h.url + '\n' +
            (h.status == null ? L.dropped : 'HTTP ' + h.status) +
            (h.respText ? '\n\n' + h.respText : '');
          render();
        };
        hist.appendChild(b);
      });
      bodyEl.appendChild(hist);
    }
  }
  function record(h) {
    state.history.push(h);
    if (state.history.length > 50) state.history.splice(0, state.history.length - 50);
    if (h.status != null && !h.recordOnly) {
      lastResult = h.method + ' ' + h.url + '\nHTTP ' + h.status +
        (h.respText ? '\n\n' + h.respText.slice(0, 4000) : '');
    }
    if (!state.current) render(); // never rebuild the editor under the user's hands
  }

  /* ---------- header controls ---------- */
  var onBtn = root.getElementById('onBtn');
  onBtn.onclick = function () {
    state.on = !state.on;
    onBtn.setAttribute('aria-pressed', String(state.on));
    onBtn.textContent = state.on ? L.on : L.off;
  };
  root.getElementById('scopeSel').onchange = function (e) {
    state.sameOnly = e.target.value === 'same';
  };
  var collapseBtn = root.getElementById('collapseBtn');
  collapseBtn.onclick = function () {
    state.collapsed = !state.collapsed;
    collapseBtn.textContent = state.collapsed ? '+' : '−';
    collapseBtn.setAttribute('aria-label', state.collapsed ? L.expand : L.collapse);
    render();
  };
  root.getElementById('closeBtn').onclick = uninstall;

  function uninstall() {
    clearTimer();
    window.fetch = origFetch;
    xhrProto.open = origOpen;
    xhrProto.setRequestHeader = origSetHeader;
    xhrProto.send = origSend;
    xhrProto.abort = origAbort;
    formProto.submit = origFormSubmit;
    document.removeEventListener('submit', onSubmit, true);
    // release anything still queued, untouched
    var pending = state.queue.splice(0);
    if (state.current) { pending.unshift(state.current); state.current = null; }
    pending.forEach(function (r) {
      r.resolve({ action: 'send', viaFetch: false, method: r.method, url: r.url,
                  headers: r.headers, bodyText: r.bodyText, bodyChanged: false, asIs: true });
    });
    host.remove();
    delete window.__interceptlet;
  }

  function inScope(url) {
    if (!state.on) return false;
    if (!state.sameOnly) return true;
    try { return new URL(url, location.href).origin === location.origin; }
    catch (e) { return true; }
  }
  function absUrl(url) {
    try { return new URL(url, location.href).href; } catch (e) { return String(url); }
  }
  function matchOnePattern(url, pat) {
    pat = (pat || '').trim();
    if (!pat || pat.charAt(0) === '#') return false;
    if (pat.length > 2 && pat.charAt(0) === '/' && pat.lastIndexOf('/') > 0) {
      try { return new RegExp(pat.slice(1, pat.lastIndexOf('/')), pat.slice(pat.lastIndexOf('/') + 1)).test(url); }
      catch (e) { /* invalid regex: fall through to substring */ }
    }
    if (pat.indexOf('*') >= 0) {
      var re = new RegExp('^' + pat.split('*').map(function (part) {
        return part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      }).join('.*') + '$', 'i');
      return re.test(url);
    }
    return url.toLowerCase().indexOf(pat.toLowerCase()) >= 0;
  }
  function isExcluded(url) {
    return (state.exclude || '').split('\n').some(function (line) {
      return matchOnePattern(url, line);
    });
  }
  function matchesPattern(url) { return matchOnePattern(url, state.pattern); }
  // fetch/XHR stop only on pattern match; forms always stop. Excluded URLs never stop or record.
  function shouldStop(kind, url) {
    if (!inScope(url) || isExcluded(url)) return false;
    return kind === 'form' || matchesPattern(url);
  }
  function recordable(url) { return inScope(url) && !isExcluded(url); }

  /* ---------- fetch hook ---------- */
  function passFetch(input, init, method, url, recordIt) {
    var p = origFetch.call(window, input, init);
    if (!recordIt) return p;
    return p.then(function (res) {
      record({ method: method, url: absUrl(url), status: res.status, respText: '', recordOnly: true });
      return res;
    }, function (err) {
      record({ method: method, url: absUrl(url), status: 0, respText: '', recordOnly: true });
      throw err;
    });
  }
  window.fetch = function (input, init) {
    init = init || {};
    var url, method, headers = [], body = init.body, bodyText = null, bodyEditable = true;
    if (typeof input === 'string' || input instanceof URL) {
      url = String(input);
      method = (init.method || 'GET').toUpperCase();
      if (init.headers) new Headers(init.headers).forEach(function (v, k) { headers.push([k, v]); });
    } else { // Request
      url = input.url;
      method = (init.method || input.method || 'GET').toUpperCase();
      var hs = init.headers ? new Headers(init.headers) : input.headers;
      hs.forEach(function (v, k) { headers.push([k, v]); });
      if (!shouldStop('fetch', absUrl(url)) || busy())
        return passFetch(input, init, method, url, recordable(absUrl(url)));
      if (body == null && method !== 'GET' && method !== 'HEAD') {
        return input.clone().text().then(function (t) {
          return runFetch(url, method, headers, t, true, input, init);
        }).catch(function () {
          return runFetch(url, method, headers, null, false, input, init);
        });
      }
    }
    if (!shouldStop('fetch', absUrl(url)) || busy())
      return passFetch(input, init, method, url, recordable(absUrl(url)));
    if (typeof body === 'string') bodyText = body;
    else if (body instanceof URLSearchParams) bodyText = body.toString();
    else if (body instanceof FormData) {
      var parts = [], hasFile = false;
      body.forEach(function (v, k) {
        if (typeof v === 'string') parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
        else hasFile = true;
      });
      bodyText = parts.join('&');
      bodyEditable = !hasFile;
    } else if (body != null) { bodyText = null; bodyEditable = false; }
    return runFetch(url, method, headers, bodyText, bodyEditable, input, init, body);
  };

  function runFetch(url, method, headers, bodyText, bodyEditable, input, init, origBody) {
    url = absUrl(url);
    if (!shouldStop('fetch', url) || busy())
      return passFetch(input, init, method, url, recordable(url));
    var req = { kind: 'fetch', method: method, url: url, headers: headers,
                bodyText: bodyText, bodyEditable: bodyEditable };
    return enqueue(req).then(function (d) {
      if (d.action === 'drop') {
        record({ method: method, url: url, status: null, respText: '' });
        throw new DOMException('Interceptlet: request dropped', 'AbortError');
      }
      var newInit = {};
      for (var k in init) newInit[k] = init[k];
      newInit.method = d.method;
      var h = {};
      d.headers.forEach(function (pair) { h[pair[0]] = pair[1]; });
      newInit.headers = h;
      if (d.method === 'GET' || d.method === 'HEAD') delete newInit.body;
      else if (d.bodyChanged || typeof origBody === 'string' || origBody instanceof URLSearchParams || origBody == null)
        newInit.body = d.bodyText === '' ? null : d.bodyText;
      else newInit.body = origBody;
      var target = (typeof input === 'string' || input instanceof URL || d.url !== url || d.asIs !== true && d.url !== absUrl(input.url || ''))
        ? d.url : input;
      return origFetch.call(window, target, newInit).then(function (res) {
        res.clone().text().then(function (t) {
          record({ method: d.method, url: d.url, status: res.status, respText: t.slice(0, 20000) });
        }).catch(function () {
          record({ method: d.method, url: d.url, status: res.status, respText: '' });
        });
        return res;
      }, function (err) {
        record({ method: d.method, url: d.url, status: 0, respText: String(err && err.message || err) });
        throw err;
      });
    });
  }

  /* ---------- XHR hook ---------- */
  xhrProto.open = function (method, url, async, user, password) {
    this.__il = { method: String(method || 'GET').toUpperCase(), url: absUrl(url),
                  async: async !== false, user: user, password: password, headers: [] };
    return origOpen.call(this, method, url, async, user, password);
  };
  xhrProto.setRequestHeader = function (name, value) {
    if (this.__il) { this.__il.headers.push([String(name), String(value)]); return; }
    return origSetHeader.call(this, name, value);
  };
  xhrProto.send = function (body) {
    var xhr = this, info = xhr.__il;
    if (!info || !shouldStop('xhr', info.url) || busy()) {
      if (info) {
        info.headers.forEach(function (h) { origSetHeader.call(xhr, h[0], h[1]); });
        if (recordable(info.url)) {
          xhr.addEventListener('loadend', function () {
            record({ method: info.method, url: info.url, status: xhr.status, respText: '', recordOnly: true });
          });
        }
      }
      return origSend.call(xhr, body);
    }
    var bodyText = null, bodyEditable = true;
    if (typeof body === 'string') bodyText = body;
    else if (body instanceof URLSearchParams) bodyText = body.toString();
    else if (body instanceof FormData) {
      var parts = [], hasFile = false;
      body.forEach(function (v, k) {
        if (typeof v === 'string') parts.push(encodeURIComponent(k) + '=' + encodeURIComponent(v));
        else hasFile = true;
      });
      bodyText = parts.join('&');
      bodyEditable = !hasFile;
    } else if (body != null) bodyEditable = false;
    var req = { kind: 'xhr', method: info.method, url: info.url, headers: info.headers.slice(),
                bodyText: bodyText, bodyEditable: bodyEditable };
    info.pending = req;
    enqueue(req).then(function (d) {
      info.pending = null;
      if (d.action === 'drop') {
        record({ method: info.method, url: info.url, status: null, respText: '' });
        try {
          Object.defineProperty(xhr, 'readyState', { value: 4, configurable: true });
          Object.defineProperty(xhr, 'status', { value: 0, configurable: true });
        } catch (e) {}
        xhr.dispatchEvent(new Event('readystatechange'));
        xhr.dispatchEvent(new Event('abort'));
        xhr.dispatchEvent(new Event('loadend'));
        return;
      }
      if (d.url !== info.url || d.method !== info.method)
        origOpen.call(xhr, d.method, d.url, info.async, info.user, info.password);
      d.headers.forEach(function (h) {
        try { origSetHeader.call(xhr, h[0], h[1]); } catch (e) {}
      });
      xhr.addEventListener('loadend', function () {
        var t = '';
        try { if (!xhr.responseType || xhr.responseType === 'text') t = xhr.responseText || ''; } catch (e) {}
        record({ method: d.method, url: d.url, status: xhr.status, respText: String(t).slice(0, 20000) });
      });
      var sendBody = (d.method === 'GET' || d.method === 'HEAD') ? null
        : (d.bodyChanged || typeof body === 'string' || body instanceof URLSearchParams || body == null)
          ? (d.bodyText === '' ? null : d.bodyText) : body;
      origSend.call(xhr, sendBody);
    });
  };
  xhrProto.abort = function () {
    if (this.__il && this.__il.pending) {
      var req = this.__il.pending;
      this.__il.pending = null;
      var i = state.queue.indexOf(req);
      if (i >= 0) state.queue.splice(i, 1);
      if (state.current === req) state.current = null;
      updateBadge(); render();
      req.resolve({ action: 'drop' });
      return;
    }
    return origAbort.call(this);
  };

  /* ---------- form hook ---------- */
  function collectFields(form, submitter) {
    var fields = [];
    Array.prototype.forEach.call(form.elements, function (c) {
      if (!c.name || c.disabled) return;
      var tag = c.tagName.toLowerCase(), type = (c.type || '').toLowerCase();
      if (tag === 'button' || type === 'submit' || type === 'button' || type === 'reset' || type === 'image') {
        if (c === submitter) fields.push({ name: c.name, value: c.value || '', control: c, submitter: true });
        return;
      }
      if ((type === 'checkbox' || type === 'radio') && !c.checked) return;
      if (type === 'file') { fields.push({ name: c.name, value: '', control: c, file: true }); return; }
      fields.push({ name: c.name, value: c.value != null ? String(c.value) : '', control: c });
    });
    return fields;
  }
  function interceptForm(form, submitter) {
    var action = form.getAttribute('action') || location.href;
    var url = absUrl(action);
    var method = (form.getAttribute('method') || 'get').toUpperCase();
    var req = { kind: 'form', method: method, url: url, headers: [],
                bodyText: null, bodyEditable: false,
                fields: collectFields(form, submitter), form: form };
    enqueue(req).then(function (d) {
      if (d.action === 'drop') {
        record({ method: method, url: url, status: null, respText: '' });
        return;
      }
      var live = req.fields.filter(function (f) { return !f.removed && f.name; });
      if (d.viaFetch) {
        var fetchUrl = d.url, fetchInit = { method: d.method, credentials: 'same-origin' };
        if (d.method === 'GET' || d.method === 'HEAD') {
          var qs = live.map(function (f) {
            return encodeURIComponent(f.name) + '=' + encodeURIComponent(f.value);
          }).join('&');
          fetchUrl = d.url.split('#')[0] + (d.url.indexOf('?') >= 0 ? '&' : '?') + qs;
          fetchInit.method = 'GET';
        } else {
          var fd = new FormData();
          live.forEach(function (f) {
            if (f.file && f.control && f.control.files) {
              Array.prototype.forEach.call(f.control.files, function (file) { fd.append(f.name, file); });
            } else fd.append(f.name, f.value);
          });
          fetchInit.body = fd;
        }
        origFetch.call(window, fetchUrl, fetchInit).then(function (res) {
          return res.text().then(function (t) {
            record({ method: d.method, url: fetchUrl, status: res.status, respText: t.slice(0, 20000) });
          });
        }).catch(function (err) {
          record({ method: d.method, url: fetchUrl, status: 0, respText: String(err && err.message || err) });
        });
        return;
      }
      // native submit with edits applied
      form.setAttribute('action', d.url);
      form.setAttribute('method', d.method.toLowerCase());
      Array.prototype.forEach.call(form.querySelectorAll('[data-il-added]'), function (n) { n.remove(); });
      req.fields.forEach(function (f) {
        if (f.removed) { if (f.control) f.control.disabled = true; return; }
        if (!f.name) return;
        if (f.control && !f.file && !f.submitter) {
          f.control.name = f.name;
          try { f.control.value = f.value; } catch (e) {}
        } else if (!f.control) {
          var hidden = document.createElement('input');
          hidden.type = 'hidden'; hidden.name = f.name; hidden.value = f.value;
          hidden.setAttribute('data-il-added', '1');
          form.appendChild(hidden);
        }
      });
      form.__ilBypass = true;
      origFormSubmit.call(form);
    });
  }
  function onSubmit(e) {
    var form = e.target;
    if (!form || form.tagName !== 'FORM' || form.__ilBypass) return;
    var url = absUrl(form.getAttribute('action') || location.href);
    if (!shouldStop('form', url) || busy()) return; // busy: let it through untouched
    e.preventDefault();
    e.stopImmediatePropagation();
    interceptForm(form, e.submitter || null);
  }
  document.addEventListener('submit', onSubmit, true);
  formProto.submit = function () {
    if (this.__ilBypass) return origFormSubmit.call(this);
    var url = absUrl(this.getAttribute('action') || location.href);
    if (!shouldStop('form', url) || busy()) return origFormSubmit.call(this);
    interceptForm(this, null);
  };

  window.__interceptlet = {
    show: function () { state.collapsed = false; render(); host.scrollIntoView({ block: 'nearest' }); },
    uninstall: uninstall
  };
  render();
}

// Auto-run when loaded via the short loader bookmarklet (script tag).
// Alert on failure so a startup error never looks like "nothing happened".
try { interceptletMain(); } catch (e) { alert('Interceptlet failed to start: ' + (e && e.message || e)); }
