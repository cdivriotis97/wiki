---
title: "My Notes"
description: "My roadmap and the software I used and liked along the way"
sidebar:
  order: 2
---

## Current Roadmap

* GitHub to [Codeberg](https://codeberg.org/) migration
* Full Proxmox automation via Terraform & Ansible
* Implementing Monitoring as Code (MaC) with Zabbix

## Apps That I Love

Software I used and liked along the way, mostly open source.

### Network

* [NetBox](https://github.com/netbox-community/netbox): source of truth for the network (DCIM, IPAM, cabling)
* [phpIPAM](https://phpipam.net/): simple IP address management
* [Routinator](https://github.com/NLnetLabs/routinator): RPKI relying party, validates BGP route origins
* [Fort Validator](https://fortproject.net/en/validator): another RPKI validator
* [FreeRADIUS](https://github.com/FreeRADIUS/freeradius-server): RADIUS for network devices, Wi-Fi and VPN authentication
* [PowerDNS](https://github.com/PowerDNS/pdns): authoritative DNS with an API, plus a recursor
* [Unbound](https://github.com/NLnetLabs/unbound): validating, caching DNS resolver
* [Oxidized](https://github.com/ytti/oxidized): backs up network device configurations into Git
* [HAProxy](https://www.haproxy.org/) and [keepalived](https://www.keepalived.org/): load balancing and VIPs with VRRP
* [OPNsense](https://opnsense.org/): open source firewall
* [WireGuard](https://www.wireguard.com/) and [Headscale](https://github.com/juanfont/headscale): simple VPN, self-hosted Tailscale control server
* [Wireshark](https://www.wireshark.org/), [mtr](https://github.com/traviscross/mtr), [iperf3](https://github.com/esnet/iperf), [Nmap](https://nmap.org/): capture, path, bandwidth, scan

### Systems

* [Proxmox VE](https://www.proxmox.com/en/proxmox-virtual-environment): virtualization (KVM + LXC)
* [Pulp](https://pulpproject.org/): mirrors and versions RPM, DEB and container repositories
* [Foreman](https://theforeman.org/): provisioning and lifecycle of servers
* [Cockpit](https://cockpit-project.org/): web console for a Linux server
* [Podman](https://podman.io/) and [Fedora CoreOS](https://fedoraproject.org/coreos/): daemonless containers, immutable OS
* [Traefik](https://traefik.io/traefik): reverse proxy with automatic certificates
* [Dashy](https://dashy.to) and [Homepage](https://gethomepage.dev/): dashboards for self-hosted services
* [Password Pusher](https://github.com/pglombardo/PasswordPusher): share a password through an expiring link
* [Lufi](https://github.com/ldidry/lufi): encrypted, expiring file sharing
* [Passbolt](https://www.passbolt.com/) and [Vaultwarden](https://github.com/dani-garcia/vaultwarden): team and personal password managers
* [Keycloak](https://www.keycloak.org/) and [authentik](https://goauthentik.io/): SSO (OIDC, SAML)
* [FreeIPA](https://www.freeipa.org/): LDAP + Kerberos + DNS + CA for Linux
* [step-ca](https://smallstep.com/docs/step-ca/): private ACME certificate authority
* [Immich](https://immich.app/): self-hosted photos
* [Syncthing](https://syncthing.net/): file sync without a cloud
* [Paperless-ngx](https://docs.paperless-ngx.com/) and [Stirling-PDF](https://github.com/Stirling-Tools/Stirling-PDF): scanned documents with OCR, PDF toolbox

### Documentation

* [DokuWiki](https://www.dokuwiki.org/dokuwiki): wiki without a database
* [MkDocs Material](https://squidfunk.github.io/mkdocs-material/): Markdown documentation sites
* [Starlight](https://starlight.astro.build/): what this wiki runs on
* [Obsidian](https://obsidian.md/): Markdown notes, local first
* [Excalidraw](https://excalidraw.com/) and [draw.io](https://www.drawio.com/): diagrams

### Automation

* [Ansible](https://www.ansible.com/), [ansible-lint](https://github.com/ansible/ansible-lint), [Molecule](https://github.com/ansible/molecule): automation, linting, role testing
* [AWX](https://github.com/ansible/awx) and [Semaphore UI](https://semaphoreui.com/): web UI and scheduling for playbooks
* [OpenVox](https://voxpupuli.org/openvox/): community fork of Puppet
* [OpenTofu](https://opentofu.org/): open source Terraform
* [Renovate](https://github.com/renovatebot/renovate): automatic dependency and image updates by pull request
* [Forgejo](https://forgejo.org/): self-hosted Git forge (what Codeberg runs)

### Kubernetes

* [k3s](https://k3s.io/): lightweight Kubernetes, perfect for a single VPS
* [Argo CD](https://argo-cd.readthedocs.io/): GitOps deployments
* [Cilium](https://cilium.io/): eBPF networking, network policies and observability (Hubble)
* [cert-manager](https://cert-manager.io/): certificates (Let's Encrypt, internal CA) as Kubernetes objects
* [Sealed Secrets](https://github.com/bitnami-labs/sealed-secrets) and [External Secrets](https://external-secrets.io/): secrets in a GitOps repo
* [Kyverno](https://kyverno.io/): policies as YAML
* [Velero](https://velero.io/) and [Longhorn](https://longhorn.io/): cluster backup, replicated block storage
* [Tekton](https://tekton.dev/): CI pipelines in Kubernetes
* [k9s](https://k9scli.io/) and [Headlamp](https://headlamp.dev/): terminal and web UI for clusters

### Monitoring & Observability

* [Zabbix](https://www.zabbix.com): monitoring everything
* [LibreNMS](https://www.librenms.org/): network monitoring by SNMP, auto discovery
* [Prometheus](https://prometheus.io/) and [Grafana](https://grafana.com/): metrics and dashboards
* [Loki](https://grafana.com/oss/loki/): logs, the Prometheus way
* [ELK](https://www.elastic.co/elasticsearch) and [Graylog](https://graylog.org/): log management
* [InfluxDB](https://www.influxdata.com/): time series database
* [Uptime Kuma](https://github.com/louislam/uptime-kuma): simple uptime checks and status pages
* [Healthchecks.io](https://healthchecks.io/): alerts when a cron job does not run
* [ntfy](https://ntfy.sh/): push notifications from a `curl`
* [GoatCounter](https://www.goatcounter.com/): privacy-friendly web analytics (used on this wiki)

### Security

* [CrowdSec](https://www.crowdsec.net/) and [fail2ban](https://github.com/fail2ban/fail2ban): block abusive IPs
* [Lynis](https://cisofy.com/lynis/) and [OpenSCAP](https://www.open-scap.org/): hardening audits, compliance profiles
* [Trivy](https://trivy.dev/): vulnerability scanner for images, repos and clusters
* [SOPS](https://github.com/getsops/sops): encrypted secrets in Git

### Backup

* [restic](https://restic.net/) and [BorgBackup](https://www.borgbackup.org/): deduplicated, encrypted backups
* [Proxmox Backup Server](https://www.proxmox.com/en/proxmox-backup-server): incremental backups of VMs and containers

### Tools

* [WindTerm](https://github.com/kingToolbox/WindTerm): SSH/terminal client
* [tmux](https://github.com/tmux/tmux): terminal multiplexer
* [fzf](https://github.com/junegunn/fzf), [ripgrep](https://github.com/BurntSushi/ripgrep), [bat](https://github.com/sharkdp/bat): fuzzy finder, fast grep, better cat
* [jq](https://jqlang.org/) and [yq](https://github.com/mikefarah/yq): JSON and YAML on the command line
* [ShellCheck](https://www.shellcheck.net/): linter for shell scripts
* [Shutter](https://shutter-project.org/): screenshots
* [Thunderbird](https://www.thunderbird.net/): email client

### Email

* [Grommunio](https://grommunio.com): Exchange-compatible groupware
* [Postfix](https://www.postfix.org/) and [OpenDKIM](http://www.opendkim.org/): sending mail from a server (see [Postfix](/guides/database/postfix/))
* [mail-tester](https://www.mail-tester.com/): checks SPF, DKIM, DMARC and spam score
