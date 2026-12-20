# Changelog

Every released version has an entry here. The file is also included in the package.
Entries are named version+build, the same as the Git tag without the leading v.

## 1.8.4+16

- Documents page: new button Download all (.zip). It saves every document as `<title>.md` in `splunky-docs-<date>.zip`, plus `splunky-index.json` with the exact title and the tags of each file.
- Import .md became Import .md / .zip: it reads `.md` files and also the `.md` files inside a `.zip`, from this page or from other tools (stored or deflated). With `splunky-index.json` in the zip, titles and tags come from it. A document with the same title is updated and keeps its tags, the others are added; the message says how many are new and how many updated. Before, importing a file with an existing title made a second document.
- The examples page (splunky-examples) was redone and is much shorter: two cards side by side, "In a dashboard" and "In a search", each with one sentence and one snippet. Panel tokens, playbook header and scheduled search are in sections that open on click. The two working examples are below, each with its own title.

## 1.8.3+15

- The Documents page (splunky-docs) was rebuilt. Four counters at the top show the number of documents, the KB of text, the number of distinct tags and the date of the last change. The left column has "Recently updated" (the five most recently changed documents) and "All documents (N)" with the search box. Every document shows its tags as chips and the date of its last change.
- New buttons Export database and Import database. Export downloads every document of the collection `splunky_docs`, with all its fields and the `_key`, as `splunky-docs-<date>.json`, the same format as a curl export of the collection. Import reads such a file, says how many documents it holds and imports them after a second click on "Import N documents", with batch_save in groups of 100. A document with the same `_key` is replaced, the others are added, documents in the collection that are not in the file are kept. A file that is not a JSON list of documents with title and content is refused with a message.
- Same look as the panel: cards with rounded corners, green main buttons, yellow focus outline.

## 1.8.2+14

- The bot of the panel splunky-ask moves also when idle: the face floats, the eyes look around now and then and the antenna sends out a fading wave. Nothing flashes. With reduced motion the eyes stop, the float and the wave go on.
- README: animated picture of the bot at rest (docs/images/splunky-alive.gif).

## 1.8.1+13

- The command | splunky never sends the prompt to the model when the searches return no rows, whatever the key `when` says and also without `watch=true`. The output has `send=0` and the reason "no rows in the searches". Before, with `when: changed` the first run sent even without rows. When nothing is sent the state in `splunky_state` is not written.
- The default question used by the panel script is now the same text as the question box ("What is happening in these results? Are there errors or anomalies that repeat?"). Before the two texts differed, so a playbook run without a typed question added the default question to the prompt as an extra question.
- The answer of the analysis page splunky-search is shown in a card like the panel splunky-ask: Markdown rendered with marked and DOMPurify, a colored chip from a first line "Severity: OK, LOW, HIGH or CRITICAL" and a "working" message while the model runs. When the search fails or Splunk reports an error the page shows a readable message with role alert; before there was no handler and the page said nothing.
- The default instructions of the analysis page ask for the same format as the panel (they asked for plain text without Markdown). The two text boxes show the yellow focus outline. The single value that shows only the tokens of the answer is titled "Answer tokens" instead of "Answer".

## 1.8.0+12

- The answer of the panel splunky-ask is Markdown, rendered with marked and cleaned with DOMPurify. The default panel instructions and the default prompt body of the | splunky command ask for a first line "Severity: OK, LOW, HIGH or CRITICAL" and then short Markdown with bullet points and `code` for names, no headings.
- The Severity line is shown as a colored chip above the answer: OK green, LOW grey, HIGH orange, CRITICAL red. Instructions chosen from the Prompt menu are used as they are, and without the Severity line there is no chip.
- New row "Last checks" under the three menus: the last 12 checks of the page as dots, filled green when something was sent to the model, empty when nothing was sent, red on error. Each dot has the time in a tooltip and screen readers get a summary. The history starts empty at every page load.
- A small bar next to the total tokens in the header splits prompt tokens (blue) and answer tokens (yellow), with the numbers in a tooltip and an aria-label. The analysis page splunky-search keeps its plain text instructions.
- Fix: the panel no longer turns red and shows an error when it cancels its own previous search at the start of a new question or check. The error event of a search becomes an error only while that search is running.

## 1.7.0+11

- New look of the panel splunky-ask: one card with a header (bot, state in words, tokens used), the three main menus in one row, the answer, the question box with the Ask button inside it, and More options for Prompt, Reference documents and the inline playbook.
- New bot drawn in CSS: a rounded face with a visor and an antenna, green when ready, yellow while working, orange with a badge when a check found something, red with a badge on errors.
- Accessibility: state written next to the bot, no flashing above two times per second, animations off with reduced motion, answer and status announced by screen readers, errors with role alert, visible keyboard outline, Ctrl+Enter to send, 12 px minimum for small text.
- White text on green uses #4A7F28 in the panel, the banners and the buttons of all pages, for a contrast of about 4.8:1.
- The panel shows an error, instead of staying on Working on it, when Splunk refuses to start the search (for example when the llm command is not installed).
- The answer to a question about a host search appears in the card. Before, the table read a field name that the search did not produce, and the token count read a missing field.
- build-package.sh adds CHANGELOG.md to the package.
- README pictures taken from Splunk 10: analysis page, Documents page, panel and examples dashboard.

## 1.6.0

- Playbooks: Markdown documents tagged search that declare fixed searches, the indexes they may read, the time range and a send permission. The body is the prompt.
- Custom search command `| splunky` (bin/splunky-cmd.py): runs the searches of a playbook with the permissions of the caller, blocks commands that write or leave the search, masks the results and prepares the prompt. The model call stays a separate `| llm prompt="{full}"`.
- KV store collection and lookup splunky_state keep the hash of the last results sent, so a playbook run with `watch=true` sends only when they change.
- The panel splunky-ask gets the menus Default searches (playbook), Automatic send and Wake up (Off, 5, 10, 15, 30, 60 minutes), a compact layout of at most 420 px and a Playbook inline box.
- The model never starts by itself: Automatic send is No and Wake up is Off by default, and the `| llm` lines of the examples are commented.
- splunky-examples is split into two sections, Splunky in a dashboard and Splunky in a search, with the green banner and a Test me button.
- New sample document splunk-health-watch (a playbook) in Load examples and in `examples/`.
- Bundled the Splunk SDK for Python 2.1.1 with its two dependencies in bin/lib.

## 1.5.1

- splunky-examples shows a search that calls the llm command, with the Test me button that runs it once.

## 1.5.0

- The menus of the panel splunky-ask use the Splunk dropdown views, with a multiple selection for the reference documents.
- Automatic send menu and splunky_auto token: the question starts by itself at every new result of the search, off by default.
- The panel search reads copies of the tokens taken when the question is sent.
- splunky-examples dashboard replaces splunky-embed-demo and explains the embedding.

## 1.4.0

- The panel splunky-ask has two menus, Prompt and Reference documents, filled from the Documents page.
- The token splunky_tags attaches the documents with matching tags to the question.

## 1.3.0

- Prebuilt panel splunky-ask to embed Splunky in any dashboard, with the animated bot, a question box and the answer.
- splunky-embed-demo dashboard as a working example.

## 1.2.0

- app.manifest, [id] stanza and license files in the package.
- The role sc_admin can write the shared objects.

## 1.1.2

- The sample documents are embedded in splunky-docs.js, so Load examples does not depend on extra static files.
- Error messages on the Documents page show the HTTP status and a short text.

## 1.1.0

- Documents page: store, edit, import and preview Markdown documents in the KV store collection splunky_docs.
- Reference documents: select saved documents on the search page and add them to the prompt, masked, with a Documents segment in the token bar.
- Load examples button with four sample runbooks.
- Banner and app icons.

## 1.0.0

- Event menu entry "Ask Splunky about this search".
- Page splunky-search: loads a search job, masks sensitive values, shows the exact prompt and a token estimate, sends to the model only after confirmation.
- Editable question and instructions in two multi-line boxes.
