/*
 * Splunky search page helper: multi-line editors for the question and the instructions.
 *
 * Usage examples:
 *   <form script="splunky-search.js"> in default/data/ui/views/splunky-search.xml (this file lives in appserver/static)
 *   After changing this file, open http://<host>:8000/en-US/_bump and click Bump version, or restart Splunk Web,
 *   otherwise the browser keeps the cached copy.
 *
 * What it does:
 *   - Fills the two textareas (#spk_q, #spk_instr) from the tokens "question" and "instr" set in the dashboard init block.
 *   - When a textarea loses focus it writes the text back to the token. The question is kept on one line (newlines become spaces).
 *     The instructions use " // " between lines in the token, because the search splits on that string; the textarea shows real lines.
 *   - Every edit also sets the confirm dropdown back to No, unsets ai_go and zeroes tok_risp, so editing never calls the model.
 *   - Answer card (#sps_ans): when ai_llm ends (tokens spk_ans, spk_ans_t) the answer is rendered as Markdown with marked and cleaned with
 *     DOMPurify; a first line "Severity: <level>" or "Gravita: <livello>" becomes a colored chip, as in the panel splunky-ask. While Send to
 *     model is Yes and the answer is not there yet the card says that Splunky is working; spk_errx (fail or error of ai_llm) is shown as an
 *     error only while ai_go is set. Tokens already set when the script loads are used too.
 *   - Moves the banner row (#spb) above the input fieldset, so the banner is the first thing on the page. If the fieldset is not
 *     found the banner stays where the XML puts it, as the first row under the inputs.
 */
require(['jquery', 'splunkjs/mvc', '../app/splunky/marked.min', '../app/splunky/purify.min', 'splunkjs/mvc/simplexml/ready!'], function ($, mvc, markedMod, purifyMod) {
  var tokens = mvc.Components.get('default');
  var submitted = mvc.Components.get('submitted');

  function setBoth(name, value) {
    tokens.set(name, value);
    submitted.set(name, value);
  }

  function unsetBoth(name) {
    tokens.unset(name);
    submitted.unset(name);
  }

  function bind(id, token, toBox, fromBox) {
    var tries = 0;
    var timer = setInterval(function () {
      var el = $('#' + id);
      tries += 1;
      if (!el.length) {
        if (tries > 100) { clearInterval(timer); }
        return;
      }
      clearInterval(timer);
      el.val(toBox(tokens.get(token)));
      el.on('change', function () {
        setBoth(token, fromBox(el.val()));
        setBoth('form.confirm', 'no');
        unsetBoth('ai_go');
        setBoth('tok_risp', '0');
      });
    }, 300);
  }


  // Answer card, same look and rules as the panel splunky-ask.
  var SEV = { ok: 'sev-ok', low: 'sev-low', bassa: 'sev-low', high: 'sev-high', alta: 'sev-high', critical: 'sev-crit', critica: 'sev-crit' };
  var WAIT = "Splunky is working on it. The answer uses tokens and takes a few seconds.";
  var ERR = "No answer came back. Check that the search job is still valid and that the llm command is available, then set Send to model to Yes again.";
  function isOn(v) { return v !== undefined && v !== null && String(v) !== '' && String(v) !== 'none'; }
  function toHtml(md) {
    var m = markedMod;
    var fn = (m && m.parse) || (m && m.marked && m.marked.parse) || m;
    var p = (purifyMod && purifyMod.sanitize) ? purifyMod : window.DOMPurify;
    return p.sanitize(fn.call(m, md, { mangle: false, headerIds: false }));
  }
  function card(html) { $('#sps_ans').html(html); }
  function showAnswer() {
    var text = String(tokens.get('spk_ans') || '');
    var chip = '';
    var first = text.match(/^\s*\**\s*(severity|gravit[aà]'?)\s*\**\s*:\s*\**\s*([A-Za-zÀ-ú]+)\**\s*(?:\r?\n|$)/i);
    if (first && SEV[first[2].toLowerCase()]) {
      chip = '<div class="sps-sev ' + SEV[first[2].toLowerCase()] + '">' + $('<div>').text(first[2].toUpperCase()).html() + '</div>';
      text = text.slice(first[0].length);
    }
    card(chip + toHtml(text));
  }
  function onError() {
    if (!isOn(tokens.get('spk_errx'))) { return; }
    unsetBoth('spk_errx');
    if (isOn(tokens.get('ai_go'))) { card('<div class="sps-err" role="alert">' + $('<div>').text(ERR).html() + '</div>'); }
  }
  tokens.on('change:spk_ans_t', showAnswer);
  tokens.on('change:spk_errx', onError);
  tokens.on('change:ai_go', function () { if (isOn(tokens.get('ai_go'))) { card('<div class="sps-wait">' + $('<div>').text(WAIT).html() + '</div>'); } });
  setTimeout(function () {
    if (isOn(tokens.get('spk_errx'))) { onError(); } else if (isOn(tokens.get('spk_ans_t')) && isOn(tokens.get('ai_go'))) { showAnswer(); }
  }, 800);

  function asText(value) {
    return String(value === undefined || value === null ? '' : value);
  }

  (function moveBanner() {
    var tries = 0;
    var timer = setInterval(function () {
      var row = $('#spb').closest('.dashboard-row');
      var fieldset = $('.dashboard-body .fieldset').first();
      tries += 1;
      if (row.length && fieldset.length) {
        clearInterval(timer);
        fieldset.before(row);
      } else if (tries > 100) {
        clearInterval(timer);
      }
    }, 300);
  })();

  bind('spk_q', 'question',
    function (v) { return asText(v); },
    function (v) { return v.replace(/\r?\n/g, ' '); });

  bind('spk_instr', 'instr',
    function (v) { return asText(v).split(' // ').join('\n'); },
    function (v) { return v.replace(/\r?\n/g, ' // '); });
});
