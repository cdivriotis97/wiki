---
title: "Useful Commands"
description: "Day-to-day Solaris 11 administration commands"
sidebar:
  order: 1
---

Day-to-day Solaris 11 administration commands. `<...>` = to replace.

## System

```sh
cat /etc/release            # Solaris version
uname -a
pkg info entire             # exact SRU (Support Repository Update) level
prtconf | head              # memory, platform
psrinfo -pv                 # CPUs
prstat -a                   # top-like, -Z per zone
vmstat 2 5
iostat -xnz 2               # per-disk activity, non-zero lines only
```

Reboot / halt: `shutdown -y -g0 -i6` (reboot), `shutdown -y -g0 -i5` (power off).

## Services (SMF)

```sh
svcs                        # enabled services
svcs -xv                    # services in trouble, with the reason and the log file
svcs -l <service>           # details, dependencies
svcadm enable <service>     # -r also enables dependencies
svcadm disable <service>
svcadm restart <service>
svcadm clear <service>      # after fixing a service in "maintenance"
tail -50 $(svcs -L <service>)   # its log
```

## ZFS

```sh
zpool list                  # pools, size, free
zpool status -x             # only unhealthy pools ("all pools are healthy")
zfs list                    # datasets
zfs list -t snapshot
zfs get all <dataset> | grep quota
```

Quota: `quota` counts the dataset **and** its snapshots/children, `refquota` only the data it references.

```sh
zfs set refquota=<N>G <dataset>
zfs set quota=<N>G <dataset>
```

Snapshots:

```sh
zfs snapshot <dataset>@<name>
zfs rollback <dataset>@<name>           # back to the snapshot (-r if newer snapshots exist)
zfs destroy <dataset>@<name>
ls <mountpoint>/.zfs/snapshot/<name>    # read old files directly
```

Grow a pool after a LUN resize: set `autoexpand` on every pool (the loop takes pool names, not zone names):

```sh
for p in $(zpool list -H -o name); do zpool set autoexpand=on "$p"; done
zpool get autoexpand
zpool online -e <pool> <disk>   # if the pool does not grow by itself: expand that device now
```

## Zones

```sh
zoneadm list -icv           # all zones: installed, configured, running, with their path
zlogin <zone>               # shell in a zone
zlogin -C <zone>            # its console (exit: ~.)
zoneadm -z <zone> boot
zoneadm -z <zone> shutdown  # clean shutdown (halt = immediate)
zonecfg -z <zone> info      # configuration
zonestat 5 1                # CPU/memory per zone
```

Run a command in every non-global zone:

```sh
for z in $(zoneadm list | grep -v global); do echo "== $z"; zlogin "$z" uptime; done
```

## LDoms (Oracle VM Server for SPARC)

From the control domain:

```sh
ldm ls                      # domains, state, CPUs, memory, console port
ldm ls -l <domain>          # details: disks, networks
ldm ls-services             # virtual disk/network/console services
ldm start <domain>          # = ldm start-domain
ldm stop <domain>           # = ldm stop-domain (-f to force)
telnet localhost <console_port>   # console of a domain (port from "ldm ls")
ldm list-spconfig           # configurations saved on the service processor
ldm add-spconfig <name>     # save the current one (do it after every change, or it is lost at power-cycle)
```

## Packages and Boot Environments

```sh
pkg list | grep <name>
pkg search -l <file>        # which package owns a file
pkg update -nv              # dry run: what an update would change
pkg update                  # creates a new boot environment if needed
beadm list                  # boot environments (N = now, R = on reboot)
beadm activate <be>         # roll back: boot an older one next time
```

## Hardware and Faults

```sh
fmadm faulty                # faults diagnosed by the Fault Manager
fmdump -eV | tail           # raw error events
prtdiag -v                  # hardware health (SPARC)
iostat -En                  # disk errors, vendor, serial
format < /dev/null          # list disks without entering the menu
cfgadm -al                  # attachment points (FC, hot-plug)
```

## Network

```sh
dladm show-phys             # physical links and their state
dladm show-link
ipadm show-addr             # IP addresses
ipadm create-addr -T static -a <ip>/<prefix> net0/v4
netstat -rn
route -p add default <gateway>   # -p = persistent
svcs network/physical       # network services
```
