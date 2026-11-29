---
title: "Postfix Setup (Direct Send Mode) & Email Deliverability"
---

## 1. Scope

Postfix configuration on a VPS to send transactional emails (verification codes, notifications) directly without a third-party SMTP relay, targeting a 10/10 deliverability score on Mail-tester.

---

## 2. Postfix Configuration (`/etc/postfix/main.cf`)

### Main Settings

* **Mail mode**: Internet Site
* **Access**: Restricted to `localhost` (prevents open relay exploitation).
* **IP Protocol**: Forced IPv4 (prevents Gmail bounces due to missing IPv6 SPF records).

```text
# /etc/postfix/main.cf

myhostname = yourdomain.com
mydomain = yourdomain.com
myorigin = $mydomain
inet_interfaces = loopback-only
smtp_address_preference = ipv4
smtp_generic_maps = hash:/etc/postfix/generic

# DKIM Milter integration
smtpd_milters = inet:127.0.0.1:8891
non_smtpd_milters = inet:127.0.0.1:8891
milter_default_action = accept

```

### Fixing the Sender Address (`/etc/postfix/generic`)

By default, Postfix uses the VPS internal hostname (e.g., `user@vps-1234.vps.ovh.net`). Map local addresses to the main domain:

```text
root@vps-xxxx.vps.ovh.net        contact@yourdomain.com
user@vps-xxxx.vps.ovh.net        contact@yourdomain.com
@vps-xxxx.vps.ovh.net            contact@yourdomain.com

```

*Apply the map:*

```bash
sudo postmap /etc/postfix/generic
sudo systemctl restart postfix

```

---

## 3. Mandatory DNS Records

### A. Reverse DNS (PTR)

* **Location**: VPS Provider Panel (e.g., OVH Cloud Manager > IP section).
* **Function**: Maps the server's IP address back to the domain.
* **Value**: `yourdomain.com`

### B. SPF (Sender Policy Framework)

* **Location**: DNS Provider (TXT record).
* **Function**: Authorizes the VPS IP address to send emails for the domain.
* **Rule**: Exactly **ONE** SPF record per domain to avoid `permerror` authentication failures.

```text
Host: @ (or leave blank)
Type: TXT
Value: v=spf1 ip4:YOUR_VPS_IP ~all

```

*(Combined with external services if applicable: `v=spf1 ip4:YOUR_VPS_IP include:mx.ovh.com ~all`)*

### C. DKIM (DomainKeys Identified Mail)

* **Location**: Generated via `opendkim-genkey` on the VPS, published as a TXT record.
* **Function**: Digitally signs outgoing emails to verify authenticity.

```text
Host: mail._domainkey
Type: TXT
Value: v=DKIM1; k=rsa; p=YOUR_GENERATED_PUBLIC_KEY

```

### D. DMARC

* **Location**: DNS Provider (TXT record).
* **Function**: Instructs receiving mail servers how to handle SPF or DKIM failures.

```text
Host: _dmarc
Type: TXT
Value: v=DMARC1; p=none; rua=mailto:contact@yourdomain.com

```

---

## 4. OpenDKIM Setup & Troubleshooting

### Installation & Key Generation

```bash
sudo apt install opendkim opendkim-tools
sudo mkdir -p /etc/postfix/dkim
sudo opendkim-genkey -s mail -d yourdomain.com -D /etc/postfix/dkim/
sudo chown -R opendkim:opendkim /etc/postfix/dkim

```

### Configuration (`/etc/opendkim.conf`)

Ensure OpenDKIM listens on TCP port `8891` locally:

```text
Domain                  yourdomain.com
KeyFile                 /etc/postfix/dkim/mail.private
Selector                mail
Socket                  inet:8891@localhost

```

Ensure `/etc/default/opendkim` (Debian/Ubuntu) matches:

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


*Expected output:* A line showing `opendkim` bound to `127.0.0.1:8891`.
3. **Restart services after config updates:**
```bash
sudo systemctl restart opendkim postfix

```



---

## 5. Verification Procedure

1. Access [Mail-tester.com](https://www.mail-tester.com/).
2. Retrieve the temporary test address.
3. Send a test email from the server CLI:
```bash
echo "Testing email deliverability" | mail -s "Test Email" test-xxxxxx@srv1.mail-tester.com

```


4. Confirm test score (Target: **10/10**).
