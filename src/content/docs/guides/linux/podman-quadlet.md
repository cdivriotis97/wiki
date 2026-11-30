---
title: "Podman Quadlet"
description: "Run rootless containers as systemd services with Podman Quadlet: Grafana and Uptime Kuma examples"
sidebar:
  order: 12
---

Podman Quadlet is the declarative way to run Podman containers as `systemd` services, especially in rootless mode. It replaces the deprecated `podman generate systemd` command.

## What is Quadlet?

You describe a container in a small unit file (`.container`, `.pod`, `.volume`, `.network`, `.kube`...). At boot or on `systemctl daemon-reload`, the Quadlet generator turns it into a regular `.service`, and `systemd` handles the rest: start at boot, restart on failure, logs in the journal.

| Scope | Unit files | Commands |
|---|---|---|
| Rootless (your user) | `~/.config/containers/systemd/` | `systemctl --user ...`, `journalctl --user ...` |
| Rootful (system) | `/etc/containers/systemd/` | `systemctl ...` (as root) |

The service name comes from the file name: `grafana.container` gives `grafana.service`.

## Rootless Essentials

These are the points that usually go wrong the first time:

- **Lingering**: without it, your user services stop when you log out and do not start at boot.
  ```bash
  sudo loginctl enable-linger $USER
  ```
- **File ownership**: in rootless mode, `root` in the container is your own user on the host, but any other UID (Grafana runs as `472`) maps to a sub-UID you cannot easily write to. `UserNS=keep-id:uid=472,gid=472` maps the container user to *you*, so the data directory stays yours.
- **SELinux** (Fedora/RHEL): add `:Z` to bind mounts, otherwise the container gets `Permission denied`. It is ignored on systems without SELinux.
- **No `[Install]` enable step**: generated units cannot be `systemctl enable`d. The `[Install]` section is what makes them start at boot; just `start` them once.

## Automatic Updates

`AutoUpdate=registry` labels the container so that `podman auto-update` pulls a newer image **with the same tag** and restarts the service. If the new container fails to start, Podman rolls back to the previous image.

```bash
systemctl --user enable --now podman-auto-update.timer   # daily check
podman auto-update --dry-run                              # what would be updated?
```

:::caution[Pick the tag carefully]
`AutoUpdate` follows the tag. `latest` can jump to a new major version with breaking changes. Prefer a major or minor tag (`louislam/uptime-kuma:2`, `grafana/grafana:13.3`) and bump it yourself after reading the release notes.
:::

## Example: Grafana

Ansible role: [cdivriotis97/podman-quadlet-grafana](https://github.com/cdivriotis97/podman-quadlet-grafana)

```ini
# ~/.config/containers/systemd/grafana.container
[Unit]
Description=Grafana

[Container]
Image=docker.io/grafana/grafana:13.3
ContainerName=grafana
PublishPort=3000:3000
UserNS=keep-id:uid=472,gid=472
Volume=%h/data/grafana:/var/lib/grafana:Z
Environment=TZ=Europe/Luxembourg
# Optional: admin password from a Podman secret instead of plain text
Secret=grafana-admin-password,type=env,target=GF_SECURITY_ADMIN_PASSWORD
AutoUpdate=registry

[Service]
Restart=on-failure
TimeoutStartSec=300

[Install]
WantedBy=default.target
```

The secret is created once, and never ends up in a file:

```bash
read -rs PASS && printf '%s' "$PASS" | podman secret create grafana-admin-password -
```

## Example: Uptime Kuma

Ansible role: [cdivriotis97/podman-quadlet-uptime-kuma](https://github.com/cdivriotis97/podman-quadlet-uptime-kuma)

```ini
# ~/.config/containers/systemd/uptime-kuma.container
[Unit]
Description=Uptime Kuma

[Container]
Image=docker.io/louislam/uptime-kuma:2
ContainerName=uptime-kuma
PublishPort=3001:3001
Volume=%h/data/uptime-kuma:/app/data:Z
Environment=TZ=Europe/Luxembourg
AutoUpdate=registry

[Service]
Restart=on-failure
TimeoutStartSec=300

[Install]
WantedBy=default.target
```

Uptime Kuma runs as root in the image, which is your user on the host in rootless mode: no `UserNS` needed.

## Deployment Steps

```bash
mkdir -p ~/.config/containers/systemd ~/data/grafana
cp grafana.container ~/.config/containers/systemd/
systemctl --user daemon-reload          # Quadlet generates grafana.service
systemctl --user start grafana          # pulls the image on first start
systemctl --user status grafana
journalctl --user -u grafana -f
```

The Ansible roles above do all of this (plus lingering, the auto-update timer and the firewalld port):

```bash
ansible-galaxy collection install -r requirements.yml
ansible-playbook grafana.yaml --ask-become-pass
```

:::tip[Debugging a unit]
If the service does not exist after `daemon-reload`, the unit file has an error. Show what Quadlet generates, with its errors:

```bash
/usr/libexec/podman/quadlet -dryrun -user
```
:::
