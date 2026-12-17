# NGINX ingress: slow responses

Use this when the p95 of a vhost is far above its own baseline, with or without errors.

## Two times, two meanings

- Request time: from the client to the end of the answer. It includes the client network.
- Upstream time: how long the pod took to answer. If it is close to the request time the delay is in the application, if it is much lower the delay is before or after the pod.

## Checks in order

1. Compare p95 with the baseline of the vhost, not with a fixed threshold. A vhost with a 4 second baseline is not slow at 4 seconds.
2. Compare the upstream time with the request time for the same window.
3. Check the request rate. A rate well above the baseline with slow answers means saturation, a normal rate with slow answers means a slow dependency.
4. Look for pod restarts and for new pods that are still warming up.
5. Check whether only some URLs are slow. One slow endpoint usually means one slow query or one slow dependency.

## Reading the result

- Slow upstream, normal rate: slow dependency, database or remote call.
- Slow upstream, high rate: saturation, more replicas or a lower load.
- Slow request, fast upstream: network or client side, large payloads, slow clients.
- Slow only after a rollout: warm-up of the new pods.
