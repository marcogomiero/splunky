# NGINX ingress: triage of 5xx errors

Use this when a vhost shows a rise of 5xx responses in the last 15 to 30 minutes.

## Read the status first

- 502: the ingress could not get a valid answer from the upstream. Pods restarting, readiness failing or a closed connection.
- 503: no upstream available. The service has no ready endpoints, or the ingress is overloaded.
- 504: the upstream answered too slowly and the ingress gave up. Compare with the p95 of the upstream.
- 500: the application itself returned the error. The ingress only forwards it.

## Checks in order

1. Is the rise on one vhost or on many? Many vhosts on the same namespace points to the namespace, many namespaces point to the ingress or the node.
2. Compare the error window with the baseline of the same vhost. A vhost that normally has 0.1% errors and now has 3% is an incident, a vhost that always has 2% is its normal state.
3. Look at pod events in the namespace for the same window: create, destroy, kill, oom. A burst of kill or oom explains 502 and 503.
4. Check whether the deployment was changed in the last hour (rollout, scale, config).
5. If events are quiet, read the application logs of the pods behind the vhost for exceptions at the same minutes.

## Typical causes and the evidence that confirms them

| Cause | Evidence |
| --- | --- |
| Rollout in progress | pod create and destroy events, 502 for a few minutes, then back to normal |
| Out of memory | oom or kill events, restarts, 502 and 503 together |
| Dependency down | 500 or 504 with exceptions toward the same host in the application logs |
| Not enough replicas | 503 and 504 with a request rate above the baseline |

## What to report

Vhost, namespace, start time, error ratio, the cause that the evidence supports and the evidence itself. If the evidence does not confirm a cause, say so.
