# Splunky

Splunky adds an "Ask Splunky about this search" entry to the event menu of Splunk. Click it on any search result and a dashboard opens with that search already loaded. You write a question, check what will be sent, and the rows go to the LLM you configured in the Generic LLM Connector add-on.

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
3. Edit the question and, if you want, the instructions for the model. The default question asks what is happening in the results.
4. Read the prompt (button "Click here to show or hide the prompt"). It is the exact text that would be sent, already masked.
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
| `splunky/appserver/static/splunky-search.js` | Two multi-line boxes bound to the tokens `question` and `instr` |
| `splunky/default/workflow_actions.conf` | The event menu entry |
| `splunky/default/data/ui/nav/default.xml` | App menu |
| `splunky/metadata/default.meta` | Global sharing, so the menu entry shows in every app |

Splunk Web caches static files. After changing the JavaScript, open `http://<host>:8000/en-US/_bump` and click Bump version.

## License

Apache License 2.0, see `LICENSE` and `NOTICE`.
