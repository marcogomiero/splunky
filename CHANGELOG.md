# Changelog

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
