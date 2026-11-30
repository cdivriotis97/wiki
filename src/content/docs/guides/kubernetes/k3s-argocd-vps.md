---
title: "k3s + Argo CD on My VPS"
description: "Moving a small personal VPS from Docker Compose to k3s, deployed with Argo CD (GitOps)."
sidebar:
  order: 10
---

My personal VPS used to run a handful of apps with Docker Compose behind nginx and certbot. I moved everything to a single-node **k3s** cluster, deployed with **Argo CD**. The goal was mostly to learn Kubernetes and GitOps outside of OpenShift, on something I am allowed to break.

## Architecture

![k3s architecture on my VPS](../../../../assets/k3s-vps-architecture.svg)

- **k3s**: same Kubernetes API as any other distribution, but the control plane needs about 500 MB of RAM. On a VPS with 8 GB, where Immich takes a good share, that matters.
- **Traefik** (bundled with k3s) is the only web server. It binds ports 80/443 directly (`hostPort`), gets Let's Encrypt certificates on its own, and routes by `Ingress` host. No nginx, no certbot, no cert-manager.
- **Argo CD** watches a Git repo and applies it. It is not exposed to the Internet: I reach the UI through an SSH tunnel and `kubectl port-forward`.
- **Storage** is `local-path`: plain folders on the disk. The StorageClass uses `reclaimPolicy: Retain` and the PVCs carry `argocd.argoproj.io/sync-options: Prune=false`, so neither a deleted PVC nor Argo CD can wipe data.
- Only 80, 443 and SSH are open. The Kubernetes API is not reachable from outside.

## Two Repos

| Repo | Describes | Applied by |
|---|---|---|
| `k3s` | The server: k3s config, Traefik settings, AppArmor profile, backups | me, `sudo bash scripts/…` |
| `argocd` | What runs **inside** the cluster | Argo CD, every 3 minutes |

```
argocd/
├── bootstrap/hub.yaml   # the only object applied by hand: the "App of Apps"
├── apps/                # 1 file = 1 Argo CD Application
├── platform/            # Argo CD Helm values, StorageClass
└── workloads/<app>/     # Kustomize: namespace, deployment, service, ingress, pvc
```

Argo CD was installed once with `helm install`, then an `argocd` Application took over the same chart: **Argo CD manages itself**, and upgrading it is a commit. Every Application uses `selfHeal` and `prune`, so a manual `kubectl edit` is reverted within minutes. To change the cluster, change Git.

**Renovate** opens a PR when an image or chart has a new version. Nothing is merged automatically: I read the release notes and merge, then Argo CD deploys. This wiki works the same way: a push builds an image on GitHub Actions (`ghcr.io/…/wiki:sha-<commit>`), and I bump the tag in the `argocd` repo.

## Migration, Step by Step

1. **Install k3s** with `servicelb` disabled (nginx still held 80/443) and Secret encryption on. Allow the pod and service CIDRs (`10.42.0.0/16`, `10.43.0.0/16`) in UFW, otherwise CoreDNS cannot reach the API.
2. **Install Argo CD** and apply `bootstrap/hub.yaml`. Dex and notifications disabled to save RAM.
3. **Copy the data**, never move it: `docker compose stop`, create the namespaces and PVCs, then a one-shot `busybox` pod mounts the old folder read-only and runs `cp -a`. The Docker data stays untouched, so rollback is just restarting the containers.
4. **Same versions as before**: images pinned to what Docker was running. Don't migrate and upgrade at the same time.
5. **Switch traffic** app by app: nginx first proxied to Traefik's ClusterIP; once everything was in k3s, Traefik took ports 80/443 and nginx + certbot were removed.
6. **Clean up**: archive and delete the old Docker apps, then set up nightly backups (restic: PVC files, a Postgres dump, consistent SQLite copies, and the k3s keys needed to rebuild the cluster).

## Lessons Learned

:::caution[Stop the old app last]
I stopped the Docker containers before the new path was ready: two sites were down for about an hour. Correct order: copy the data, check the new version, **then** stop the old one and switch immediately.
:::

- **AppArmor**: Pingvin Share's backend failed with `kill EACCES`. containerd's default AppArmor profile blocks signals that Docker's `docker-default` allows (Prisma stopping its own child process). Fix: point the pod at Docker's profile with `appArmorProfile: { type: Localhost, localhostProfile: docker-default }`, and install a copy of that profile from the `k3s` repo so it survives Docker's removal.
- **Helm chart keys are not always where you expect**: in the Traefik chart it is `service.spec.type`, not `service.type`. Traefik first came up as a `LoadBalancer`.
- **Ingress status**: without `ingressEndpoint.ip` set in Traefik, the Ingresses never get an address and Argo CD shows them as *Progressing* forever.
- **`local-path` deletes data by default**: switch existing PVs to `Retain` with `kubectl patch` and use a `Retain` StorageClass for new apps.
- **Pod Security**: namespaces are labelled `baseline`, not `restricted`, because some images start as root. `baseline` still forbids `privileged`, `hostPath` and `hostNetwork`.

## Coming from OpenShift

| OpenShift | k3s |
|---|---|
| `oc` | `kubectl` |
| Project | Namespace |
| Route + HAProxy router | Ingress + Traefik |
| SCC | Pod Security Admission labels |
| OpenShift GitOps | Argo CD (same software) |
| ODF / cloud StorageClass | `local-path` (a folder, no replication) |
