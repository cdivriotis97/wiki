---
title: "Let's Encrypt with Nginx"
description: "Free TLS certificates for Nginx with Certbot, renewal and rate limits"
sidebar:
  order: 15
---

This guide explains how to secure an Nginx web server with free TLS certificates provided by **Let's Encrypt** using the **Certbot** client.

## Overview of Let's Encrypt

Let's Encrypt is a free, automated, and open Certificate Authority (CA). The most common way to obtain a certificate is via the **HTTP-01 challenge**, where Let's Encrypt verifies domain ownership by accessing a specific file on your server via Port 80.

Certificates are valid for **90 days** today. Following the CA/Browser Forum rules, this drops to **64 days on February 10, 2027** and to **45 days on February 16, 2028**: renewal must be automated, never done by hand.

---

## Installation and Setup

### Install Certbot

You need the Certbot client and the Nginx plugin.

```bash
# Debian / Ubuntu
sudo apt update
sudo apt install certbot python3-certbot-nginx

# RHEL, Rocky, Alma, Oracle Linux: Certbot comes from EPEL
sudo dnf install epel-release        # on RHEL itself: sudo dnf install https://dl.fedoraproject.org/pub/epel/epel-release-latest-$(rpm -E %rhel).noarch.rpm
sudo dnf install certbot python3-certbot-nginx
```

### Configure Nginx

Ensure your Nginx server block (`/etc/nginx/sites-available/default` on Debian, `/etc/nginx/conf.d/<site>.conf` on RHEL) has the correct `server_name` defined:

```nginx
server {
    listen 80;
    server_name example.com www.example.com;
}
```

### Obtain the Certificate

Let Certbot fetch the certificate and update your Nginx configuration:

```bash
sudo certbot --nginx -d example.com -d www.example.com
```

Or only fetch the certificate and keep your Nginx files untouched (see the manual configuration below):

```bash
sudo certbot certonly --nginx -d example.com -d www.example.com
```

* **--nginx**: Use the Nginx plugin for authentication (and installation, without `certonly`).
* **-d**: Specifies the domain names you want to secure.

---

## Understanding Rate Limits

There is often a misunderstanding regarding Let's Encrypt limits. It is **not** limited to 5 certificates total. Here are the main limits:

| Limit Type | Threshold | Description |
| --- | --- | --- |
| **Certificates per Registered Domain** | 50 every 7 days | All certificates issued under a registered domain (e.g., everything under example.com). |
| **Certificates per Exact Set of Names** | 5 every 7 days | Re-issuing a certificate for the exact same list of hostnames. |
| **Authorization Failures** | 5 per hour | Failed validations for one hostname, per account. |
| **New Orders per Account** | 300 every 3 hours | Every certificate request is an order. |

Limits refill gradually (token bucket): no need to wait for a full week. Renewals almost never hit them.

:::tip
If you are testing your configuration, use the `--staging` flag (or `--dry-run`) to avoid hitting these limits during troubleshooting.
:::

---

## Manual Nginx Configuration (Optional)

If you prefer not to let Certbot modify your files (like me, it's the most preferable way I think), use the following template for a secure TLS server block:

```nginx
server {
    listen 443 ssl;
    http2 on;                        # Nginx 1.25.1+ (older: "listen 443 ssl http2;")
    server_name example.com;

    # Certificate paths
    ssl_certificate /etc/letsencrypt/live/example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/example.com/privkey.pem;

    # Security enhancements
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_prefer_server_ciphers on;
    add_header Strict-Transport-Security "max-age=31536000" always;

    location / {
        # Your application configuration
    }
}

# Redirect HTTP to HTTPS
server {
    listen 80;
    server_name example.com;
    return 301 https://$host$request_uri;
}
```

With `certonly`, Nginx must be reloaded to pick up a renewed certificate:

```bash
# Scripts in this folder run after every successful renewal
sudo tee /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh <<'HOOK'
#!/bin/sh
systemctl reload nginx
HOOK
sudo chmod +x /etc/letsencrypt/renewal-hooks/deploy/reload-nginx.sh
```

---

## Maintenance and Renewal

Certbot renews a certificate when it gets close to expiry, from a systemd timer:

```bash
systemctl list-timers 'certbot*'                 # Debian: certbot.timer, enabled by the package
sudo systemctl enable --now certbot-renew.timer  # RHEL/EPEL: not enabled by default
```

Let's Encrypt no longer sends expiration emails (since June 2025): monitor the certificate yourself,
for example with a Zabbix web scenario or an Uptime Kuma check on the expiry date.

### Test Renewal

Verify that the renewal process works correctly:

```bash
sudo certbot renew --dry-run
```

### List Certificates

To see all certificates managed by Certbot and their expiration dates:

```bash
sudo certbot certificates
```

:::note[Security Note]
Always ensure Port 80 remains open even after switching to HTTPS. Let's Encrypt requires it to perform the automated renewal challenges.
:::
