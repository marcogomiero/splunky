# Splunky

Splunky adds an "Ask Splunky about this search" entry to the event menu of Splunk. Click it on any search result and a dashboard opens with that search already loaded. You write a question, check what will be sent, and the rows go to the LLM you configured in the Generic LLM Connector add-on.

![Splunky page: question, masked data counters, token bar and the answer of the model](docs/images/splunky-page-example.png)

Splunky is growing into an AI agent that lives inside Splunk, and it is looking for collaborators: see [Looking for collaborators](#looking-for-collaborators).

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

- **Load examples** saves five sample documents that ship with the app: a 5xx triage runbook, a slow responses runbook, a pod restarts and OOMKilled runbook, a service ownership template and the playbook splunk-health-watch. Titles that already exist are skipped, so the button can be used again without duplicates. The same files are in the `examples` folder of the repository, for import with Import .md / .zip.
- **New** opens an empty editor. **Import .md / .zip** reads one or more local `.md` files, or the `.md` files inside a `.zip`, and saves each as a document with the file name as title. A document with the same title is updated and keeps its tags, the others are added. **Download all (.zip)** saves every document as `<title>.md` in `splunky-docs-<date>.zip`, with `splunky-index.json` holding the exact titles and the tags, so the same zip can be imported back with titles and tags as they were.
- The preview renders the Markdown next to the editor. **Download .md** gives the document back as a file, **Delete** asks for a second click.
- The top of the page shows four counters: documents, KB of text, distinct tags and the date of the last change. The left column lists the five most recently updated documents under "Recently updated", then all documents with the search box, each with its tags and last change date. **Export database** downloads the whole collection `splunky_docs` as `splunky-docs-<date>.json`, `_key` included. **Import database** reads such a file, shows how many documents it holds and imports them after a second click: a document with the same `_key` is replaced, the others are added and the documents not in the file are kept.
- Clicking the document that is already open closes the editor and the preview.
- Documents are stored in the KV store collection `splunky_docs`, so a search head cluster replicates them by itself. Everybody can read them, and the roles `admin` and `power` can write.
- Tags are free text separated by commas and can be used in your own searches: `| inputlookup splunky_docs | where like(tags,"%runbook%") | table title content`.

On the search page the input "Reference documents" lists the saved documents. Select one or more and their text goes into the prompt after the question, under "Reference documents:". The documents go through the same masking as the rows, are cut to 8000 characters in total, and show up as a "Documents" segment in the token bar.

## Embedding in dashboards

The prebuilt panel `splunky-ask` puts Splunky inside any dashboard: the animated bot with its moods, a question box, the answer of the model and the tokens used. It reads the results of a search of the host dashboard and applies the same masking as the analysis page.

![The splunky-ask panel: the bot with its state, the Default searches, Automatic send and Wake up menus, an answer and the question box](docs/images/splunky-panel-example.png)

The panel in Splunk 10, after a question about a search of `_internal`. The answer in the picture is an example text.

![Splunky at rest: the face floats, the eyes look around and the antenna sends out a wave](docs/images/splunky-alive.gif)

Splunky at rest. It keeps moving so it is clear that it is running.

Standard code for the host dashboard:

```
<dashboard version="1.1" theme="dark" script="splunky:splunky-ask.js">
  <search id="mysearch">
    <query>index=... | stats count by ...</query>
    <done><set token="splunky_sid">$job.sid$</set></done>
  </search>
  ...
  <row><panel ref="splunky-ask"/></row>
</dashboard>
```

- `script="splunky:splunky-ask.js"` loads the behaviour of the panel, and `splunky_sid` says which job to read.
- Optional tokens set by the host dashboard: `splunky_mode` (`f` for results, `t` for events, default `f`), `splunky_rows` (default 50), `splunky_docs` (document keys in double quotes separated by commas, default `"none"`) and `splunky_istr` (instructions, lines separated by ` // `).
- The panel is one card, at most 440 px wide. The header shows the bot, its state in words (Ready, Working on it, Found something to look at, Something went wrong) and the tokens used. The bot changes color with the state: green, yellow, orange with a badge, red with a badge. Below are the menus "Default searches", "Automatic send" and "Wake up", the answer, and the question box with the Ask button. "More options" opens the menus "Prompt (instructions)" and "Reference documents" and the inline playbook box. The menus are the Splunk dropdowns and are filled from the Documents page: "Default searches" lists the documents tagged `search` (see Playbooks), "Prompt (instructions)" the documents tagged `prompt` (choosing one replaces the instructions, "Default" restores them), "Reference documents" is a multiple selection like the one in the analysis page, and "Automatic send" is No or Yes.
- The answer is Markdown, rendered with marked and cleaned with DOMPurify. The default instructions ask the model to start with one line "Severity: OK, LOW, HIGH or CRITICAL" followed by short Markdown with bullet points and `code` for names; when the first line has that form it is shown as a colored chip above the answer (OK green, LOW grey, HIGH orange, CRITICAL red), and instructions chosen from the Prompt menu are used as they are, so without the Severity line there is no chip. Under the three menus the row "Last checks" shows the last 12 checks of the page as dots: filled green when something was sent to the model, empty when nothing was sent, red on error, each with the time in a tooltip. The history lives in the page and starts empty at every load. Next to the total tokens in the header a small bar splits prompt tokens (blue) and answer tokens (yellow), with the numbers in a tooltip. The analysis page asks for the same format and shows the answer in the same kind of card.
- Accessibility: the state is written next to the bot and not only shown by color, the bot keeps moving at rest so it is clear that Splunky is running (with reduced motion the eyes stop and only the slow float and the antenna wave go on) and nothing flashes more than twice per second, the answer and the status line are announced by screen readers, errors use `role="alert"`, buttons and fields show a yellow outline when reached with the keyboard, and Ctrl+Enter (Cmd+Enter on macOS) sends the question. White text on green uses `#4A7F28`, contrast about 4.8:1.
- The token `splunky_tags` (comma separated tags, for example `ingress,5xx`) attaches the documents that have one of those tags without the user choosing. The host dashboard sets it.
- When the model runs: by default only when Ask is pressed, so a refresh of the dashboard spends no tokens. With "Automatic send" set to Yes, or the token `splunky_auto` set to `yes`, the question starts at every new `splunky_sid`, that is at every new result of the search it reads. The search of the panel reads copies of the tokens taken when the question is sent.
- The dashboard `splunky-examples` (`/app/splunky/splunky-examples`) has two cards side by side, "In a dashboard" and "In a search", each with one sentence and one snippet. The panel tokens, the playbook header and the scheduled search are in sections that open on click. Below the cards there are two working examples: the panel reading a search of `_internal` (results or events), and an inline playbook run by the Test me button.

## Playbooks and the `| splunky` command

![The splunky-examples dashboard: the cards In a dashboard and In a search, then the two working examples](docs/images/splunky-examples-example.png)

The examples dashboard in Splunk 10.

A playbook is a Markdown document tagged `search` (Documents page, or text written in a search or in a dashboard). The header, between two lines of three hyphens, declares the fixed searches and the permissions; the body is the prompt. The searches are the ones written in the document: the model does not write any.

```
---
search: index=_internal log_level=ERROR | stats count by component | where count>20
search: index=_internal sourcetype=splunkd_access | stats count by status
earliest: -60m
rows: 20
indexes: _internal
send: no
when: rows, changed
key: component
every: 5m
---
Check the health of Splunk. Report only the components with unusual errors and say what to check first.
```

| Key | Meaning |
|---|---|
| `search` | Fixed search, up to 5 times. If it does not start with `|`, `search` is put in front. |
| `earliest`, `latest` | Time range, default `-60m` and `now`. |
| `rows` | Rows kept per search, default 50, maximum 200. |
| `indexes` | List of allowed indexes (wildcards accepted). A search that reads other indexes is refused. |
| `send` | `yes` if the prompt may go to the model. Default `no`. |
| `when` | At a wake up of the panel and with `watch=true`: `rows` (at least one row), `changed` (results different from the last send), `always`. Default `changed`. A run whose searches return no rows never sends, whatever `when` says and also without `watch=true`: `send` is 0 and `reason` is "no rows in the searches". |
| `key` | Fields used to tell whether the results changed. Default all. |
| `docs` | Titles or tags of documents attached to the prompt as reference. |
| `every` | Suggested interval, informational. |

The command runs the searches with the permissions of the user who runs it, refuses the commands that write or leave the search (`delete`, `outputlookup`, `collect`, `sendemail`, `script`, `rest`, `map` and similar), masks the results with the same rules as the panel and returns one row with the fields `doc`, `title`, `send`, `reason`, `rows`, `searches`, `changed`, `hash`, `every`, `tok_prompt`, `full`. The call to the model stays `| llm`.

```
| splunky doc=splunk-health-watch
| where send=1
| llm prompt="{full}"
```

Options: `doc` (title or key of the document), `text` (playbook written in the search, lines separated by ` // `), `question` (question added to the prompt), `watch=true` (applies the `when` condition). With `watch=true` the state of the last send is kept in the KV store collection `splunky_state`, one record per playbook; writing it needs the roles admin or power.

In the search examples the `| llm` line is commented with backticks: remove the comment to enable the model.

Scheduled search: the same form with `watch=true` and `| collect index=<summary>` writes to the summary index only the checks that produced a send (complete example in the dashboard `splunky-examples`).

In the embeddable panel the playbook is chosen from the first menu (documents tagged `search`), with the token `splunky_play`, or written in the inline playbook box under "More options" (token `splunky_inline`). The model is off by default: the Ask button runs a single check and Automatic send stays No. The "Wake up" menu (Off, 5, 10, 15, 30, 60 minutes; token `splunky_wake`, default 0) wakes Splunky at intervals: with a playbook it runs it with `watch=true` and calls the model only when `send` and `when` allow it, and the bot turns orange when a check produced a send; without a playbook it changes the token `splunky_wake_t`, which a search of the host dashboard can use to rerun itself (for example `| eval wake="$splunky_wake_t$" | fields - wake`). The search of the example dashboard `splunky-examples` does this.

## Requirements

- Splunk Enterprise 10.0 or later (the version range of the add-on below).
- The [Generic LLM Connector](https://splunkbase.splunk.com/app/8596) add-on, installed and with one connection marked as the default. Splunky calls it through the `llm` search command.
- A user who can run the `llm` command. In the setup Splunky was developed on this was the admin role. The `| splunky` command needs nothing else: it runs on the Python 3 of Splunk and uses the libraries bundled in the app.

## Install

Single instance:

```
tar -xzf splunky-1.8.4-build16.tar.gz -C $SPLUNK_HOME/etc/apps/
$SPLUNK_HOME/bin/splunk restart
```

Search head cluster, from the deployer:

```
tar -xzf splunky-1.8.4-build16.tar.gz -C $SPLUNK_HOME/etc/shcluster/apps/
$SPLUNK_HOME/bin/splunk apply shcluster-bundle -target https://<shc-member>:8089
```

To build the package from this repository run `./build-package.sh`; the archive lands in `dist/` and includes `CHANGELOG.md`.

Versions: `version` in `app.conf` is Major.Minor.Revision and `build` counts every package. Releases are tagged `v<version>+<build>` (for example `v1.7.0+11`) and the package is named `splunky-<version>-build<build>.tar.gz`. `CHANGELOG.md` lists every release.

## Use

1. Run any search that returns events, for example `index=_internal log_level=ERROR | head 20`.
2. Click an event, open the event menu, choose "Ask Splunky about this search". The page opens in a new tab with the search id already filled in.

![The event menu with the entry Ask Splunky about this search](docs/images/splunky-event-menu-example.png)

3. Edit the question and, if you want, the instructions for the model. The default question asks what is happening in the results.
4. Read the status line: rows in the sample, masked values and the prompt size in tokens.
5. Set "Send to model" to "Yes, use tokens". The answer appears below, with the token count, in a card like the one of the panel: Markdown rendered, a colored chip when the first line is "Severity: OK, LOW, HIGH or CRITICAL", and a readable error message if the search fails or Splunk reports an error.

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
| `splunky/default/data/ui/views/splunky-docs.xml`, `splunky/appserver/static/splunky-docs.js` | The Documents page: counters, recently updated documents, list, editor, import of `.md` and `.zip` files, download of all documents as `.zip`, export and import of the whole database |
| `examples/` | The sample Markdown documents, also embedded in `splunky-docs.js` |
| `splunky/default/data/ui/panels/splunky-ask.xml`, `splunky/appserver/static/splunky-ask.js` | The embeddable panel and its script |
| `splunky/default/data/ui/views/splunky-examples.xml`, `splunky/appserver/static/splunky-examples.js` | A dashboard that explains the panel and shows it in use |
| `splunky/appserver/static/marked.min.js`, `purify.min.js` | Markdown renderer and sanitizer, licenses in `THIRD-PARTY-NOTICES.txt` |
| `splunky/default/collections.conf`, `transforms.conf` | KV store collections and lookups `splunky_docs` and `splunky_state` |
| `splunky/bin/splunky-cmd.py`, `splunky/default/commands.conf` | The `| splunky` search command |
| `splunky/bin/lib/` | Splunk SDK for Python 2.1.1 with its dependencies, licenses in `THIRD-PARTY-NOTICES.txt` |
| `splunky/appserver/static/splunky-logo.svg`, `appIcon.png`, `appIcon_2x.png` | Logo in the banner and app icons |
| `splunky/default/data/ui/nav/default.xml` | App menu |
| `splunky/metadata/default.meta` | Global sharing, so the menu entry shows in every app, and write access to the documents and the playbook state, export of the command |

Splunk Web caches static files. After changing the JavaScript, open `http://<host>:8000/en-US/_bump` and click Bump version.

## Looking for collaborators

Splunky is growing into an AI agent that lives inside Splunk. It runs where the data is, with the permissions of the user, and the model sees only what a playbook allows and what the masking lets through. Playbooks, the `| splunky` command, the Wake up menu and the embeddable panel are the first pieces.

I am looking for people to build it with me:

- Splunk administrators and engineers who write playbooks for their own cases and share them.
- Developers for the command, the panel and the packaging.
- Anyone who installs it, tries it on real data and tells me what works and what does not.

Open an issue or a pull request on GitHub, or send a playbook you use as a sample document for the `examples` folder.

## License

Apache License 2.0, see `LICENSE` and `NOTICE`.
