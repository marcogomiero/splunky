/*
 * Splunky examples page helper: the button "Test me" starts the example search that calls the llm command.
 *
 * Usage examples:
 *   <form script="splunky-ask.js,splunky-examples.js"> in default/data/ui/views/splunky-examples.xml
 *   After changing this file, open http://<host>:8000/en-US/_bump and click Bump version.
 *
 * What it does:
 *   - Clears the token spkx_go and sets it to the current time, so the search of the table that depends on it runs once per click.
 */
require(['jquery', 'splunkjs/mvc', 'splunkjs/mvc/simplexml/ready!'], function ($, mvc) {
  var tokens = mvc.Components.get('default');
  var submitted = mvc.Components.get('submitted');
  var tries = 0;
  var timer = setInterval(function () {
    var btn = $('#spkx_btn');
    tries += 1;
    if (!btn.length) {
      if (tries > 100) { clearInterval(timer); }
      return;
    }
    clearInterval(timer);
    btn.on('click', function () {
      tokens.unset('spkx_go');
      submitted.unset('spkx_go');
      tokens.set('spkx_go', String(new Date().getTime()));
      submitted.set('spkx_go', String(new Date().getTime()));
    });
  }, 300);
});
