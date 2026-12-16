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
 *   - Moves the banner row (#spb) above the input fieldset, so the banner is the first thing on the page. If the fieldset is not
 *     found the banner stays where the XML puts it, as the first row under the inputs.
 */
require(['jquery', 'splunkjs/mvc', 'splunkjs/mvc/simplexml/ready!'], function ($, mvc) {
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
