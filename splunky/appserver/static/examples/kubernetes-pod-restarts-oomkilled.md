# Kubernetes: pod restarts and OOMKilled

## Recognise it

- Pod events with action kill and signal 9, or action oom.
- Restart count that grows every few minutes.
- 502 and 503 on the vhosts served by the pod, in short bursts.

## Checks

1. Find the container that restarts and its last termination reason.
2. Compare memory usage just before the kill with the memory limit of the container.
3. If the limit is reached slowly over hours it is a leak, if it is reached in minutes after a start it is a load or a configuration problem.
4. Check whether the restarts started with a deploy or a change of the limits.
5. For Java applications, check the heap settings against the container limit. A heap close to the limit leaves no room for the rest of the process.

## What helps the analysis

A heap dump taken before the kill, the container limit and request, the number of replicas and the time of the first restart.

## Reading the result

- Restarts only on one replica: a specific input or a node issue.
- Restarts on all replicas at the same time: load, configuration or a shared dependency.
- Restarts after a deploy: the new version uses more memory than the limit allows.
