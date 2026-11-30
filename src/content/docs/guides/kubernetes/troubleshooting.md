---
title: "Troubleshooting"
description: "Kubernetes and OpenShift issues: pods, nodes, namespaces, routes and storage"
sidebar:
  order: 99
---

Where to look first when something breaks on Kubernetes or OpenShift. `kubectl` and `oc` take the same arguments:
`oc` is used below. `<...>` = to replace.

## First Look

```bash
oc get pods -A | grep -Ev 'Running|Completed'     # everything that is not healthy
oc get events -n <ns> --sort-by=.lastTimestamp    # the reason is often here
oc describe pod <pod> -n <ns>                     # Events section at the bottom
oc logs <pod> -n <ns> --previous                  # logs of the container that crashed
```

My shell functions do the same across the cluster: [`oc-get-pods-failing`](/guides/kubernetes/commands/#oc-get-pods-failing),
[`oc-get-events`](/guides/kubernetes/commands/#oc-get-events).

## Pod Status

| Status | Usual cause | Check |
|---|---|---|
| `Pending` | No node fits: CPU/memory requests, node selector, taints, PVC not bound | `oc describe pod`: *FailedScheduling* message |
| `ImagePullBackOff` / `ErrImagePull` | Wrong image or tag, registry unreachable, missing pull secret | `oc describe pod`, then `oc get secret -n <ns>` |
| `CrashLoopBackOff` | The application exits: bad config, missing secret, failing probe | `oc logs --previous`, exit code in `oc describe pod` |
| `OOMKilled` (exit code 137) | Memory limit too low or memory leak | `oc describe pod`: *Last State*, `oc adm top pod` |
| `CreateContainerConfigError` | ConfigMap or Secret referenced by the pod does not exist | `oc describe pod` |
| `Terminating` forever | Finalizer or node gone | See below |

```bash
oc debug deployment/<name> -n <ns>        # same pod, shell instead of the entrypoint
oc rsh <pod>                              # shell in a running pod
```

## Pod Stuck in Terminating

```bash
oc get pod <pod> -n <ns> -o jsonpath='{.metadata.finalizers}'
oc delete pod <pod> -n <ns> --grace-period=0 --force     # last resort, the node may still run it
```

## Namespace Stuck in Terminating

A resource in the namespace still has a finalizer whose controller is gone (often a removed operator or CRD).

```bash
oc get namespace <ns> -o jsonpath='{.status.conditions}' | jq      # says which resources remain
oc api-resources --verbs=list --namespaced -o name |
  xargs -n1 oc get -n <ns> --ignore-not-found --show-kind
```

Remove the finalizer of the remaining resources, or use
[`oc-clean-terminating-namespaces`](/guides/kubernetes/commands/#oc-clean-terminating-namespaces).

## Node NotReady

```bash
oc get nodes
oc describe node <node>                   # Conditions: MemoryPressure, DiskPressure, PIDPressure
oc adm top nodes
oc debug node/<node> -- chroot /host journalctl -u kubelet --since "-1h" --no-pager
oc debug node/<node> -- chroot /host crictl ps -a
```

`DiskPressure` is usually `/var` full of images: `crictl rmi --prune` on the node
([`oc-purge-nodes-images`](/guides/kubernetes/commands/#oc-purge-nodes-images)).

OpenShift: a node stuck on an update is a MachineConfigPool issue.

```bash
oc get mcp                                # UPDATING / DEGRADED
oc describe mcp <pool>
oc get nodes -o custom-columns=NAME:.metadata.name,STATE:.metadata.annotations.machineconfiguration\.openshift\.io/state
```

## Service or Route Not Answering

Work from the inside out:

```bash
oc get endpoints <svc> -n <ns>            # empty = the service selector matches no ready pod
oc get pods -n <ns> --show-labels         # compare with: oc get svc <svc> -o jsonpath='{.spec.selector}'
oc run tmp --rm -it --image=registry.access.redhat.com/ubi9/ubi-minimal --restart=Never -- \
  curl -sv http://<svc>.<ns>.svc:<port>/   # from inside the cluster
oc get route <route> -n <ns> -o yaml      # host, target port, TLS termination
```

`503` from the router = no endpoint behind the route. A NetworkPolicy can also block the traffic:
`oc get networkpolicy -n <ns>`.

## PVC Pending

```bash
oc describe pvc <pvc> -n <ns>             # provisioning error at the bottom
oc get storageclass                       # is there a default one?
```

`WaitForFirstConsumer` storage classes stay `Pending` until a pod uses the PVC: that is normal.
A `Released` PV can be bound again by removing its `claimRef`
([`oc-pv-release`](/guides/kubernetes/commands/#oc-pv-release)).

## Cluster Health (OpenShift)

```bash
oc get clusteroperators                   # AVAILABLE=True, PROGRESSING=False, DEGRADED=False
oc get clusterversion
oc adm must-gather                        # archive for Red Hat support
```

Expired certificates or etcd: [`oc-check-certs`](/guides/kubernetes/commands/#oc-check-certs),
[`oc-get-etcd-status`](/guides/kubernetes/commands/#oc-get-etcd-status).
