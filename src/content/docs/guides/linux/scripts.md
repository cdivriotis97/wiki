---
title: "Scripts"
description: "Disk resize, Oracle memory check, JSON/YAML converters"
sidebar:
  order: 2
---

Copy a script to the host, `chmod +x` it, run it as root when it says so.

## `resize.sh`

After growing a disk in VMware or on the SAN: rescans SCSI and multipath, grows the partitions and the LVM
physical volumes, then prints the `lvextend` commands to run. `-n` shows the current state only.

```bash title="resize.sh"
#!/bin/bash
# After growing a disk in VMware / on the SAN: make Linux see the new size, grow the partitions and the LVM
# physical volumes, then print the lvextend commands to run (the size to give each LV is your choice).
#
#   resize.sh        rescan + grow every PV
#   resize.sh -n     (or -l) show the current state only, change nothing
#   resize.sh -d     (or -v) debug: print every command (set -x)
#
# Needs root, LVM, growpart (cloud-utils-growpart). Multipath maps are resized too when multipath is used.
# Sources: https://access.redhat.com/documentation/en-us/red_hat_enterprise_linux/6/html/storage_administration_guide/adding_storage-device-or-path
#          https://access.redhat.com/discussions/1455393
set -uo pipefail

USAGE="usage: $0 [-n|-l] [-d|-v]"
NOACTION=""
while getopts "lndv" c; do
  case $c in
    l|n) NOACTION=yes ;;
    d|v) set -x ;;
    *)   echo "$USAGE"; exit 1 ;;
  esac
done
[ "$(id -u)" = 0 ] || { echo "run as root"; exit 1; }

if [ -z "$NOACTION" ]; then
  echo "== 1. SCSI rescan (new disks + new size of existing disks)"
  for host in /sys/class/scsi_host/host*/scan; do
    echo "- - -" > "$host"
  done
  # Every disk holding a PV (directly, or under a partition): its "rescan" reads the new size.
  for disk in $(lsblk -nro KNAME,TYPE,FSTYPE,PKNAME | awk '$3 == "LVM2_member" { print ($2 == "part" ? $4 : $1) }' | sort -u); do
    [ -w "/sys/block/$disk/device/rescan" ] && echo 1 > "/sys/block/$disk/device/rescan"
  done
  # Multipath: rescan every path of every map, then the map itself (by its name, e.g. mpatha).
  if command -v multipath >/dev/null 2>&1 && multipath -ll 2>/dev/null | grep -q .; then
    for path in $(multipath -ll | grep -oE '[[:space:]]sd[a-z]+[[:space:]]' | tr -d ' '); do
      echo 1 > "/sys/block/$path/device/rescan"
    done
    for map in $(multipath -ll | awk '/^[^ |`]/ && !/^size=/ {print $1}'); do
      multipathd resize map "$map"
      kpartx -u "/dev/mapper/$map"
    done
  fi
  partprobe 2>/dev/null

  echo "== 2. Grow partitions and PVs"
  for pv in $(pvs --noheadings -o pv_name); do
    name=$(basename "$(readlink -f "$pv")")              # sda3, nvme0n1p3, dm-3...
    if [ -f "/sys/class/block/$name/partition" ]; then  # the PV is a partition: grow it first
      num=$(cat "/sys/class/block/$name/partition")
      parent=$(lsblk -nro PKNAME "/dev/$name" | head -1)
      [ -n "$parent" ] && [ -b "/dev/$parent" ] || parent=$(basename "$(readlink -f "/sys/class/block/$name/..")")
      echo "-- $pv = partition $num of /dev/$parent"
      growpart "/dev/$parent" "$num" || true             # exit 1 + "NOCHANGE" = already at the maximum
      partx -u "/dev/$parent" 2>/dev/null || true
    else
      echo "-- $pv = whole disk"
    fi
    pvresize "$pv"
  done
fi

echo "== State"
lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINTS 2>/dev/null || lsblk -o NAME,SIZE,TYPE,FSTYPE,MOUNTPOINT
pvs
vgs

echo
echo "# Now give the free space (VFree above) to the LVs that need it, e.g.:"
lvs --noheadings -o lv_path,lv_name,vg_name | while read -r path lv vg; do
  [[ "$lv" == *swap* ]] && continue
  echo "lvextend -r -L +10G $path      # VG $vg; or -l +100%FREE to take everything"
done
```

## `oracle-health-check.sh`

Oracle host: total SGA, page size used by each instance (HugePages or not, swapped memory), HugePages counters.

```bash title="oracle-health-check.sh"
#!/bin/bash
# Oracle host memory check (run as root):
#   1. total SGA = shared memory segments owned by "oracle"
#   2. for each instance (one ora_lgwr process per instance): memory by page size. With HugePages
#      configured, the SGA must show up as "2048 kB" pages; "4 kB" = HugePages are NOT used. Also swapped memory.
#   3. vm.hugetlb_shm_group must be the GID of the oracle user's group (id -g oracle), and the HugePages counters.

echo "== Total SGA"
ipcs -m | awk '$3 == "oracle" { s += $5 } END { printf "SGA %.1f GB\n", s/1024/1024/1024 }'

echo "== Page sizes per instance (ora_lgwr)"
pgrep ora_lgwr | while read -r PID; do
ps -f -p "$PID" | tail -1
cat /proc/"$PID"/smaps | perl -ane 'if ($F[0] =~  /^Size:$/) { $SIZE=$F[1];@NEXT=split(/\s+/,<>); $PAGE=$NEXT[1]; $SIZEPERPAGE{$PAGE}+= $SIZE ;};' \
-e  'END { map { printf("%20s kB = %d GB\n",$_,($SIZEPERPAGE{$_})/1024/1024) if ($SIZEPERPAGE{$_})/1024/1024 > 0 } (keys %SIZEPERPAGE) ; };' \
-e  'if ($F[0] =~  /^Swap:$/) { $SIZEPERPAGE{"SWAPPED $PAGE"}+= $F[1]  }; '
done

echo "== vm.hugetlb_shm_group (should be $(id -g oracle 2>/dev/null || echo "the oracle GID"))"
cat /proc/sys/vm/hugetlb_shm_group

echo "== HugePages (Free should be low once the instances are up, Rsvd = reserved by the SGA)"
grep -E '^(HugePages|Hugepagesize)' /proc/meminfo
```

## `json2yaml.py` and `yaml2json.py`

Convert stdin to stdout (`./json2yaml.py < file.json > file.yaml`). Need PyYAML (`python3-pyyaml` / `python3-yaml`).

```python title="json2yaml.py"
#!/usr/bin/env python3
"""JSON (stdin) -> YAML (stdout). Usage: ./json2yaml.py < file.json > file.yaml  (needs PyYAML)"""
import json
import sys

import yaml

yaml.safe_dump(json.load(sys.stdin), sys.stdout, default_flow_style=False, sort_keys=False, allow_unicode=True)
```

```python title="yaml2json.py"
#!/usr/bin/env python3
"""YAML (stdin) -> JSON (stdout). Usage: ./yaml2json.py < file.yaml > file.json  (needs PyYAML)
A file with several YAML documents (---) gives a JSON list."""
import json
import sys

import yaml

docs = list(yaml.safe_load_all(sys.stdin))
json.dump(docs[0] if len(docs) == 1 else docs, sys.stdout, indent=2, ensure_ascii=False, default=str)
print()
```
