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
 *   - Import .md reads each selected file in the browser and saves it as a document, with the file name (no extension) as title.
 */
require(['jquery', 'splunk.util', '../app/splunky/marked.min', '../app/splunky/purify.min', 'splunkjs/mvc/simplexml/ready!'],
  function ($, su, markedMod, purifyMod) {
  var L = { none: 'No documents yet. Use New or Import .md.', needtitle: 'The title is required.', toobig: 'File too large: ', err: 'Error: ', saved: 'Saved.',
            examples: 'Examples added: ', deleted: 'Deleted.', imported: 'Imported: ', updated: 'Updated', delconf: 'Click again to delete', del: 'Delete' };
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
      var item = $('<div class="spd-item"></div>').attr('data-key', d._key).toggleClass('on', d._key === current);
      item.append($('<div class="t"></div>').text(d.title || ''));
      item.append($('<div class="m"></div>').text([d.tags || '', fmtDate(d.updated)].filter(Boolean).join('  |  ')));
      box.append(item);
    });
    if (!shown) { box.append($('<div class="spd-empty"></div>').text(L.none)); }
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

  function importFiles(files) {
    var list = Array.prototype.slice.call(files), done = 0, msgs = [];
    function next() {
      if (!list.length) {
        loadList(function () { status(L.imported + done + (msgs.length ? '. ' + msgs.join(' ') : '')); });
        return;
      }
      var f = list.shift();
      var r = new FileReader();
      r.onload = function () {
        var text = String(r.result || '');
        if (text.length > MAXCHARS) { msgs.push(L.toobig + f.name); next(); return; }
        var doc = { title: f.name.replace(/\.(md|markdown|txt)$/i, ''), tags: '', content: text, size: text.length, updated: Math.floor(Date.now() / 1000) };
        api('POST', '', doc).done(function () { done += 1; next(); }).fail(function (xhr) { fail(xhr); next(); });
      };
      r.readAsText(f);
    }
    next();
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
  $('#spd-list').on('click', '.spd-item', function () { openDoc($(this).attr('data-key')); });
  $('#spd-file').on('change', function () { importFiles(this.files); this.value = ''; });
  loadList();
});
