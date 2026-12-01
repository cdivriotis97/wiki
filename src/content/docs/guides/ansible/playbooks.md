---
title: "LVM Playbooks"
description: "Ready-to-use playbooks: grow the root and swap LVs after a disk resize"
sidebar:
  order: 3
---

Run them inside the guest after growing its disk (in VMware: [`vmware/vm_disk_expand.yaml`](/guides/ansible/vmware-playbooks/#vmwarevm_disk_expandyaml)).
How to run each one is in its header.

```text
volume_manager/
  tpl-extend-root.yaml  tpl-extend-swap.yaml
```

## `volume_manager/tpl-extend-root.yaml`

```yaml title="volume_manager/tpl-extend-root.yaml"
---
# Grows the root LV to use all the new space after the VM disk was grown (vmware/vm_disk_expand.yaml).
# Works whatever the PV is (sda2 on RHEL 7, sda3 on RHEL 8/9, a whole disk, nvme...): it grows the partition
# of every PV of the VG with growpart, then the PV, then the LV and its filesystem (xfs/ext4).
# Usage: ansible-playbook -i <inventory> volume_manager/tpl-extend-root.yaml -l <host> [-e vg_name=rhel -e lv_name=root]
# Needs on the hosts: cloud-utils-growpart (installed by the playbook). Collection: community.general.
- name: Extend the root logical volume
  hosts: all
  become: true
  vars:
    vg_name: "{{ ansible_lvm.lvs.root.vg | default('rhel') }}"
    lv_name: root

  tasks:
    - name: Install growpart
      ansible.builtin.package:
        name: cloud-utils-growpart
        state: present

    - name: Rescan the SCSI disks (the kernel sees the new size)
      ansible.builtin.shell: for d in /sys/class/scsi_disk/*/device/rescan; do echo 1 > "$d"; done
      changed_when: false

    - name: List the PVs of the VG
      ansible.builtin.command: pvs --noheadings -o pv_name -S vg_name={{ vg_name }}
      register: pvs
      changed_when: false

    - name: Grow the partition of each PV (no-op for a whole-disk PV or when already at the maximum)
      ansible.builtin.shell: |
        set -eu
        name=$(basename "$(readlink -f {{ item | trim }})")
        [ -f /sys/class/block/$name/partition ] || { echo "whole disk"; exit 0; }
        num=$(cat /sys/class/block/$name/partition)
        parent=$(lsblk -nro PKNAME /dev/$name | head -1)
        out=$(growpart /dev/$parent $num 2>&1) || { echo "$out" | grep -q NOCHANGE && { echo NOCHANGE; exit 0; }; echo "$out"; exit 1; }
        echo "$out"
      loop: "{{ pvs.stdout_lines }}"
      register: grow
      changed_when: "'CHANGED' in grow.stdout"

    - name: Grow the PVs
      ansible.builtin.command: pvresize {{ item | trim }}
      loop: "{{ pvs.stdout_lines }}"
      changed_when: true

    - name: Give all the free space of the VG to the LV and grow its filesystem
      community.general.lvol:
        vg: "{{ vg_name }}"
        lv: "{{ lv_name }}"
        size: +100%FREE
        resizefs: true

    - name: Result
      ansible.builtin.command: df -h /
      register: df
      changed_when: false

    - name: Show it
      ansible.builtin.debug:
        var: df.stdout_lines
```

## `volume_manager/tpl-extend-swap.yaml`

```yaml title="volume_manager/tpl-extend-swap.yaml"
---
# Gives all the free space of the VG to the swap LV (after growing the disk, like tpl-extend-root.yaml).
# The swap is turned off during the resize: make sure the host has enough free RAM (free -h) first.
# The swap keeps its UUID, so /etc/fstab and the kernel "resume=" option stay valid.
# Usage: ansible-playbook -i <inventory> volume_manager/tpl-extend-swap.yaml -l <host> [-e vg_name=rhel -e lv_name=swap]
- name: Extend the swap logical volume
  hosts: all
  become: true
  vars:
    vg_name: rhel
    lv_name: swap
    swap_dev: "/dev/{{ vg_name }}/{{ lv_name }}"

  tasks:
    - name: Install growpart
      ansible.builtin.package:
        name: cloud-utils-growpart
        state: present

    - name: Rescan the SCSI disks
      ansible.builtin.shell: for d in /sys/class/scsi_disk/*/device/rescan; do echo 1 > "$d"; done
      changed_when: false

    - name: List the PVs of the VG
      ansible.builtin.command: pvs --noheadings -o pv_name -S vg_name={{ vg_name }}
      register: pvs
      changed_when: false

    - name: Grow the partition of each PV
      ansible.builtin.shell: |
        set -eu
        name=$(basename "$(readlink -f {{ item | trim }})")
        [ -f /sys/class/block/$name/partition ] || exit 0
        num=$(cat /sys/class/block/$name/partition)
        parent=$(lsblk -nro PKNAME /dev/$name | head -1)
        out=$(growpart /dev/$parent $num 2>&1) || { echo "$out" | grep -q NOCHANGE && exit 0; echo "$out"; exit 1; }
        echo "$out"
      loop: "{{ pvs.stdout_lines }}"
      register: grow
      changed_when: "'CHANGED' in grow.stdout"

    - name: Grow the PVs
      ansible.builtin.command: pvresize {{ item | trim }}
      loop: "{{ pvs.stdout_lines }}"
      changed_when: true

    - name: Read the swap UUID
      ansible.builtin.command: blkid -s UUID -o value {{ swap_dev }}
      register: swap_uuid
      changed_when: false

    - name: Free RAM must hold what is in swap now
      ansible.builtin.assert:
        that: ansible_memory_mb.nocache.free > (ansible_swaptotal_mb - ansible_swapfree_mb) + 512
        fail_msg: "Not enough free RAM to turn the swap off safely"

    - name: Turn this swap off
      ansible.builtin.command: swapoff -v {{ swap_dev }}
      changed_when: true

    - name: Give all the free space of the VG to the swap LV
      community.general.lvol:
        vg: "{{ vg_name }}"
        lv: "{{ lv_name }}"
        size: +100%FREE

    - name: Recreate the swap area with the same UUID
      ansible.builtin.command: mkswap -U {{ swap_uuid.stdout }} {{ swap_dev }}
      changed_when: true

    - name: Turn it back on
      ansible.builtin.command: swapon -v {{ swap_dev }}
      changed_when: true

    - name: Result
      ansible.builtin.command: swapon --show
      register: swaps
      changed_when: false

    - name: Show it
      ansible.builtin.debug:
        var: swaps.stdout_lines
```
