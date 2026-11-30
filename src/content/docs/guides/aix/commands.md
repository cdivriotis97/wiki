---
title: "Useful Commands"
description: "Day-to-day AIX 7.x administration commands"
sidebar:
  order: 1
---

Day-to-day AIX administration commands (AIX 7.x). `<...>` = to replace.

## System

```sh
oslevel -s                  # exact level: 7300-02-01-2346 = 7.3 TL2 SP1
oslevel -rq                 # all known technology levels
prtconf                     # hardware summary: model, CPU, RAM, firmware, LPAR
lparstat -i                 # LPAR config: entitled capacity, SMT, memory mode
uname -L                    # LPAR number and name
bootinfo -K                 # kernel 64 bits?
uptime
```

Reboot / halt:

```sh
shutdown -Fr                # reboot now (-F fast, -r restart)
shutdown -F                 # halt now
shutdown -r +5              # reboot in 5 minutes, with a warning to users
```

## Services (SRC)

The System Resource Controller manages subsystems (sshd, nfsd, xntpd, syslogd...).

```sh
lssrc -a                    # all subsystems and their state
lssrc -s <subsystem>        # one subsystem
lssrc -g <group>            # a group, e.g. nfs, tcpip
lssrc -ls <subsystem>       # long status (details, when the subsystem supports it)
startsrc -s <subsystem>
stopsrc -s <subsystem>
refresh -s <subsystem>      # reload the configuration (e.g. syslogd, inetd)
```

Services started at boot are in `/etc/inittab` (`lsitab -a`) and `/etc/rc.tcpip`.

## SMIT

System Management Interface Tool: menus for almost every admin task. `smitty` is the text (curses) version.
Every screen has a *fast path*, so you can jump straight to it; `F6` shows the command SMIT is about to run,
which is the easiest way to learn the command line.

```sh
smitty                      # main menu
smitty mkuser               # create a user
smitty vg                   # volume groups
smitty lv                   # logical volumes
smitty fs                   # filesystems
smitty tcpip                # network
smitty install_latest       # install software
smitty update_all           # apply a TL/SP
```

`~/smit.log` and `~/smit.script` keep what was run.

## Devices and Disks

```sh
lsdev -Cc disk              # disks and their state (Available / Defined)
lsdev -Cc adapter
lspv                        # physical volumes (hdiskN), PVID, VG
lspv <hdisk>                # details: size, free PPs
lsattr -El <hdisk>          # attributes: size_in_mb, reserve_policy, queue_depth...
lspath                      # MPIO paths (Enabled / Failed / Missing)
lsmpio -q                   # MPIO disks with their size and serial (AIX 7.1 TL4+)
cfgmgr                      # discover new devices (after mapping a new LUN)
rmdev -dl <hdisk>           # remove a disk definition (unused disk)
```

## Logical Volume Manager

Concepts: a **VG** is cut into **PPs** (physical partitions, fixed size per VG); an **LV** is a number of **LPs**,
each LP being 1 PP (or 2-3 with mirroring). A JFS2 filesystem sits on one LV.

```sh
lsvg                        # all VGs
lsvg -o                     # VGs varied on (active)
lsvg <vg>                   # details: PP SIZE, TOTAL/FREE PPs
lsvg -l <vg>                # LVs and mount points of a VG
lsvg -p <vg>                # PVs of a VG and their free PPs
lslv <lv>                   # details of an LV
df -g                       # filesystems in GB (-m in MB)
```

Create:

```sh
mkvg -y <vg> -s <pp_size_mb> <hdisk>            # e.g. mkvg -y datavg -s 256 hdisk2
mklv -y <lv> -t jfs2 <vg> <number_of_LPs>       # e.g. 40 LPs x 256 MB = 10 GB
crfs -v jfs2 -d <lv> -m <mount_point> -A yes -p rw -a logname=INLINE
mount <mount_point>
```

Shortcut, LV + filesystem in one go: `crfs -v jfs2 -g <vg> -m <mount_point> -a size=10G -A yes`.

Filesystem types: https://www.ibm.com/docs/en/aix/7.3?topic=performance-file-system-types

Remove:

```sh
umount <mount_point>
rmfs -r <mount_point>       # removes the filesystem, its LV and the mount point (-r)
rmlv <lv>                   # an LV without filesystem

# a whole VG: every filesystem removed or unmounted first
varyoffvg <vg>
exportvg <vg>               # forgets the VG (data stays on the disks); or reducevg -df <vg> <hdisk> for each disk
rmdev -dl <hdisk>           # then the disk itself
```

## Grow a Filesystem After a SAN/VMware Disk Resize

```sh
lsvg | xargs -n1 lsvg -l    # which LV / mount point is in which VG
lsvg rootvg                 # FREE PPs before

chvg -g <vg>                # make the VG see the new size of its disks
lsvg <vg>                   # FREE PPs after

chfs -a size=+1G /home      # add 1 GB (online)
chfs -a size=+500M /home
chfs -a size=3G /home       # set the total size
df -g /home
```

If the VG is full, add a disk instead: `cfgmgr`, then `extendvg <vg> <hdisk>`.

## Errors and Logs

```sh
errpt | head                # error log, newest first (H = hardware, S = software; P = permanent, T = temporary)
errpt -a -j <identifier>    # full details of one error type
errpt -a -N <resource>      # errors of one device (e.g. hdisk3, fcs0)
errclear 0                  # empty the error log (after fixing!)
alog -o -t boot             # boot log
alog -o -t console          # console log
cat /etc/syslog.conf        # where syslog writes (often nothing by default)
```

## Performance

```sh
topas                       # top-like overview (CPU, memory, disks, network, processes)
nmon                        # interactive: c = CPU, m = memory, d = disks, n = network
vmstat 2 5                  # CPU, run queue (r), paging (pi/po should be ~0)
iostat -D 2 5               # per-disk service times
svmon -G                    # memory usage, in 4 KB pages
svmon -P -O sortentity=inuse,unit=MB | head -20   # top processes by memory
ps aux | sort -rn -k3 | head                      # top processes by CPU
```

## Users

```sh
lsuser -a id home shell <user>
mkuser home=/home/<user> <user>
passwd <user>
pwdadm -c <user>            # clear the "must change password at next login" flag
chuser account_locked=false unsuccessful_login_count=0 <user>   # unlock
lsuser -a account_locked unsuccessful_login_count <user>
rmuser -p <user>            # -p also removes the password entry
```

## Packages, Fixes and Updates

```sh
lslpp -L | grep -i <name>   # installed filesets and their level
lslpp -w /usr/bin/<file>    # which fileset owns a file
lslpp -h <fileset>          # install history
instfix -i | grep ML        # are all filesets of each TL installed?
emgr -l                     # interim fixes (ifixes/efixes) installed
installp -acgXd <dir> all   # install everything from a directory (apply + commit)
installp -s                 # applied but not committed
dnf list installed          # AIX Toolbox (open source RPMs), dnf on AIX 7.2+ / 7.3
```

## Backup and Boot

```sh
mksysb -i -X /backup/<host>.mksysb      # system backup of rootvg (-i regenerate image.data, -X grow /tmp if needed)
savevg -i -f /backup/<vg>.savevg <vg>   # backup of another VG
bootlist -m normal -o                   # boot order
bootlist -m normal hdisk0 hdisk1        # set it
alt_disk_copy -d hdisk1                 # clone rootvg to hdisk1 before an update (fallback)
bosboot -ad /dev/hdisk0                 # rebuild the boot image
```

## NIM

```sh
lsnim                       # all NIM objects
lsnim -t standalone         # clients
lsnim -l <client>           # details of a client
```

Version of a package on every NIM client (here `openssl.base`):

```sh
for CLIENT in $(lsnim -t standalone | awk '{print $1}' | grep -v aixinstall); do
  printf "%s\t: " "$CLIENT"
  /usr/lpp/bos.sysmgt/nim/methods/c_rsh "$CLIENT" "/usr/bin/lslpp -Lc openssl.base | tail -1"
done
```

## Network

```sh
ifconfig -a
netstat -rn                 # routes
netstat -an | grep LISTEN   # listening ports
netstat -Aan | grep <port>  # then: rmsock <socket_addr> tcpcb -> process owning the port
entstat -d ent0 | more      # Ethernet adapter stats and link state
no -a | grep tcp_           # network tunables (no -p -o <tunable>=<value> to set permanently)
cat /etc/resolv.conf /etc/netsvc.conf   # DNS and resolution order
```
