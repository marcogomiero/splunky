# Changelog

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
