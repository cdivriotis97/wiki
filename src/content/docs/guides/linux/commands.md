---
title: "Useful Commands"
description: "Day-to-day Linux administration commands (RHEL and Debian families)"
sidebar:
  order: 1
---

Day-to-day Linux administration commands (RHEL/Rocky/Alma and Debian/Ubuntu). `<...>` = to replace.

## Disk Space

```bash
df -hT                          # filesystems: size, used, type
df -i                           # inodes (a disk can be "full" with free space left)
du -h --max-depth=1 . | sort -h # size of each subdirectory of the current directory
du -xhs /* 2>/dev/null | sort -rh | head   # biggest top-level directories (-x: stay on this filesystem)
du -Sh . | sort -rh | head      # biggest directories, without their subdirectories
find / -xdev -type f -size +500M -exec ls -lh {} + 2>/dev/null   # files over 500 MB
lsof +L1                        # deleted files still held open (space not freed until the process restarts)
```

## Disks, LVM and Resizing

```bash
lsblk -f                        # disks, partitions, LVM, filesystems, mount points
pvs; vgs; lvs                   # LVM summary (VFree = free space in the VG)
```

Grow a filesystem after a VMware/SAN disk resize:

```bash
echo 1 > /sys/block/sda/device/rescan       # the kernel sees the new disk size
growpart /dev/sda 3                         # grow partition 3 (cloud-utils-growpart); skip if the PV is the whole disk
pvresize /dev/sda3
lvextend -r -l +100%FREE /dev/<vg>/<lv>     # -r grows the filesystem too (xfs or ext4)
```

New disk without reboot: `for h in /sys/class/scsi_host/host*/scan; do echo "- - -" > "$h"; done`.
[`resize.sh`](/guides/linux/scripts/#resizesh) does the whole sequence for every PV.

## Files

```bash
grep -rn 'word' .               # search a word in every file under the current directory
grep -rIl 'word' /etc           # only the file names, skip binary files
find . -type d                  # directories only
find . -type f -empty           # empty files
find / -iname '*foo*.txt' 2>/dev/null       # a file from an approximate name
find . -name '*.txt' -exec grep -Hi 'content' {} +   # files containing a word
find . -mtime -1                # modified in the last 24 h
tac <file>                      # print a file last line first
tail -f <file>                  # follow a file as it grows
```

Rename many files: the `rename` command differs between distributions.

```bash
rename .htm .html *.htm         # RHEL (util-linux): rename <from> <to> <files>
rename 's/\.htm$/.html/' *.htm  # Debian/Ubuntu (Perl rename): a regular expression
```

Archives:

```bash
tar -czvf <file>.tar.gz <dir>   # create
tar -xzvf <file>.tar.gz         # extract (-C <dir> to extract elsewhere)
tar -tzvf <file>.tar.gz         # list the content
```

Copy between machines:

```bash
scp -P <port> <user>@<host>:<remote_path> <local_path>   # download
scp -P <port> <local_path> <user>@<host>:<remote_path>   # upload
rsync -avP -e 'ssh -p <port>' <src>/ <user>@<host>:<dst>/   # resumable, only sends what changed
```

JSON / YAML: `jq . file.json` (pretty print), [`json2yaml.py` and `yaml2json.py`](/guides/linux/scripts/#json2yamlpy-and-yaml2jsonpy).

## Processes and Performance

```bash
htop                            # htop -p <pid>,<pid> to watch some processes only
ps aux --sort=-%cpu | head      # top CPU (--sort=-%mem for memory)
pstree -p <pid>                 # a process and its children
free -h                         # memory ("available" is what matters)
vmstat 2 5                      # run queue (r), swap in/out (si/so should be 0), iowait (wa)
iostat -xN --human 5            # per-device latency and %util (sysstat package)
sar -u -f /var/log/sa/sa$(date -d yesterday +%d)   # CPU of yesterday (sysstat history)
lsof -p <pid>                   # files and sockets opened by a process
strace -fp <pid> -e trace=file  # what a process is doing (files)
```

## systemd and Logs

```bash
systemctl status <unit>
systemctl list-units --failed
systemctl restart <unit>; systemctl enable --now <unit>
systemctl cat <unit>            # the unit file and its overrides
systemctl edit <unit>           # add an override (drop-in) instead of editing the vendor file
journalctl -u <unit> -f         # follow the logs of a service
journalctl -u <unit> --since "1 hour ago"
journalctl -p err -b            # errors since the last boot
journalctl -k                   # kernel messages (= dmesg)
```

Clean the journal:

```bash
journalctl --disk-usage
journalctl --vacuum-time=2d     # keep 2 days
journalctl --vacuum-size=1G     # keep 1 GB
journalctl --verify
```

Permanent limit: `SystemMaxUse=1G` in `/etc/systemd/journald.conf`, then `systemctl restart systemd-journald`.

## Network

```bash
ip -br a                        # addresses, one line per interface
ip r                            # routes
ss -tlnp                        # listening TCP ports and their process (-u for UDP)
ss -tnp state established       # open connections
nc -zv <host> <port>            # is a port reachable?
curl -vk https://<host>:<port>  # test an HTTPS service, show the TLS handshake
dig +short <name>               # DNS (dig -x <ip> for the reverse)
nmcli con show                  # NetworkManager connections
```

Capture traffic (open the file in Wireshark):

```bash
tcpdump -i any host <ip> -nn -w /tmp/capture.pcap
tcpdump -i any port 443 -nn -c 50               # 50 packets on screen
```

SSH algorithms offered by a server:

```bash
nmap --script ssh2-enum-algos -sV -p <port> <ip>
ssh -Q kex                      # what the local client supports (cipher, mac, key...)
```

## Firewall (firewalld)

```bash
firewall-cmd --list-all         # active zone: services, ports, rich rules
firewall-cmd --permanent --add-port=<port>/tcp
firewall-cmd --permanent --add-rich-rule='rule family="ipv4" source address="<ip>/32" port port="10050" protocol="tcp" accept'
firewall-cmd --reload
```

See what the firewall blocks, live:

```bash
firewall-cmd --set-log-denied=all   # log dropped packets (back to "off" afterwards)
dmesg -wT | grep -i reject          # or: journalctl -kf
```

## Certificates (OpenSSL)

```bash
openssl x509 -in <file>.pem -noout -text                    # read a certificate
openssl x509 -in <file>.pem -noout -subject -issuer -dates  # just who / by whom / validity
openssl s_client -connect <host>:443 -servername <host> </dev/null | openssl x509 -noout -dates   # remote cert
openssl verify -CAfile <ca>.pem <file>.pem                  # is it signed by this CA?
```

`.crt`/`.cer` is only an extension: the content is **PEM** (text, `-----BEGIN CERTIFICATE-----`) or **DER** (binary).
Check with `head -1 <file>`.

```bash
openssl x509 -inform DER -in <file>.cer -out <file>.pem     # DER -> PEM
openssl x509 -in <file>.pem -outform DER -out <file>.der    # PEM -> DER
openssl pkcs12 -in <file>.p12 -nokeys -out <file>.crt       # P12 -> certificate(s)
openssl pkcs12 -in <file>.p12 -nocerts -nodes -out <file>.key   # P12 -> private key (unencrypted: chmod 600!)
openssl pkcs12 -export -in <file>.crt -inkey <file>.key -out <file>.p12   # back to P12
```

Does this key match this certificate? The two hashes must be equal:

```bash
openssl x509 -in <file>.crt -noout -pubkey | openssl sha256
openssl pkey -in <file>.key -pubout | openssl sha256
```

## Packages

```bash
dnf provides '*/<file>'         # which package provides a file (apt-file search on Debian)
rpm -qf /usr/bin/<file>         # which installed package owns a file (dpkg -S on Debian)
dnf history; dnf history undo <id>
dnf install -y python3-dnf-plugin-versionlock   # RHEL 8/9 (yum-plugin-versionlock on RHEL 7)
dnf versionlock add <package>   # freeze a package version; dnf versionlock list / delete
needs-restarting -r             # does the system need a reboot after updates? (dnf-utils)
```

## Users and Security

```bash
id <user>; getent passwd <user>
getent shadow | awk -F: '$2 == "" {print $1}'   # accounts with an empty password (as root)
chage -l <user>                 # password expiry
passwd -S <user>                # account status (locked?)
faillock --user <user> --reset  # unlock after too many failed logins (RHEL 8+)
last -n 20; lastb -n 20         # last logins / failed logins
sudo -l -U <user>               # what a user may run with sudo
```

## Shell History

```bash
history -d <line>               # delete one line (e.g. a password typed by mistake)
history -w                      # write the current history to ~/.bash_history now
history -c && history -w        # clear the history of this shell and of the file
```

Commands starting with a space are not saved if `HISTCONTROL=ignorespace` (or `ignoreboth`).

## Mail

```bash
echo "Subject: sendmail test" | sendmail -v <address>   # -v shows the SMTP dialogue
echo "body" | mail -s "test" <address>                  # mailx / mailutils
mailq                           # mails waiting in the queue (should be empty)
tail -f /var/log/maillog        # RHEL (/var/log/mail.log on Debian/Ubuntu)
```

## Zabbix Agent

```bash
zabbix_agentd -V                # (zabbix_agent2 -V for agent 2)
zabbix_agentd -t system.cpu.load[all,avg1]   # test an item locally
zabbix_get -s <agent_ip> -k agent.ping       # from the server/proxy: is the agent reachable?
su -s /bin/bash zabbix          # shell as the zabbix user (to test a UserParameter with its rights)
```

Firewall: allow the server only (rich rule in [Firewall](#firewall-firewalld) with port `10050`).

## Scripts

| Script | What it does |
|---|---|
| [`resize.sh`](/guides/linux/scripts/#resizesh) | After growing a disk in VMware/SAN: rescans SCSI and multipath, grows the partitions and PVs, then prints the `lvextend` commands to run. `-n` = show the current state only. |
| [`oracle-health-check.sh`](/guides/linux/scripts/#oracle-health-checksh) | Oracle host: total SGA in shared memory, page size used by `ora_lgwr` (huge pages or not, swapped memory), HugePages counters. |
| [`json2yaml.py`](/guides/linux/scripts/#json2yamlpy-and-yaml2jsonpy) / [`yaml2json.py`](/guides/linux/scripts/#json2yamlpy-and-yaml2jsonpy) | Convert stdin to stdout: `./json2yaml.py < file.json`. Needs PyYAML (`python3-pyyaml` / `python3-yaml`). |

Ansible: see the [Ansible Cookbook](/guides/ansible/commands/).
