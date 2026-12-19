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
Check the health of Splunk. Report only the components with unusual errors and say what to check first. If the data looks normal, say so in one line.
Plain text, few lines, quote the numbers.
