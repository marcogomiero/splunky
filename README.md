# Splunky

Splunky adds an "Ask Splunky about this search" entry to the event menu of Splunk. Click it on any search result and a dashboard opens with that search already loaded. You write a question, check what will be sent, and the rows go to the LLM you configured in the Generic LLM Connector add-on.

![Splunky page: question, masked data counters, token bar and the answer of the model](docs/images/splunky-page-example.png)

## Why it exists

Reading a pile of log lines is slow, and an LLM is good at grouping them, counting them and pointing at what repeats. The usual way to get that help is to copy the rows out of Splunk and paste them into a chat window. That has three problems: the copy is manual and breaks the flow of an investigation, nothing removes passwords, tokens or personal data from what you paste, and nobody knows how much text, and so how many tokens, went to the model.

I built Splunky for the ingress monitoring dashboards of my own platform team. The on-call question was always the same: this vhost looks wrong, what do its logs say? The answer needed an LLM, but it could not be a button that spends tokens on its own or sends raw logs. The part that answers "what do these rows say?" turned out to be independent of that dashboard, so it became this app.

## Why you would use it

- One click from the event. No copying, no new tab with a chat, no loss of the search you were looking at.
- Sensitive values are masked before the prompt is built: bearer tokens, values after `password`, `token`, `secret` and similar keys, emails, UUIDs, IPv4 addresses, IBANs, long hex strings and long numbers. The page shows how many values were replaced.
- Tokens are counted before you pay for them. The prompt size is estimated and split into instructions, question and data, and nothing is sent until you set "Send to model" to Yes. Changing anything sets it back to No.
- It runs inside Splunk, on the LLM connection your administrators already configured in the Generic LLM Connector. No extra service, no new credentials, no change to your search heads beyond one app.
- Runbooks and notes live next to the data. Markdown documents saved in Splunk can be added to the prompt as reference, so the model answers with your procedures in front of it.
- The question and the instructions are plain text boxes. Ask something different, or change the role the model plays, without touching the app.

## Documents

Splunky keeps Markdown documents in Splunk and can add them to the prompt as reference. Open Documents from the app menu.

![The Documents page: list on the left, editor and rendered preview on the right](docs/images/splunky-documents-example.png)

- **Load examples** saves four sample documents that ship with the app: a 5xx triage runbook, a slow responses runbook, a pod restarts and OOMKilled runbook and a service ownership template. Titles that already exist are skipped, so the button can be used again without duplicates. The same files are in the `examples` folder of the repository, for import with Import .md.
- **New** opens an empty editor. **Import .md** reads one or more local files and saves each as a document, with the file name as title.
- The preview renders the Markdown next to the editor. **Download .md** gives the document back as a file, **Delete** asks for a second click.
- Clicking the document that is already open closes the editor and the preview.
- Documents are stored in the KV store collection `splunky_docs`, so a search head cluster replicates them by itself. Everybody can read them, and the roles `admin` and `power` can write.
- Tags are free text separated by commas and can be used in your own searches: `| inputlookup splunky_docs | where like(tags,"%runbook%") | table title content`.

On the search page the input "Reference documents" lists the saved documents. Select one or more and their text goes into the prompt after the question, under "Reference documents:". The documents go through the same masking as the rows, are cut to 8000 characters in total, and show up as a "Documents" segment in the token bar.

## Requirements

- Splunk Enterprise 10.0 or later (the version range of the add-on below).
- The [Generic LLM Connector](https://splunkbase.splunk.com/app/8596) add-on, installed and with one connection marked as the default. Splunky calls it through the `llm` search command.
- A user who can run the `llm` command. In the setup Splunky was developed on this was the admin role.

## Install

Single instance:

```
tar -xzf splunky-1.0.0.tar.gz -C $SPLUNK_HOME/etc/apps/
$SPLUNK_HOME/bin/splunk restart
```

Search head cluster, from the deployer:

```
tar -xzf splunky-1.0.0.tar.gz -C $SPLUNK_HOME/etc/shcluster/apps/
$SPLUNK_HOME/bin/splunk apply shcluster-bundle -target https://<shc-member>:8089
```

To build the package from this repository run `./build-package.sh`; the archive lands in `dist/`.

## Use

1. Run any search that returns events, for example `index=_internal log_level=ERROR | head 20`.
2. Click an event, open the event menu, choose "Ask Splunky about this search". The page opens in a new tab with the search id already filled in.

![The event menu with the entry Ask Splunky about this search](docs/images/splunky-event-menu-example.png)

3. Edit the question and, if you want, the instructions for the model. The default question asks what is happening in the results.
4. Read the status line: rows in the sample, masked values and the prompt size in tokens.
5. Set "Send to model" to "Yes, use tokens". The answer appears below, with the token count.

For a search that ends with `stats` or `table`, the result tables have no event menu. Open Inspect Job, copy the search id, open the Splunky page from the app menu, paste the id in "Search ID (sid)" and choose "Results (stats, table)".

You can also link to the page directly:

```
/app/splunky/splunky-search?form.sid=<sid>&form.mode=t     events of a log search
/app/splunky/splunky-search?form.sid=<sid>&form.mode=f     results of a stats or table search
```

## How it works

The page runs two searches over the same job.

- `ctx` reads the job with `| loadjob <sid>`, keeps the first 20, 50 or 100 rows, masks sensitive values, cuts each row to 500 characters, caps the context at 12000 characters and builds the prompt. It never calls the model. It also computes the status line, the masked counts and the token estimate (characters divided by 3.5).
- `ai_llm` is the same block followed by `| llm prompt="{full}"`. It runs only when "Send to model" is Yes.

Editing the question, the instructions, the row count or the source sets "Send to model" back to No, so a new question never spends tokens by itself.

### Masking

Applied to the rows and to the question before the prompt is built:

| Pattern | Replaced with |
| --- | --- |
| bearer tokens | `bearer <masked>` |
| the value after `session_id`, `token`, `password`, `passwd`, `pwd`, `secret`, `authorization`, `api_key`, `user`, `username`, `login`, `uid` with `=` or `:`, also in escaped JSON | `<masked>` |
| email addresses | `<email>` |
| UUIDs | `<uuid>` |
| IPv4 addresses | `<ip>` |
| IBAN | `<iban>` |
| hex strings of 24 or more digits | `<hex>` |
| numbers of 8 or more digits | `<num>` |

The default instructions tell the model that these markers stand for removed values.

### Files

| File | Purpose |
| --- | --- |
| `splunky/default/data/ui/views/splunky-search.xml` | The dashboard: searches `ctx` and `ai_llm`, inputs, token panels, prompt viewer, answer |
| `splunky/appserver/static/splunky-search.js` | Two multi-line boxes bound to the tokens `question` and `instr`, and the banner moved to the top |
| `splunky/default/workflow_actions.conf` | The event menu entry |
| `splunky/default/data/ui/views/splunky-docs.xml`, `splunky/appserver/static/splunky-docs.js` | The Documents page |
| `examples/` | The sample Markdown documents, also embedded in `splunky-docs.js` |
| `splunky/appserver/static/marked.min.js`, `purify.min.js` | Markdown renderer and sanitizer, licenses in `THIRD-PARTY-NOTICES.txt` |
| `splunky/default/collections.conf`, `transforms.conf` | KV store collection and lookup `splunky_docs` |
| `splunky/appserver/static/splunky-logo.svg`, `appIcon.png`, `appIcon_2x.png` | Logo in the banner and app icons |
| `splunky/default/data/ui/nav/default.xml` | App menu |
| `splunky/metadata/default.meta` | Global sharing, so the menu entry shows in every app, and write access to the documents |

Splunk Web caches static files. After changing the JavaScript, open `http://<host>:8000/en-US/_bump` and click Bump version.

## License

Apache License 2.0, see `LICENSE` and `NOTICE`.
