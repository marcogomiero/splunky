/*
 * Splunky documents page: list, open, edit, import, download and delete Markdown documents stored in the KV store collection splunky_docs.
 *
 * Usage examples:
 *   <dashboard script="splunky-docs.js"> in default/data/ui/views/splunky-docs.xml (this file lives in appserver/static)
 *   After changing this file, open http://<host>:8000/en-US/_bump and click Bump version, otherwise the browser keeps the cached copy.
 *
 * How it works:
 *   - Reads and writes the collection through /splunkd/__raw/servicesNS/nobody/splunky/storage/collections/data/splunky_docs.
 *     Writes carry the CSRF token from the cookie splunkweb_csrf_token_<port> in the header X-Splunk-Form-Key.
 *   - The preview renders the Markdown with marked and passes the result through DOMPurify before it is put in the page.
 *   - Clicking the document that is already open closes the editor and the preview.
 *   - Load examples saves the sample documents embedded in this file (EXAMPLES) that are not stored yet.
 *   - Import .md / .zip reads the selected .md files, or the .md files inside a .zip, in the browser. The title is the file name
 *     without extension, or the title written in splunky-index.json when the zip has one. A document with the same title is
 *     updated (its tags are kept unless the zip index gives them), the others are added.
 *   - Download all (.zip) saves every document as <title>.md in splunky-docs-<date>.zip, plus splunky-index.json with the exact
 *     title and the tags of each file, so the zip can be imported back as it is. The zip is written without compression; zips
 *     made by other tools are read too (deflate through the browser DecompressionStream).
 *   - Counters (documents, KB of text, distinct tags, last change), the five most recently updated documents and tag chips are drawn from
 *     the same list of documents.
 *   - Export database downloads every document with all its fields (_key included) as splunky-docs-<date>.json, the same format as
 *     a curl export of the collection. Import database reads such a file, shows how many documents it holds and, after a second
 *     click, saves them with storage/collections/data/splunky_docs/batch_save in groups of 100: a document with the same _key is
 *     replaced, the others are added. Documents in the collection that are not in the file are kept.
 */
require(['jquery', 'splunk.util', '../app/splunky/marked.min', '../app/splunky/purify.min', 'splunkjs/mvc/simplexml/ready!'],
  function ($, su, markedMod, purifyMod) {
  var L = { none: 'No documents yet. Use New or Import .md / .zip.', needtitle: 'The title is required.', toobig: 'File too large: ', err: 'Error: ', saved: 'Saved.',
            examples: 'Examples added: ', deleted: 'Deleted.', imported: 'Imported: ', updated: 'Updated', delconf: 'Click again to delete', del: 'Delete', ndocs: 'documents', exported: 'Exported: ', badfile: 'The file is not a Splunky export (a JSON list of documents with title and content).', willimport: 'Documents in the file: ', confirm: 'Import ', confirm2: ' documents', importing: 'Importing...', dbimported: 'Imported: ', dbnote: 'Documents with the same key are replaced, the others are added.', added: 'new: ', repl: 'updated: ', zipped: 'Downloaded: ', badzip: 'Cannot read the zip file: ', norecent: 'No documents yet.' };
  var MAXCHARS = 500000;
  var base = su.make_url('/splunkd/__raw/servicesNS/nobody/splunky/storage/collections/data/splunky_docs');
  var docs = [];
  var current = null;      // null: nothing open, '': new document, otherwise the _key
  var delTimer = null;

  function parseMd(text) {
    var m = markedMod;
    var fn = (m && m.parse) || (m && m.marked && m.marked.parse) || m;
    return fn.call(m, text, { mangle: false, headerIds: false });
  }
  function clean(html) {
    var p = (purifyMod && purifyMod.sanitize) ? purifyMod : window.DOMPurify;
    return p.sanitize(html);
  }
  function csrf() {
    var m = document.cookie.match(/splunkweb_csrf_token_\d+=([^;]+)/);
    return m ? m[1] : '';
  }
  function api(method, suffix, body, query) {
    return $.ajax({
      url: base + (suffix || '') + (query || ''), type: method, contentType: 'application/json', dataType: 'text',
      data: body ? JSON.stringify(body) : undefined,
      headers: { 'X-Requested-With': 'XMLHttpRequest', 'X-Splunk-Form-Key': csrf() }
    });
  }
  function status(text) { $('#spd-status').text(text || ''); }
  function fail(xhr) { status(L.err + (xhr ? (xhr.status + ' ' + (xhr.statusText || '') + ' ' + String(xhr.responseText || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').slice(0, 200)) : '')); }

  function showEditor(on) {
    $('#spd-editor').toggle(on);
    $('#spd-prevbox').toggle(on);
    $('#spd-empty').toggle(!on);
  }
  function renderPreview() {
    $('#spd-prev').html(clean(parseMd($('#spd-content').val() || '')));
  }
  function fmtDate(sec) {
    return sec ? new Date(sec * 1000).toLocaleString() : '';
  }

  function renderList() {
    var f = ($('#spd-search').val() || '').toLowerCase();
    var box = $('#spd-list').empty();
    var shown = 0;
    $.each(docs, function (i, d) {
      var hay = ((d.title || '') + ' ' + (d.tags || '')).toLowerCase();
      if (f && hay.indexOf(f) < 0) { return; }
      shown += 1;
      box.append(itemFor(d));
    });
    if (!shown) { box.append($('<div class="spd-empty"></div>').text(L.none)); }
    $('#spd-count').text('(' + docs.length + ')');
    renderRecent();
    renderStats();
  }
  function tagList(d) {
    return $.grep(String(d.tags || '').split(','), function (s) { return $.trim(s) !== ''; }).map(function (s) { return $.trim(s); });
  }
  function itemFor(d) {
    var item = $('<div class="spd-item"></div>').attr('data-key', d._key).toggleClass('on', d._key === current);
    item.append($('<div class="t"></div>').text(d.title || ''));
    var meta = $('<div class="m"></div>');
    $.each(tagList(d), function (i, t) { meta.append($('<span class="spd-chip"></span>').text(t)); });
    meta.append($('<span class="d"></span>').text(fmtDate(d.updated)));
    item.append(meta);
    return item;
  }
  function renderRecent() {
    var box = $('#spd-recent').empty();
    var list = docs.slice().sort(function (a, b) { return (b.updated || 0) - (a.updated || 0); }).slice(0, 5);
    if (!list.length) { box.append($('<div class="spd-empty"></div>').text(L.norecent)); return; }
    $.each(list, function (i, d) { box.append(itemFor(d)); });
  }
  function renderStats() {
    var kb = 0, tags = {}, last = 0;
    $.each(docs, function (i, d) {
      kb += Number(d.size) || 0;
      $.each(tagList(d), function (k, t) { tags[t.toLowerCase()] = true; });
      last = Math.max(last, Number(d.updated) || 0);
    });
    $('#spd-n').text(docs.length);
    $('#spd-kb').text((Math.round(kb / 1024 * 10) / 10).toLocaleString());
    $('#spd-tg').text(Object.keys(tags).length);
    $('#spd-last').text(last ? new Date(last * 1000).toLocaleDateString() : '-');
  }

  function stamp() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  }
  function exportDb() {
    api('GET', '', null, '?limit=10000').done(function (txt) {
      var list = [];
      try { list = JSON.parse(txt); } catch (e) { list = []; }
      var blob = new Blob([JSON.stringify(list, null, 1)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'splunky-docs-' + stamp() + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      status(L.exported + list.length);
    }).fail(fail);
  }
  var pending = null;
  function readDbFile(file) {
    pending = null;
    $('#spd-dbok').hide();
    var r = new FileReader();
    r.onload = function () {
      var list = null;
      try { list = JSON.parse(String(r.result || '')); } catch (e) { list = null; }
      var ok = $.isArray(list) && list.length > 0 && $.grep(list, function (d) { return !d || typeof d.title !== 'string' || typeof d.content !== 'string'; }).length === 0;
      if (!ok) { status(L.badfile); return; }
      pending = $.map(list, function (d) {
        var doc = { title: d.title, tags: d.tags || '', content: d.content, size: d.content.length, updated: Number(d.updated) || Math.floor(Date.now() / 1000) };
        if (d._key) { doc._key = d._key; }
        return doc;
      });
      status(L.willimport + pending.length + '. ' + L.dbnote);
      $('#spd-dbok').text(L.confirm + pending.length + L.confirm2).show().focus();
    };
    r.readAsText(file);
  }
  function importDb() {
    if (!pending) { return; }
    var list = pending.slice(), done = 0;
    pending = null;
    $('#spd-dbok').hide();
    status(L.importing);
    function next() {
      if (!list.length) { loadList(function () { status(L.dbimported + done); }); return; }
      var chunk = list.splice(0, 100);
      $.ajax({
        url: base + '/batch_save', type: 'POST', contentType: 'application/json', dataType: 'text', data: JSON.stringify(chunk),
        headers: { 'X-Requested-With': 'XMLHttpRequest', 'X-Splunk-Form-Key': csrf() }
      }).done(function () { done += chunk.length; next(); }).fail(fail);
    }
    next();
  }

  function loadList(then) {
    api('GET', '', null, '?fields=_key,title,tags,size,updated&sort=title&limit=1000').done(function (txt) {
      try { docs = JSON.parse(txt); } catch (e) { docs = []; }
      renderList();
      if (then) { then(); }
    }).fail(fail);
  }

  function fill(d) {
    $('#spd-title').val(d.title || '');
    $('#spd-tags').val(d.tags || '');
    $('#spd-content').val(d.content || '');
    renderPreview();
  }
  function closeDoc() {
    current = null;
    showEditor(false);
    renderList();
  }
  function openDoc(key) {
    if (current === key) { closeDoc(); return; }
    api('GET', '/' + encodeURIComponent(key)).done(function (txt) {
      current = key;
      fill(JSON.parse(txt));
      showEditor(true);
      status('');
      renderList();
    }).fail(fail);
  }
  function newDoc() {
    current = '';
    fill({});
    showEditor(true);
    status('');
    renderList();
    $('#spd-title').focus();
  }

  function save() {
    var title = $.trim($('#spd-title').val());
    if (!title) { status(L.needtitle); return; }
    var content = $('#spd-content').val() || '';
    var doc = { title: title, tags: $.trim($('#spd-tags').val()), content: content, size: content.length, updated: Math.floor(Date.now() / 1000) };
    var req = current ? api('POST', '/' + encodeURIComponent(current), doc) : api('POST', '', doc);
    req.done(function (txt) {
      if (!current) {
        try { current = JSON.parse(txt)._key; } catch (e) { current = null; }
      }
      loadList(function () { status(L.saved); });
    }).fail(fail);
  }

  function remove() {
    if (!current) { return; }
    var b = $('#spd-del');
    if (!b.data('armed')) {
      b.data('armed', 1).text(L.delconf);
      clearTimeout(delTimer);
      delTimer = setTimeout(function () { b.data('armed', 0).text(L.del); }, 4000);
      return;
    }
    clearTimeout(delTimer);
    b.data('armed', 0).text(L.del);
    api('DELETE', '/' + encodeURIComponent(current)).done(function () {
      current = null;
      showEditor(false);
      loadList(function () { status(L.deleted); });
    }).fail(fail);
  }

  function download() {
    var title = $.trim($('#spd-title').val()) || 'document';
    var blob = new Blob([$('#spd-content').val() || ''], { type: 'text/markdown' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = title.replace(/[^A-Za-z0-9._-]+/g, '-') + '.md';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  // Zip helpers. Writing: stored entries (method 0). Reading: methods 0 and 8, via the central directory.
  var CRCT = (function () {
    var t = [], c, n, k;
    for (n = 0; n < 256; n++) { c = n; for (k = 0; k < 8; k++) { c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1); } t[n] = c >>> 0; }
    return t;
  })();
  function crc32(b) {
    var c = 0xFFFFFFFF, i;
    for (i = 0; i < b.length; i++) { c = CRCT[(c ^ b[i]) & 0xFF] ^ (c >>> 8); }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function makeZip(files) {
    var enc = new TextEncoder(), parts = [], central = [], off = 0, size = 0, now = new Date();
    var dtime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
    var ddate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
    $.each(files, function (i, f) {
      var name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
      var h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true);
      h.setUint16(10, dtime, true); h.setUint16(12, ddate, true); h.setUint32(14, crc, true);
      h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(12, dtime, true); c.setUint16(14, ddate, true); c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
      c.setUint32(42, off, true);
      parts.push(h.buffer, name, data);
      central.push(c.buffer, name);
      off += 30 + name.length + data.length;
      size += 46 + name.length;
    });
    var e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, size, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(central, [e.buffer]), { type: 'application/zip' });
  }
  function readZip(buf) {
    var v = new DataView(buf), dec = new TextDecoder(), i, k, p, jobs = [];
    for (i = buf.byteLength - 22; i >= 0 && v.getUint32(i, true) !== 0x06054b50; i--) { }
    if (i < 0) { return Promise.reject(new Error('no zip directory')); }
    p = v.getUint32(i + 16, true);
    function entry(method, name, raw) {
      var got;
      if (method === 0) { got = Promise.resolve(raw); }
      else if (method === 8 && window.DecompressionStream) {
        got = new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()
          .then(function (b) { return new Uint8Array(b); });
      } else { got = Promise.reject(new Error('method ' + method + ' in ' + name)); }
      return got.then(function (b) { return { name: name, text: dec.decode(b) }; });
    }
    for (k = v.getUint16(i + 10, true); k > 0; k--) {
      if (v.getUint32(p, true) !== 0x02014b50) { break; }
      var nlen = v.getUint16(p + 28, true), loc = v.getUint32(p + 42, true);
      var name = dec.decode(new Uint8Array(buf, p + 46, nlen));
      var start = loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true);
      if (!/\/$/.test(name) && !/(^|\/)__MACOSX\//.test(name)) {
        jobs.push(entry(v.getUint16(p + 10, true), name, new Uint8Array(buf, start, v.getUint32(p + 20, true))));
      }
      p += 46 + nlen + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return Promise.all(jobs);
  }
  function fileName(title, used) {
    var b = (title || 'document').replace(/[^A-Za-z0-9._-]+/g, '-'), n = b, i = 2;
    while (used[n.toLowerCase()]) { n = b + '-' + i; i += 1; }
    used[n.toLowerCase()] = true;
    return n + '.md';
  }
  function downloadAll() {
    api('GET', '', null, '?limit=10000').done(function (txt) {
      var list = [], files = [], index = {}, used = {};
      try { list = JSON.parse(txt); } catch (e) { list = []; }
      $.each(list, function (i, d) {
        var n = fileName(d.title, used);
        index[n] = { title: d.title, tags: d.tags || '' };
        files.push({ name: n, text: d.content || '' });
      });
      files.push({ name: 'splunky-index.json', text: JSON.stringify(index, null, 1) });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(makeZip(files));
      a.download = 'splunky-docs-' + stamp() + '.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      status(L.zipped + list.length);
    }).fail(fail);
  }

  function readFile(f) {
    return new Promise(function (ok) {
      var r = new FileReader();
      r.onload = function () { ok(r.result); };
      r.onerror = function () { ok(null); };
      if (/\.zip$/i.test(f.name)) { r.readAsArrayBuffer(f); } else { r.readAsText(f); }
    });
  }
  function importFiles(files) {
    var sel = Array.prototype.slice.call(files), items = [], msgs = [];
    status(L.importing);
    function addMd(name, text, index) {
      var base = name.replace(/^.*\//, '');
      if (!/\.(md|markdown|txt)$/i.test(base)) { return; }
      if (text.length > MAXCHARS) { msgs.push(L.toobig + base); return; }
      var meta = index && index[base];
      items.push({ title: meta ? meta.title : base.replace(/\.(md|markdown|txt)$/i, ''), tags: meta ? meta.tags : null, content: text });
    }
    Promise.all($.map(sel, function (f) {
      return readFile(f).then(function (res) {
        if (res === null) { msgs.push(L.err + f.name); return; }
        if (!/\.zip$/i.test(f.name)) { addMd(f.name, String(res)); return; }
        return readZip(res).then(function (ents) {
          var index = null;
          $.each(ents, function (i, e) { if (/(^|\/)splunky-index\.json$/.test(e.name)) { try { index = JSON.parse(e.text); } catch (x) { index = null; } } });
          $.each(ents, function (i, e) { addMd(e.name, e.text, index); });
        }, function (err) { msgs.push(L.badzip + f.name + ' (' + err.message + ')'); });
      });
    })).then(function () {
      var byTitle = {}, added = 0, repl = 0;
      $.each(docs, function (i, d) { byTitle[d.title] = d; });
      function next() {
        if (!items.length) {
          loadList(function () { status(L.imported + (added + repl) + ' (' + L.added + added + ', ' + L.repl + repl + ')' + (msgs.length ? '. ' + msgs.join(' ') : '')); });
          return;
        }
        var it = items.shift(), old = byTitle[it.title];
        var doc = { title: it.title, tags: it.tags !== null ? it.tags : (old ? old.tags || '' : ''), content: it.content, size: it.content.length, updated: Math.floor(Date.now() / 1000) };
        var go = old ? api('POST', '/' + encodeURIComponent(old._key), doc) : api('POST', '', doc);
        go.done(function (txt) {
          if (old) { repl += 1; } else { added += 1; try { byTitle[it.title] = { _key: JSON.parse(txt)._key, tags: doc.tags }; } catch (x) { } }
          next();
        }).fail(function (xhr) { fail(xhr); next(); });
      }
      next();
    });
  }

  var EXAMPLES = [
  {
    "title": "splunk-health-watch",
    "tags": "search",
    "content": "---\nsearch: index=_internal log_level=ERROR | stats count by component | where count>20\nsearch: index=_internal sourcetype=splunkd_access | stats count by status\nearliest: -60m\nrows: 20\nindexes: _internal\nsend: no\nwhen: rows, changed\nkey: component\nevery: 5m\n---\nCheck the health of Splunk. Report only the components with unusual errors and say what to check first. If the data looks normal, say so in one line.\nPlain text, few lines, quote the numbers."
  },
   {
    "title": "nginx-ingress-5xx-triage",
    "tags": "runbook,ingress,5xx",
    "content": "# NGINX ingress: triage of 5xx errors\n\nUse this when a vhost shows a rise of 5xx responses in the last 15 to 30 minutes.\n\n## Read the status first\n\n- 502: the ingress could not get a valid answer from the upstream. Pods restarting, readiness failing or a closed connection.\n- 503: no upstream available. The service has no ready endpoints, or the ingress is overloaded.\n- 504: the upstream answered too slowly and the ingress gave up. Compare with the p95 of the upstream.\n- 500: the application itself returned the error. The ingress only forwards it.\n\n## Checks in order\n\n1. Is the rise on one vhost or on many? Many vhosts on the same namespace points to the namespace, many namespaces point to the ingress or the node.\n2. Compare the error window with the baseline of the same vhost. A vhost that normally has 0.1% errors and now has 3% is an incident, a vhost that always has 2% is its normal state.\n3. Look at pod events in the namespace for the same window: create, destroy, kill, oom. A burst of kill or oom explains 502 and 503.\n4. Check whether the deployment was changed in the last hour (rollout, scale, config).\n5. If events are quiet, read the application logs of the pods behind the vhost for exceptions at the same minutes.\n\n## Typical causes and the evidence that confirms them\n\n| Cause | Evidence |\n| --- | --- |\n| Rollout in progress | pod create and destroy events, 502 for a few minutes, then back to normal |\n| Out of memory | oom or kill events, restarts, 502 and 503 together |\n| Dependency down | 500 or 504 with exceptions toward the same host in the application logs |\n| Not enough replicas | 503 and 504 with a request rate above the baseline |\n\n## What to report\n\nVhost, namespace, start time, error ratio, the cause that the evidence supports and the evidence itself. If the evidence does not confirm a cause, say so.\n"
   },
   {
    "title": "nginx-ingress-slow-responses",
    "tags": "runbook,ingress,latency",
    "content": "# NGINX ingress: slow responses\n\nUse this when the p95 of a vhost is far above its own baseline, with or without errors.\n\n## Two times, two meanings\n\n- Request time: from the client to the end of the answer. It includes the client network.\n- Upstream time: how long the pod took to answer. If it is close to the request time the delay is in the application, if it is much lower the delay is before or after the pod.\n\n## Checks in order\n\n1. Compare p95 with the baseline of the vhost, not with a fixed threshold. A vhost with a 4 second baseline is not slow at 4 seconds.\n2. Compare the upstream time with the request time for the same window.\n3. Check the request rate. A rate well above the baseline with slow answers means saturation, a normal rate with slow answers means a slow dependency.\n4. Look for pod restarts and for new pods that are still warming up.\n5. Check whether only some URLs are slow. One slow endpoint usually means one slow query or one slow dependency.\n\n## Reading the result\n\n- Slow upstream, normal rate: slow dependency, database or remote call.\n- Slow upstream, high rate: saturation, more replicas or a lower load.\n- Slow request, fast upstream: network or client side, large payloads, slow clients.\n- Slow only after a rollout: warm-up of the new pods.\n"
   },
   {
    "title": "kubernetes-pod-restarts-oomkilled",
    "tags": "runbook,kubernetes,oom",
    "content": "# Kubernetes: pod restarts and OOMKilled\n\n## Recognise it\n\n- Pod events with action kill and signal 9, or action oom.\n- Restart count that grows every few minutes.\n- 502 and 503 on the vhosts served by the pod, in short bursts.\n\n## Checks\n\n1. Find the container that restarts and its last termination reason.\n2. Compare memory usage just before the kill with the memory limit of the container.\n3. If the limit is reached slowly over hours it is a leak, if it is reached in minutes after a start it is a load or a configuration problem.\n4. Check whether the restarts started with a deploy or a change of the limits.\n5. For Java applications, check the heap settings against the container limit. A heap close to the limit leaves no room for the rest of the process.\n\n## What helps the analysis\n\nA heap dump taken before the kill, the container limit and request, the number of replicas and the time of the first restart.\n\n## Reading the result\n\n- Restarts only on one replica: a specific input or a node issue.\n- Restarts on all replicas at the same time: load, configuration or a shared dependency.\n- Restarts after a deploy: the new version uses more memory than the limit allows.\n"
   },
   {
    "title": "service-ownership-template",
    "tags": "template",
    "content": "# Service ownership template\n\nCopy this document for each service and fill in the fields. Put the vhost, the namespace or the application code in the tags, so the analysis can find it.\n\n## Service\n\n- Name:\n- Application code:\n- Namespaces:\n- Vhosts:\n- Log indexes:\n\n## Contacts\n\n- Team:\n- On call:\n- Escalation:\n\n## What normal looks like\n\n- Requests per minute at peak:\n- Usual p95:\n- Usual error ratio:\n\n## Dependencies\n\n- Databases:\n- Queues:\n- Remote services:\n\n## Known behaviour\n\n- Scheduled jobs and their hours:\n- Deploy windows:\n- Errors that are expected and can be ignored:\n"
   }
  ];

  function loadExamples() {
    var have = {}, done = 0;
    $.each(docs, function (i, d) { have[d.title] = true; });
    var list = $.grep(EXAMPLES, function (e) { return !have[e.title]; });
    status('...');
    function next() {
      if (!list.length) { loadList(function () { status(L.examples + done); }); return; }
      var e = list.shift();
      var doc = { title: e.title, tags: e.tags, content: e.content, size: e.content.length, updated: Math.floor(Date.now() / 1000) };
      api('POST', '', doc).done(function () { done += 1; next(); }).fail(function (xhr) { fail(xhr); next(); });
    }
    next();
  }

  $('#spd-ex').on('click', loadExamples);
  $('#spd-new').on('click', newDoc);
  $('#spd-save').on('click', save);
  $('#spd-del').on('click', remove);
  $('#spd-dl').on('click', download);
  $('#spd-search').on('input', renderList);
  $('#spd-content').on('input', renderPreview);
  $('#spd-list, #spd-recent').on('click', '.spd-item', function () { openDoc($(this).attr('data-key')); });
  $('#spd-exp').on('click', exportDb);
  $('#spd-dlall').on('click', downloadAll);
  $('#spd-dbfile').on('change', function () { if (this.files && this.files[0]) { readDbFile(this.files[0]); } this.value = ''; });
  $('#spd-dbok').on('click', importDb);
  $('#spd-file').on('change', function () { importFiles(this.files); this.value = ''; });
  loadList();
});
