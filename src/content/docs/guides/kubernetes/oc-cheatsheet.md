---
title: "oc Cheatsheet"
description: "Day-to-day oc / kubectl commands for OpenShift 4"
sidebar:
  order: 1
---

Day-to-day `oc` commands (OpenShift 4.x). Almost every `oc` command also works with `kubectl` on any Kubernetes
cluster; the OpenShift-only ones are marked **(OCP)**. `<...>` = to replace.

My shell functions for deeper audits (failing pods, node images, egress, etcd, terminating namespaces...):
[Useful Commands](/guides/kubernetes/commands/).

## Login and Context

```bash
oc login https://api.<cluster>:6443 -u <user>      # (OCP) or --token=<token> (copy it from the console: "Copy login command")
oc whoami; oc whoami --show-server; oc whoami --show-console
oc config get-contexts                             # clusters/users known in ~/.kube/config
oc config use-context <context>
oc project <project>                               # (OCP) switch project (= kubectl config set-context --current --namespace)
oc projects                                        # (OCP) projects I can see
```

## Projects and Objects

```bash
oc new-project <project>                           # (OCP) = namespace + default rights
oc get all -n <project>                            # pods, services, deployments, replicasets, routes...
oc get pods -A -o wide                             # every namespace, with node and IP
oc get pods --field-selector=status.phase!=Running -A   # what is not running
oc describe pod <pod>                              # details + Events at the bottom: read them first
oc get events -n <project> --sort-by=.lastTimestamp
oc api-resources | grep -i <word>                  # every object type, short names, API group
oc explain deployment.spec.strategy                # documentation of a field
oc delete pod <pod>                                # a Deployment/StatefulSet recreates it
```

## Pods: Logs, Shell, Debug

```bash
oc logs <pod>                                      # -c <container> if several, -f to follow
oc logs <pod> --previous                           # logs of the crashed container (CrashLoopBackOff)
oc logs deploy/<deployment> --all-containers --since=1h
oc rsh <pod>                                       # (OCP) shell in the pod
oc exec <pod> -- <command>                         # one command
oc debug deploy/<deployment>                       # (OCP) copy of the pod with a shell instead of its command
oc debug deploy/<deployment> --as-root             # (OCP) same, as root (if the SCC allows it)
oc cp <pod>:/path/file ./file                      # copy out (needs tar in the image)
oc port-forward svc/<service> 8080:80              # localhost:8080 -> the service
oc top pods -n <project> --sort-by=memory          # live usage (metrics)
```

Pod states: `Pending` = not scheduled (resources, node selector, PVC) → `describe`, Events;
`ImagePullBackOff` = image name/registry/pull secret; `CrashLoopBackOff` = the app exits → `logs --previous`;
`CreateContainerConfigError` = missing ConfigMap/Secret key.

## Deployments and Rollouts

```bash
oc get deploy,sts,ds -n <project>
oc scale deploy/<deployment> --replicas=3
oc set image deploy/<deployment> <container>=<image>:<tag>
oc set env deploy/<deployment> KEY=value           # list: oc set env deploy/<deployment> --list
oc set resources deploy/<deployment> --requests=cpu=100m,memory=256Mi --limits=memory=512Mi
oc rollout status deploy/<deployment>
oc rollout history deploy/<deployment>
oc rollout undo deploy/<deployment>                # back to the previous version
oc rollout restart deploy/<deployment>             # restart every pod, one by one
oc autoscale deploy/<deployment> --min=2 --max=5 --cpu-percent=80
```

## Network: Services, Routes

```bash
oc get svc,endpoints -n <project>                  # no endpoints = the selector matches no ready pod
oc expose svc/<service>                            # (OCP) create a Route http://<service>-<project>.apps.<cluster>
oc create route edge --service=<service> --hostname=<host>   # (OCP) HTTPS, TLS ends at the router
oc get routes -n <project>
oc get networkpolicy -n <project>
oc run tmp --rm -it --image=registry.access.redhat.com/ubi9/ubi -- curl -sv http://<service>.<project>.svc:8080
```

## Storage

```bash
oc get pvc -n <project>                            # Bound / Pending
oc get pv                                          # cluster-wide, with the claim and the reclaim policy
oc get storageclass                                # (default) = used when the PVC names none
oc describe pvc <pvc>                              # Pending: why (no StorageClass, no capacity, zone)
oc set volume deploy/<deployment> --add --name=data -t pvc --claim-name=<pvc> --claim-size=10Gi -m /data   # (OCP)
```

## Configuration and Secrets

```bash
oc create configmap <name> --from-file=app.conf --from-literal=KEY=value
oc create secret generic <name> --from-literal=password='S3cr3t'
oc create secret docker-registry <name> --docker-server=<registry> --docker-username=<u> --docker-password=<p>
oc secrets link default <pull_secret> --for=pull   # (OCP) use it to pull images
oc extract secret/<name> --to=-                    # (OCP) print a secret decoded
oc get secret <name> -o jsonpath='{.data.password}' | base64 -d
oc set env deploy/<deployment> --from=secret/<name>
```

## Rights (RBAC, SCC)

```bash
oc auth can-i create pods -n <project>             # can I...?  (--as=<user> to check someone else)
oc auth can-i --list -n <project>
oc adm policy add-role-to-user edit <user> -n <project>      # roles: view, edit, admin
oc adm policy add-role-to-group view <group> -n <project>
oc get rolebindings -n <project> -o wide
oc create sa <service_account>
oc get scc                                         # (OCP) Security Context Constraints
oc adm policy add-scc-to-user anyuid -z <service_account> -n <project>   # (OCP) run as any UID: only if really needed
oc get pod <pod> -o jsonpath='{.metadata.annotations.openshift\.io/scc}'  # (OCP) which SCC a pod got
```

## Nodes

```bash
oc get nodes -o wide                               # roles, version, IP, OS
oc adm top nodes
oc describe node <node> | grep -A 8 "Allocated resources"
oc adm cordon <node>                               # no new pods
oc adm drain <node> --ignore-daemonsets --delete-emptydir-data   # move the pods away (maintenance)
oc adm uncordon <node>
oc debug node/<node>                               # (OCP) shell on the node, then: chroot /host
oc adm node-logs <node> -u kubelet                 # (OCP) kubelet logs (-u crio for the runtime)
```

## Cluster Health and Upgrades

```bash
oc get clusterversion                              # (OCP) version, upgrade in progress?
oc get co                                          # (OCP) cluster operators: all Available=True, Degraded=False
oc get mcp                                         # (OCP) machine config pools: UPDATED / DEGRADED
oc adm upgrade                                     # (OCP) available updates
oc get csr | grep Pending                          # certificate requests waiting (new nodes)
oc adm certificate approve <csr>
oc adm must-gather                                 # (OCP) full diagnostic archive for Red Hat support
oc adm inspect co/<operator>                       # (OCP) smaller: one operator
```

## Builds and Images

```bash
oc new-app <git_url>                               # (OCP) build from source (S2I) + deployment + service
oc new-app --image=<image>                         # (OCP) from an image
oc start-build <buildconfig> --follow              # (OCP)
oc get is -n <project>                             # (OCP) image streams
oc tag <project>/<is>:<tag> <project>/<is>:prod    # (OCP) promote an image
oc image info <image>                              # (OCP) layers, digest, architecture
```

## Output Tricks

```bash
oc get pods -o yaml                                # full object (-o json)
oc get pods -o name                                # pod/<name>, good for loops
oc get pods -o custom-columns=NAME:.metadata.name,NODE:.spec.nodeName,STATUS:.status.phase
oc get pods -o jsonpath='{range .items[*]}{.metadata.name}{"\t"}{.status.podIP}{"\n"}{end}'
oc get pods -l app=<label> -w                      # -l = label selector, -w = watch
oc get deploy <deployment> -o yaml | oc neat       # clean YAML (kubectl-neat plugin), to re-apply elsewhere
oc apply -f <file.yaml> --dry-run=server           # validated by the API, not created
oc diff -f <file.yaml>                             # what apply would change
```
