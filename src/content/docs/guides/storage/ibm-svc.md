---
title: "IBM SVC / Storage Virtualize Cheatsheet"
description: "IBM SAN Volume Controller (Storage Virtualize): concepts, CLI commands, mirrored volumes, host clusters and Ansible"
sidebar:
  order: 1
---

Notes on IBM SAN Volume Controller (SVC), now called IBM Storage Virtualize. The same software and CLI run on FlashSystem and Storwize arrays.

## Concepts

| Object | Description |
| --- | --- |
| Node / node canister | A controller. Nodes always work in pairs |
| I/O group | A pair of nodes owning a set of volumes. A volume is served by one I/O group |
| System (cluster) | Up to 4 I/O groups managed as one system, one management IP |
| MDisk | A LUN presented by a back-end array (or an internal RAID array) |
| Pool (mdiskgrp) | A group of MDisks. Volumes are carved from pools in extents |
| Volume (vdisk) | The LUN presented to the hosts |
| Volume copy | A volume can have 2 copies, usually in 2 pools on 2 sites: volume mirroring |
| Host | A server, identified by its FC WWPNs or iSCSI IQN |
| Host cluster | A group of hosts sharing the same volumes (ESXi cluster, Pacemaker cluster...) |

:::tip
`vdisk` and `volume` are the same object: older commands say `vdisk`, newer ones say `volume`. The `svcinfo` (read) and `svctask` (write) prefixes are optional.
:::

## Mirroring Types

* **Volume mirroring**: 2 synchronous copies of one volume inside the same system, typically one per site (stretched cluster). Reads go to the primary copy.
* **HyperSwap**: 2 copies on 2 I/O groups (one per site). The host can access the volume through both sites, failover is automatic.
* **Metro Mirror / Global Mirror**: replication between 2 different systems (synchronous / asynchronous), through a partnership.

## Useful Commands

### System and Hardware

```bash
# System name, code level, capacity
lssystem

# Nodes (SVC) or node canisters (FlashSystem)
lsnode
lsnodecanister

# I/O groups and the number of volumes per I/O group
lsiogrp

# FC ports and their WWPNs
lsportfc

# Event log: unfixed alerts only
lseventlog -alert yes -fixed no
```

### Pools and MDisks

```bash
# Pools with capacity and free space
lsmdiskgrp

# MDisks of one pool
lsmdisk -filtervalue mdisk_grp_name=pool_dc1

# Script-friendly output: no header, ":" as separator
lsmdiskgrp -nohdr -delim :
```

### Volumes

```bash
# All volumes, or filtered by name
lsvdisk
lsvdisk -filtervalue name=vol_app*

# Details of one volume (UID, copies, capacity in bytes)
lsvdisk -bytes vol_app01

# Copies of the volumes and their sync status
lsvdiskcopy
lsvdisksyncprogress

# Create a volume in one pool
mkvdisk -mdiskgrp pool_dc1 -iogrp 0 -size 100 -unit gb -name vol_app01

# Create a mirrored volume: one copy in each pool
mkvdisk -mdiskgrp pool_dc1:pool_dc2 -iogrp 0 -copies 2 -size 100 -unit gb -name vol_app02

# Add a second copy to an existing volume, remove a copy
addvdiskcopy -mdiskgrp pool_dc2 vol_app01
rmvdiskcopy -copy 1 vol_app01

# Grow a volume by 50 GB
expandvdisksize -size 50 -unit gb vol_app01

# Rename a volume
chvdisk -name vol_app01_old vol_app01
```

:::note
The UID shown by `lsvdisk` is the WWID seen by the host (`multipath -ll` on Linux), which is the easiest way to match a LUN on a server to its volume.
:::

### Hosts and Host Clusters

```bash
# Hosts, host clusters and their members
lshost
lshostcluster
lshostclustermember hc_esx_prod

# Create a FC host
mkhost -name srv01 -fcwwpn 10000000C9AAAAAA:10000000C9BBBBBB

# Create a host cluster and add hosts to it
mkhostcluster -name hc_esx_prod
addhostclustermember -host srv01 hc_esx_prod

# Map a volume to a whole host cluster (same SCSI ID on every member)
mkvolumehostclustermap -hostcluster hc_esx_prod vol_app01

# Map a volume to a single host
mkvdiskhostmap -host srv01 vol_app01

# Who sees what
lshostvdiskmap srv01
lsvdiskhostmap vol_app01
lshostclustervolumemap hc_esx_prod
```

:::caution
Map shared volumes to the host cluster, not host by host: the cluster mapping keeps the same SCSI ID on all members and a new member gets all the volumes when it joins.
:::

### Configuration Backup

```bash
# Write the configuration backup to /dumps on the config node
svcconfig backup

# List the files to collect (svc.config.backup.xml_*)
lsdumps
```

See also [Back Up Brocade FOS & IBM Storage Configuration with Ansible](/guides/ansible/storage-backup/).

## Ansible

The collection is `ibm.storage_virtualize` (it replaced `ibm.spectrum_virtualize`). Every module connects to the REST API of the system with `clustername`, `username` and `password` (or a token from `ibm_svc_auth`).

```yaml
- name: Gather volumes, hosts and host clusters
  ibm.storage_virtualize.ibm_svc_info:
    clustername: "{{ svc_cluster }}"
    username: "{{ svc_user }}"
    password: "{{ svc_password }}"
    gather_subset: [vol, host, hostcluster, pool]
  register: svc_facts

- name: Create a mirrored volume (one copy per pool)
  ibm.storage_virtualize.ibm_svc_manage_mirrored_volume:
    clustername: "{{ svc_cluster }}"
    username: "{{ svc_user }}"
    password: "{{ svc_password }}"
    name: vol_app02
    type: standard
    poolA: pool_dc1
    poolB: pool_dc2
    size: 100
    unit: gb
    state: present

- name: Map the volume to the host cluster
  ibm.storage_virtualize.ibm_svc_vol_map:
    clustername: "{{ svc_cluster }}"
    username: "{{ svc_user }}"
    password: "{{ svc_password }}"
    volname: vol_app02
    hostcluster: hc_esx_prod
    state: present
```

:::tip
Run the playbooks with `--check --diff` first: the modules are idempotent and report what they would change.
:::

## SVC and NetApp ONTAP Vocabulary

| IBM SVC | NetApp ONTAP |
| --- | --- |
| System (cluster) | Cluster |
| I/O group | HA pair |
| Pool (mdiskgrp) | Aggregate |
| Volume (vdisk) | LUN, inside a FlexVol volume |
| Host / host cluster | Initiator group (igroup) |
| Volume mirroring / HyperSwap | SnapMirror active sync / MetroCluster |
| Metro Mirror / Global Mirror | SnapMirror (synchronous / asynchronous) |
| No equivalent | SVM (Storage VM): the tenant that owns volumes, LIFs and protocols |
