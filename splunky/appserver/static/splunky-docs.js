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
 *   - Load examples saves the sample documents of appserver/static/examples that are not stored yet.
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
  function fail(xhr) { status(L.err + ((xhr && (xhr.responseText || xhr.statusText)) || '')); }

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

  function loadExamples() {
    var base = su.make_url('/static/app/splunky/examples/');
    status('...');
    $.ajax({ url: base + 'index.json', dataType: 'json', cache: false }).done(function (idx) {
      var have = {}, done = 0;
      $.each(docs, function (i, d) { have[d.title] = true; });
      var list = $.grep(idx, function (e) { return !have[e.title]; });
      function next() {
        if (!list.length) { loadList(function () { status(L.examples + done); }); return; }
        var e = list.shift();
        $.ajax({ url: base + e.file, dataType: 'text', cache: false }).done(function (text) {
          var doc = { title: e.title, tags: e.tags || '', content: text, size: text.length, updated: Math.floor(Date.now() / 1000) };
          api('POST', '', doc).done(function () { done += 1; next(); }).fail(function (xhr) { fail(xhr); next(); });
        }).fail(function (xhr) { fail(xhr); next(); });
      }
      next();
    }).fail(fail);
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
