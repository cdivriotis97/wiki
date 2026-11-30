---
title: "Postfix Setup (Direct Send Mode) & Email Deliverability"
description: "Postfix sending its own mail from a VPS: SPF, DKIM, DMARC, PTR and checks"
sidebar:
  order: 2
---

## Scope

Postfix on a VPS that sends its own mail directly (no third-party SMTP relay): transactional emails
(verification codes, notifications), root's system mail (cron, apt, fail2ban) and backup reports.
Targets: **SPF, DKIM and DMARC all `PASS`** in Gmail, and 10/10 on Mail-tester.

How the pieces fit:

```text
app / cron / backup script
   └─> sendmail (local postfix, listens on localhost only)
         ├─ /etc/aliases        root -> your real address
         ├─ canonical/generic   root@vps-xxxx... -> contact@yourdomain.com
         ├─ OpenDKIM milter     adds the DKIM-Signature header
         └─> recipient's MX, port 25 (direct send)
               checks: PTR/HELO, SPF (IP allowed?), DKIM (signature valid?), DMARC (one of them aligned?)
```

---

## Postfix Configuration (`/etc/postfix/main.cf`)

### Main Settings

* **Mail mode**: Internet Site
* **Access**: restricted to `localhost` (prevents open relay exploitation).
* **IP Protocol**: forced IPv4 (prevents Gmail bounces when there is no IPv6 PTR/SPF).
* **Host name = PTR**: `myhostname` is the name Postfix announces (HELO). Use the **same name as the
  reverse DNS of the IP** (section 3.A).

```text
# /etc/postfix/main.cf

myhostname = vps-xxxx.vps.ovh.net        # = PTR of the VPS IP
mydomain = yourdomain.com
myorigin = $myhostname                   # NOT $mydomain: see the pitfall below
mydestination = $myhostname, vps-xxxx, localhost.$mydomain, localhost
inet_interfaces = loopback-only
smtp_address_preference = ipv4
sender_canonical_maps = hash:/etc/postfix/canonical
smtp_generic_maps = hash:/etc/postfix/generic

# DKIM Milter integration
smtpd_milters = inet:127.0.0.1:8891
non_smtpd_milters = inet:127.0.0.1:8891
milter_default_action = accept
```

:::caution[Pitfall: `myhostname = yourdomain.com`]
`mydestination` contains `$myhostname` by default. With `myhostname = yourdomain.com` (or `$mydomain` listed
in `mydestination`), Postfix thinks it **is** the mail server of `yourdomain.com`: a mail sent from the VPS to
`contact@yourdomain.com` is delivered **locally** (or bounced: "unknown user") and never reaches your real
mailbox (OVH MX, Google Workspace...). Keep your domain **out** of `mydestination` when its mailboxes are hosted
elsewhere.

Check: `postconf myhostname mydestination`
:::

:::caution[Pitfall: `myorigin = $mydomain` once the domain is out of `mydestination`]
`myorigin` is appended to bare names: with `$mydomain`, a mail to `root` becomes `root@yourdomain.com`, which is
no longer local, so `/etc/aliases` is skipped and the mail goes to your real MX (`550 5.1.1 User unknown`).
Use `myorigin = $myhostname`: `root` becomes `root@vps-xxxx.vps.ovh.net`, local, so the alias applies. The
`From` of outgoing mail is still `contact@yourdomain.com` thanks to the canonical/generic maps below.

And make sure `contact@yourdomain.com` **exists** (a mailbox or a redirect): bounces and DMARC reports go there.
:::

### Fixing the Sender Address (`/etc/postfix/canonical` and `/etc/postfix/generic`)

By default, Postfix uses the VPS internal hostname (e.g., `root@vps-1234.vps.ovh.net`). Map local addresses to
the main domain, so that the `From` is in your domain (needed for DMARC alignment):

```text
# /etc/postfix/canonical (also used for bare local names)
root          contact@yourdomain.com
user          contact@yourdomain.com

# /etc/postfix/generic
root@vps-xxxx.vps.ovh.net        contact@yourdomain.com
user@vps-xxxx.vps.ovh.net        contact@yourdomain.com
@vps-xxxx.vps.ovh.net            contact@yourdomain.com
```

*Apply the maps:*

```bash
sudo postmap /etc/postfix/canonical /etc/postfix/generic
sudo systemctl reload postfix
```

### Receiving Root's Mail (`/etc/aliases`)

Without an alias, everything cron, apt or fail2ban sends to `root` piles up in `/var/mail/root` and nobody reads
it. Forward it to a real address:

```text
# /etc/aliases
postmaster:    root
root:          you@gmail.com
```

```bash
sudo newaliases
echo "test" | mail -s "test for root" root     # should arrive in your inbox
```

---

## Mandatory DNS Records

### Reverse DNS (PTR)

* **Location**: VPS Provider Panel (e.g., OVH Cloud Manager > IP section).
* **Function**: Maps the server's IP address back to a name. Receivers check that it exists and matches the HELO.
* **Value**: either keep the provider's name (`vps-xxxx.vps.ovh.net`) or set your own (`mail.yourdomain.com`,
  with an A record pointing back to the IP). Then set **the same value** in `myhostname`.

```bash
dig +short -x YOUR_VPS_IP        # PTR
postconf myhostname              # must print the same name
```

### SPF (Sender Policy Framework)

* **Location**: DNS Provider (TXT record).
* **Function**: Authorizes the VPS IP address to send emails for the domain.
* **Rule**: Exactly **ONE** SPF record per domain to avoid `permerror` authentication failures.

```text
Host: @ (or leave blank)
Type: TXT
Value: v=spf1 ip4:YOUR_VPS_IP ~all
```

*(Combined with external services if applicable: `v=spf1 ip4:YOUR_VPS_IP include:mx.ovh.com ~all`)*

### DKIM (DomainKeys Identified Mail)

* **Location**: Generated via `opendkim-genkey` on the VPS, published as a TXT record.
* **Function**: Digitally signs outgoing emails to verify authenticity.

```text
Host: mail._domainkey
Type: TXT
Value: v=DKIM1; k=rsa; p=YOUR_GENERATED_PUBLIC_KEY
```

### DMARC

* **Location**: DNS Provider (TXT record).
* **Function**: Tells receivers what to do when **neither** SPF nor DKIM passes *and* matches the `From` domain.
* Start with `p=none` (reports only), move to `p=quarantine` then `p=reject` once Gmail shows `PASS` everywhere.

```text
Host: _dmarc
Type: TXT
Value: v=DMARC1; p=none; rua=mailto:contact@yourdomain.com
```

:::note
With `p=reject`, **one** aligned pass is enough. If OpenDKIM silently does not sign (section 4), mail still gets
through thanks to SPF alone, so the problem goes unnoticed... until the IP changes or a mail is forwarded. Check
both.
:::

---

## OpenDKIM Setup & Troubleshooting

### Installation & Key Generation

Keep the keys in `/etc/opendkim/keys`, owned by `opendkim`. Not in `/etc/postfix/`: Postfix's startup check
warns about files there that are not owned by root (`warning: not owned by root: /etc/postfix/./dkim`).

```bash
sudo apt install opendkim opendkim-tools
sudo install -d -o opendkim -g opendkim -m 700 /etc/opendkim/keys
sudo opendkim-genkey -s mail -d yourdomain.com -D /etc/opendkim/keys/
sudo chown opendkim:opendkim /etc/opendkim/keys/*
sudo cat /etc/opendkim/keys/mail.txt     # the TXT record to publish (section 3.C)
```

### Configuration (`/etc/opendkim.conf`)

```text
Domain                  yourdomain.com
Selector                mail
KeyFile                 /etc/opendkim/keys/mail.private
Mode                    s                   # sign only (this server receives nothing)
Canonicalization        relaxed/simple
OversignHeaders         From
Socket                  inet:8891@localhost
```

:::caution[Pitfall: OpenDKIM running, nothing signed]
Without `Domain` + `Selector` + `KeyFile`, OpenDKIM starts fine, listens on 8891, Postfix passes it every mail...
and it signs **nothing**, with no error. `systemctl status opendkim` is green, the DNS record is there: the only
sign is the missing `DKIM-Signature field added` line in `/var/log/mail.log`.
:::

Check that the private key matches the DNS record:

```bash
sudo opendkim-testkey -d yourdomain.com -s mail -k /etc/opendkim/keys/mail.private -vvv
# "key OK" = good. "key not secure" only means the zone has no DNSSEC: harmless.
sudo systemctl restart opendkim && sudo systemctl reload postfix
```

On Debian/Ubuntu, `/etc/default/opendkim` must not override the socket with a different one:

```text
SOCKET="inet:8891@localhost"
```

### Troubleshooting: `Milter service inet:127.0.0.1:8891: Connection refused`

If Postfix logs report this error, OpenDKIM is either stopped or listening on a Unix socket instead of TCP `8891`.

1. **Verify service status:**
   ```bash
   sudo systemctl status opendkim
   ```
2. **Verify active listening port:**
   ```bash
   sudo ss -tulpn | grep 8891
   ```
   *Expected output:* a line showing `opendkim` bound to `127.0.0.1:8891`.
3. **Restart services after config updates:**
   ```bash
   sudo systemctl restart opendkim postfix
   ```

---

## Use Case: Backup Reports by Mail

A nightly backup job (restic, run by a systemd timer) only needs `mail` from `mailutils` to report through this
Postfix. The pattern: **a mail on every failure, plus a summary on the 1st of the month**. The monthly mail
proves the whole chain (timer + script + Postfix + DNS) still works; "failures only" stays silent forever if the
mail itself breaks.

```bash
MAIL_TO=you@gmail.com
mail_report() { mail -s "[backup] $1 ($(hostname -s))" "$MAIL_TO" || echo "mail failed"; }   # body on stdin

on_error() {
  local rc=$? line=$1
  { echo "Backup failed at line $line (exit $rc)."; echo
    journalctl -o cat --no-pager _SYSTEMD_INVOCATION_ID="$INVOCATION_ID" | tail -n 40   # this run's log
  } | mail_report "FAILED"
  exit "$rc"
}
set -Eeuo pipefail
trap 'on_error $LINENO' ERR

# ... backup ...

if [ "$(date +%d)" = 01 ]; then
  restic snapshots --compact | mail_report "OK"
fi
```

`INVOCATION_ID` is set by systemd for each run of a service: filtering the journal on it gives exactly the lines
of the run that failed.

---

## Verification Procedure

1. **Logs** while sending a test mail:
   ```bash
   echo "Testing email deliverability" | mail -s "Test Email" you@gmail.com
   tail -f /var/log/mail.log
   # expected: "DKIM-Signature field added (s=mail, d=yourdomain.com)"
   #           "status=sent (250 2.0.0 OK ...)" with relay=gmail-smtp-in.l.google.com
   mailq     # should be empty: anything listed here is stuck (deferred)
   ```
2. **Gmail**: open the mail > ⋮ > *Show original*: `SPF: PASS`, `DKIM: PASS`, `DMARC: PASS`.
   The first mails from a new server may land in spam: mark them *Not spam*.
3. **Mail-tester**: go to [Mail-tester.com](https://www.mail-tester.com/), get the temporary address, then:
   ```bash
   echo "Testing email deliverability" | mail -s "Test Email" test-xxxxxx@srv1.mail-tester.com
   ```
   Target score: **10/10**.
