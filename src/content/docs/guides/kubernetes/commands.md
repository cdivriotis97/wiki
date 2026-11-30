---
title: "OpenShift Useful Commands"
description: "My oc shell functions for deeper OpenShift audits"
sidebar:
  order: 2
---

Basic day-to-day `oc` commands: see the [oc Cheatsheet](/guides/kubernetes/oc-cheatsheet/).
This page holds my OpenShift shell functions for deeper audits.

## Storage & Volume Management

### `oc-pv-release`
Releases PVs stuck in `Released` state by clearing `spec.claimRef`.
```bash
oc-pv-release () {
    MATCH="."
    test -n "$1" && MATCH="$1"
    oc get pv -o go-template='{{range .items}}{{if eq .status.phase "Released" }}{{.metadata.name}}{{"\n"}}{{end}}{{end}}' | grep $MATCH | xargs -n1 -I{} -p oc patch pv {} -p '{"spec":{"claimRef": null}}'
}
```

---

## Cluster & Node Inspection

### `oc-get-events`
Lists all cluster events chronologically across namespaces.
```bash
oc-get-events () {
    oc get events --sort-by='.lastTimestamp' -A
}
```

### `oc-get-nodes-resources`
Shows allocated resources (CPU/Memory) for application worker nodes.
```bash
oc-get-nodes-resources () {
    oc describe node -l node-role.kubernetes.io/app | grep -A10 Allocated
}
```

### `oc-get-etcd-status`
Checks ETCD cluster health, endpoint status, and members via `crictl` across master nodes (`master-0..2`).
```bash
oc-get-etcd-status () {
    for i in 0 1 2 ; do
        timeout 10 ssh master-$i /bin/sudo /bin/bash <<'EOF'
ID=$(crictl ps | awk '/etcdctl/ {print $1}')
crictl exec $ID etcdctl member list -w table
crictl exec $ID etcdctl endpoint health --cluster
crictl exec $ID etcdctl endpoint status -w table
EOF
    done
}
```

### `oc-get-mcp-logs`
Streams live logs from the Machine Config Controller operator.
```bash
oc-get-mcp-logs () {
    oc logs -n openshift-machine-config-operator -l k8s-app=machine-config-controller -f
}
```

---

## Node Image Management

### `oc-purge-nodes-images`
Schedules an immediate job via `at` daemon on each node to prune unused images using `podman rmi -a`.
```bash
oc-purge-nodes-images () {
    oc get node --show-kind=false -o name | sed -e 's/node\///g' | while read NODE ; do 
        echo "ssh -n $NODE sudo -i podman rmi -a </dev/null" | at now
    done | bash -x
}
```

### `oc-get-nodes-images`
Inventories all local Podman images on every cluster node.
```bash
oc-get-nodes-images () {
    oc get node --show-kind=false -o name | sed -e 's/node\///g' | while read NODE; do
        ssh -n $NODE sudo -i podman images 2>&1 | awk -v NODE=$NODE '{print NODE,$0}'
    done
}
```

---

## Pod & Workload Auditing

### `oc-get-pods`
Lists all pods sorted by creation timestamp with node assignment and termination state details.
```bash
oc-get-pods () {
    oc get pods -o custom-columns=NAME:.metadata.name,NODE:.spec.nodeName,STARTED:.metadata.creationTimestamp,FINISHED:.status.containerStatuses[*].lastState.terminated.finishedAt -A | sort -k3
}
```

### `oc-get-pods-failing`
Identifies non-running/terminating pods, generates diagnostic commands (`describe`, `logs`), and prompts for force deletion of stuck pods.
```bash
oc-get-pods-failing () {
    oc get pods -A | egrep -v 'Running|Completed' | awk '{print "# ",$0}'
    oc get pods --field-selector=status.phase!=Running,spec.restartPolicy=Always -A -o custom-columns=NS:.metadata.namespace,POD:.kind,NAME:.metadata.name | awk 'NR > 1' | while read ns pod name ; do
        echo "## $ns"
        echo "oc describe -n $ns $pod/$name"
        oc get -n $ns -o json $pod/$name | jq .spec.containers[].name | xargs -n1 -I{} -r echo oc logs -n $ns $pod/$name -c {}
        echo oc delete -n $ns $pod/$name
    done
    echo "# After a cluster restart we could have phantom pods - check dates before executing:"
    oc get pods -A | egrep --color=auto 'Terminating' | while read NS POD RUBBISH ; do 
        echo -e "# $RUBBISH \n# oc delete -n $NS pod/$POD --force"
    done
}
```

### `oc-get-pods-logs`
Interactively prompts for a namespace to describe pods and dump container logs sequentially.
```bash
oc-get-pods-logs () {
    test -n "$1" && LOCALNS=$1
    test -z "$LOCALNS" && read -p "Namespace " LOCALNS
    oc get pods -n $LOCALNS -o name | xargs -n1 -I{} -r -p oc describe -n $LOCALNS {}
    oc get pods -n $LOCALNS -o name | while read POD ; do
        oc get -n $LOCALNS -o json $POD | jq .spec.containers[].name | xargs -n1 -I{} -r -p oc logs -n $LOCALNS $POD -c {}
    done
    unset LOCALNS
}
```

### `oc-get-pods-cpu` & `oc-get-pods-mem`
Audits CPU and Memory requests/limits across all namespaces.
```bash
oc-get-pods-cpu () {
    echo -e "NODE\tNAMESPACE\tPOD NAME\tCPU REQUEST\tCPU LIMIT" && oc get pods --all-namespaces -o=jsonpath='{range .items[*]}{.spec.nodeName}{"\t"}{.metadata.namespace}{"\t"}{.metadata.name}{"\t"}{.spec.containers[*].resources.requests.cpu}{"\t"}{.spec.containers[*].resources.limits.cpu}{"\n"}{end}'
}

oc-get-pods-mem () {
    echo -e "NODE\tNAMESPACE\tPOD NAME\tMEMORY REQUESTS\tMEMORY LIMITS" && oc get pods --all-namespaces -o=jsonpath='{range .items[*]}{.spec.nodeName}{"\t"}{.metadata.namespace}{"\t"}{.metadata.name}{"\t"}{.spec.containers[*].resources.requests.memory}{"\t"}{.spec.containers[*].resources.limits.memory}{"\n"}{end}'
}
```

---

## Network & Egress Routing

### `oc-get-net-details` / `oc-bel-get-egresses`
Displays host subnet egresses, netnamespace egress IPs, OVN egress IPs mapped to namespace labels, and NodePort configurations.
```bash
oc-get-net-details () {
    oc get netnamespace >/dev/null 2>&1 && {
        printf "\n# Currently defined EGRESSES / per node\n"
        oc get hostsubnets -o go-template='{{range .items}}{{ if .egressIPs}}#### {{.metadata.name}}  {{.egressIPs}}{{"\n"}}{{end}}{{end}}' | grep -v "no value"
        printf "\n# Currently consumed EGRESSES / per namespace\n"
        oc get netnamespace -o go-template='{{range .items}}{{ if .egressIPs}}#### {{.metadata.name}}  {{.egressIPs}}{{"\n"}}{{end}}{{end}}' | grep -v "no value"
        echo ""
    } | perl -MSocket -ape 's/[\]\[]//g;s/(\d+.\d+.\d+.\d+)/"\n$1 (".gethostbyaddr(inet_aton($1), AF_INET).")"/ge'

    oc get egressips.k8s.ovn.org >/dev/null 2>&1 && {
        printf "\n# Currently defined EGRESSES\n"
        TMPDIR=$(mktemp -d)
        oc get egressips.k8s.ovn.org -o json | jq -r '.items[] | "\(.metadata.name)  \(.spec.egressIPs)"' | xargs -n2 printf "%-20s %s\n" | sort > $TMPDIR/declared
        oc get ns -l *.egress -o json | jq -r '.items[] | .metadata.labels."*.egress" , .metadata.name' | xargs -n2 printf "%-20s %s\n" | sort > $TMPDIR/consummed
        join -a1 -j1 $TMPDIR/declared $TMPDIR/consummed | awk '{ printf "%-20s  %-40s %s\n",$1,$2,$3}'
    }

    printf "\n# Currently defined NODEPORT / per namespace\n"
    oc get ns -l nodeports -L nodeports
}

oc-bel-get-egresses () {
    oc-get-net-details
}
```

---

## Resource Inventory & Cleanup

### `oc-get-hidden-resources`
Scans all namespaced API resources and lists active instances.
```bash
oc-get-hidden-resources () {
    oc api-resources --namespaced=true | awk 'NR>1 { print $1}' | xargs -n1 -r oc get --ignore-not-found --show-kind
}
```

### `oc-get-objects`
Scans all API resources, sorts them by creation date, filters out noisy high-churn resources, and outputs the 200 most recent objects.
```bash
oc-get-objects () {
    printf "Takes a minute or two .. "
    MYFILE=$(mktemp)
    oc api-resources --verbs=list -o name | xargs -n1 -I{} oc get {} -A --no-headers=true -o=custom-columns=KIND:.kind,NAME:.metadata.name,TS:.metadata.creationTimestamp 2>/dev/null | sort -k3 | tee $MYFILE | awk '$1 !~ /PodMetrics|Event|Pod|Job|NodeMetrics|ComponentStatus|ReplicaSet|OAuthAccessToken|Status/' | tail -200 | tee ${MYFILE}.last | column -t
    echo "# Results saved to: ${MYFILE}.last"
}
```

### `oc-clean-terminating-namespaces`
Deletes remaining namespaced resources and patches finalizers to force-remove stuck `Terminating` namespaces.
```bash
oc-clean-terminating-namespaces () {
    oc get ns --field-selector=status.phase==Terminating -o custom-columns=NAME:.metadata.name | awk 'NR > 1' | while read NS ; do
        echo "# NS=$NS is not terminated"
        oc api-resources --verbs=list --namespaced -o name | xargs -n 1 oc get --show-kind --ignore-not-found -n $NS -o name | xargs -n1 printf "# NS=%s %s\n" $NS
        oc api-resources --verbs=list --namespaced -o name | xargs -n 1 oc get --show-kind --ignore-not-found -n $NS -o name | xargs -n1 -r -p timeout 60 oc delete -n $NS
        echo "# Press Ctrl+C quickly to prevent finalizer removal for $NS"
        sleep 20
        oc api-resources --verbs=list --namespaced -o name | xargs -n 1 oc get --show-kind --ignore-not-found -n $NS -o name | xargs -n1 -I{} -r -p oc patch {} -n $NS -p '{"metadata":{"finalizers":[]}}' --type=merge
    done
}
```

### `_oc-clean-must-gather`
Deletes temporary namespaces created by `oc adm must-gather`.
```bash
_oc-clean-must-gather() {
    oc get ns -o go-template='{{range .items}}{{if eq (index .metadata.annotations "oc.openshift.io/command") "oc adm must-gather" }}{{.metadata.name}}{{"\n"}}{{end}}{{end}}' | xargs -n1 -r -t -p oc delete ns
}
```

---

## Recommended Additional Utilities

### `oc-get-restarting-pods`
Finds pods with high restart counts across the cluster.
```bash
oc-get-restarting-pods () {
    oc get pods -A --sort-by='.status.containerStatuses[0].restartCount' -o custom-columns=NAMESPACE:.metadata.namespace,NAME:.metadata.name,RESTARTS:.status.containerStatuses[0].restartCount | tail -n 25
}
```

### `oc-debug-node`
Quick shortcut to start an interactive debug pod on a target node running host binaries.
```bash
oc-debug-node () {
    test -z "$1" && { echo "Usage: oc-debug-node <node-name>"; return 1; }
    oc debug node/"$1" -- chroot /host
}
```

### `oc-check-certs`
Audits ClusterOperator API and ingress certificates for upcoming expiration.
```bash
oc-check-certs () {
    oc get secrets -A -o jsonpath='{range .items[?(@.type=="kubernetes.io/tls")]}{.metadata.namespace}{"\t"}{.metadata.name}{"\t"}{.data.tls\.crt}{"\n"}{end}' | while read ns name cert; do
        [ -n "$cert" ] && echo "$cert" | base64 -d | openssl x509 -noout -enddate -subject 2>/dev/null | awk -v ns=$ns -v name=$name '{print ns"/"name, $0}'
    done
}
```
