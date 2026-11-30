---
title: "Playbooks"
description: "Ready-to-use playbooks: EPEL, VMware (power, snapshots, CPU/RAM, disk), LVM resize"
sidebar:
  order: 2
---

Copy them keeping the same tree (`vmware/vars/vcenter.yaml` is loaded by every VMware playbook). How to run each one is in its header.

```text
configuration/epel/epel.yaml
vmware/
  vars/vcenter.yaml
  vm_poweron.yaml  vm_poweroff.yaml  vm_reboot.yaml
  snapshot_creation.yaml  snapshot_deletion.yaml
  raise_cpu_vm.yaml  raise_ram_vm.yaml  vm_disk_expand.yaml
volume_manager/
  tpl-extend-root.yaml  tpl-extend-swap.yaml
```

## EPEL

### `configuration/epel/epel.yaml`

```yaml title="configuration/epel/epel.yaml"
---
# Installs EPEL (Extra Packages for Enterprise Linux) on RHEL 8/9/10 and clones (Rocky, Alma, Oracle Linux).
# Usage: ansible-playbook -i <inventory> configuration/epel/epel.yaml [-e epel_proxy=http://proxy:8080]
- name: Install EPEL
  hosts: all
  become: true
  vars:
    epel_proxy: ""        # e.g. http://myproxy.net:8080; empty = direct access

  tasks:
    - name: Only for the RHEL family, version 8 or later
      ansible.builtin.assert:
        that:
          - ansible_os_family == "RedHat"
          - ansible_distribution_major_version | int >= 8
        fail_msg: "{{ ansible_distribution }} {{ ansible_distribution_major_version }}: not supported"

    - name: Import the EPEL GPG key
      ansible.builtin.rpm_key:
        key: "https://dl.fedoraproject.org/pub/epel/RPM-GPG-KEY-EPEL-{{ ansible_distribution_major_version }}"
        state: present
      environment: "{{ {'https_proxy': epel_proxy} if epel_proxy else {} }}"

    - name: Install epel-release for this major version
      ansible.builtin.dnf:
        name: "https://dl.fedoraproject.org/pub/epel/epel-release-latest-{{ ansible_distribution_major_version }}.noarch.rpm"
        state: present
      environment: "{{ {'https_proxy': epel_proxy} if epel_proxy else {} }}"

    # On RHEL, some EPEL packages need the CodeReady Builder repo (on Rocky/Alma: "crb", dnf config-manager --set-enabled crb).
    - name: Enable CodeReady Builder (RHEL with a subscription)
      ansible.builtin.command: >-
        subscription-manager repos --enable
        codeready-builder-for-rhel-{{ ansible_distribution_major_version }}-{{ ansible_architecture }}-rpms
      when: ansible_distribution == "RedHat"
      register: crb
      changed_when: "'is enabled' in crb.stdout"
      failed_when: false
```

## VMware

### `vmware/vars/vcenter.yaml`

```yaml title="vmware/vars/vcenter.yaml"
---
# vCenter settings shared by every playbook in vmware/ (loaded with vars_files).
vcenter_hostname: "vmware.vcenter"
vcenter_datacenter: "DCA"
vcenter_validate_certs: false     # true once the vCenter certificate is trusted by this machine
```

### `vmware/vm_poweron.yaml`

```yaml title="vmware/vm_poweron.yaml"
---
# Power on a VM
# Usage: ansible-playbook vmware/vm_poweron.yaml   (asks for the VM name and your vCenter credentials)
# Needs: ansible-galaxy collection install community.vmware ; pip install pyvmomi
- name: "Power on a VM"
  hosts: localhost
  connection: local
  gather_facts: false
  vars_files:
    - vars/vcenter.yaml
  vars_prompt:
    - name: vm_name
      prompt: "VM name"
      private: false
    - name: vcenter_username
      prompt: "vCenter username"
      private: false
    - name: vcenter_password
      prompt: "vCenter password"
      private: true
  module_defaults:
    group/community.vmware.vmware:
      hostname: "{{ vcenter_hostname }}"
      username: "{{ vcenter_username }}"
      password: "{{ vcenter_password }}"
      validate_certs: "{{ vcenter_validate_certs }}"
      datacenter: "{{ vcenter_datacenter }}"

  tasks:
    - name: Power on the VM
      community.vmware.vmware_guest_powerstate:
        name: "{{ vm_name }}"
        state: powered-on
```

### `vmware/vm_poweroff.yaml`

```yaml title="vmware/vm_poweroff.yaml"
---
# Clean shutdown of a VM
# Usage: ansible-playbook vmware/vm_poweroff.yaml   (asks for the VM name and your vCenter credentials)
# Needs: ansible-galaxy collection install community.vmware ; pip install pyvmomi
- name: "Clean shutdown of a VM"
  hosts: localhost
  connection: local
  gather_facts: false
  vars_files:
    - vars/vcenter.yaml
  vars_prompt:
    - name: vm_name
      prompt: "VM name"
      private: false
    - name: vcenter_username
      prompt: "vCenter username"
      private: false
    - name: vcenter_password
      prompt: "vCenter password"
      private: true
  module_defaults:
    group/community.vmware.vmware:
      hostname: "{{ vcenter_hostname }}"
      username: "{{ vcenter_username }}"
      password: "{{ vcenter_password }}"
      validate_certs: "{{ vcenter_validate_certs }}"
      datacenter: "{{ vcenter_datacenter }}"

  tasks:
    - name: Shut down the guest OS (clean shutdown, needs VMware Tools)
      community.vmware.vmware_guest_powerstate:
        name: "{{ vm_name }}"
        state: shutdown-guest
        state_change_timeout: 300   # wait up to 5 min for the VM to be off
```

### `vmware/vm_reboot.yaml`

```yaml title="vmware/vm_reboot.yaml"
---
# Clean reboot of a VM
# Usage: ansible-playbook vmware/vm_reboot.yaml   (asks for the VM name and your vCenter credentials)
# Needs: ansible-galaxy collection install community.vmware ; pip install pyvmomi
- name: "Clean reboot of a VM"
  hosts: localhost
  connection: local
  gather_facts: false
  vars_files:
    - vars/vcenter.yaml
  vars_prompt:
    - name: vm_name
      prompt: "VM name"
      private: false
    - name: vcenter_username
      prompt: "vCenter username"
      private: false
    - name: vcenter_password
      prompt: "vCenter password"
      private: true
  module_defaults:
    group/community.vmware.vmware:
      hostname: "{{ vcenter_hostname }}"
      username: "{{ vcenter_username }}"
      password: "{{ vcenter_password }}"
      validate_certs: "{{ vcenter_validate_certs }}"
      datacenter: "{{ vcenter_datacenter }}"

  tasks:
    - name: Reboot the guest OS (clean reboot, needs VMware Tools)
      community.vmware.vmware_guest_powerstate:
        name: "{{ vm_name }}"
        state: reboot-guest
```

### `vmware/snapshot_creation.yaml`

```yaml title="vmware/snapshot_creation.yaml"
---
# Take a snapshot of a VM
# Usage: ansible-playbook vmware/snapshot_creation.yaml   (asks for the VM name and your vCenter credentials)
# Needs: ansible-galaxy collection install community.vmware ; pip install pyvmomi
- name: "Take a snapshot of a VM"
  hosts: localhost
  connection: local
  gather_facts: false
  vars_files:
    - vars/vcenter.yaml
  vars_prompt:
    - name: vm_name
      prompt: "VM name"
      private: false
    - name: snapshot_name
      prompt: "Snapshot name"
      private: false
    - name: vcenter_username
      prompt: "vCenter username"
      private: false
    - name: vcenter_password
      prompt: "vCenter password"
      private: true
  module_defaults:
    group/community.vmware.vmware:
      hostname: "{{ vcenter_hostname }}"
      username: "{{ vcenter_username }}"
      password: "{{ vcenter_password }}"
      validate_certs: "{{ vcenter_validate_certs }}"
      datacenter: "{{ vcenter_datacenter }}"

  tasks:
    - name: Take a snapshot
      community.vmware.vmware_guest_snapshot:
        name: "{{ vm_name }}"
        folder: "/{{ vcenter_datacenter }}/vm"
        state: present
        snapshot_name: "{{ snapshot_name }}"
        description: "Taken by Ansible on {{ now(utc=true, fmt=\"%Y-%m-%d %H:%M\") }} UTC"
        quiesce: true        # consistent filesystem (VMware Tools)
        memory_dump: false
```

### `vmware/snapshot_deletion.yaml`

```yaml title="vmware/snapshot_deletion.yaml"
---
# Delete a snapshot (or all) of a VM
# Usage: ansible-playbook vmware/snapshot_deletion.yaml   (asks for the VM name and your vCenter credentials)
# Needs: ansible-galaxy collection install community.vmware ; pip install pyvmomi
- name: "Delete a snapshot (or all) of a VM"
  hosts: localhost
  connection: local
  gather_facts: false
  vars_files:
    - vars/vcenter.yaml
  vars_prompt:
    - name: vm_name
      prompt: "VM name"
      private: false
    - name: snapshot_name
      prompt: "Snapshot name to delete (ALL = every snapshot of the VM)"
      private: false
    - name: vcenter_username
      prompt: "vCenter username"
      private: false
    - name: vcenter_password
      prompt: "vCenter password"
      private: true
  module_defaults:
    group/community.vmware.vmware:
      hostname: "{{ vcenter_hostname }}"
      username: "{{ vcenter_username }}"
      password: "{{ vcenter_password }}"
      validate_certs: "{{ vcenter_validate_certs }}"
      datacenter: "{{ vcenter_datacenter }}"

  tasks:
    - name: Delete one snapshot
      community.vmware.vmware_guest_snapshot:
        name: "{{ vm_name }}"
        folder: "/{{ vcenter_datacenter }}/vm"
        state: absent
        snapshot_name: "{{ snapshot_name }}"
      when: snapshot_name != "ALL"

    - name: Delete every snapshot of the VM
      community.vmware.vmware_guest_snapshot:
        name: "{{ vm_name }}"
        folder: "/{{ vcenter_datacenter }}/vm"
        state: remove_all
      when: snapshot_name == "ALL"
```

### `vmware/raise_cpu_vm.yaml`

```yaml title="vmware/raise_cpu_vm.yaml"
---
# Raise the number of CPUs of a VM
# Usage: ansible-playbook vmware/raise_cpu_vm.yaml   (asks for the VM name and your vCenter credentials)
# Needs: ansible-galaxy collection install community.vmware ; pip install pyvmomi
- name: "Raise the number of CPUs of a VM"
  hosts: localhost
  connection: local
  gather_facts: false
  vars_files:
    - vars/vcenter.yaml
  vars_prompt:
    - name: vm_name
      prompt: "VM name"
      private: false
    - name: cpu_number
      prompt: "New number of CPUs"
      private: false
    - name: vcenter_username
      prompt: "vCenter username"
      private: false
    - name: vcenter_password
      prompt: "vCenter password"
      private: true
  module_defaults:
    group/community.vmware.vmware:
      hostname: "{{ vcenter_hostname }}"
      username: "{{ vcenter_username }}"
      password: "{{ vcenter_password }}"
      validate_certs: "{{ vcenter_validate_certs }}"
      datacenter: "{{ vcenter_datacenter }}"

  tasks:
    - name: Get VM info
      community.vmware.vmware_guest_info:
        name: "{{ vm_name }}"
      register: vm_info

    - name: Refuse to lower the number of CPUs
      ansible.builtin.assert:
        that: cpu_number | int > vm_info.instance.hw_processor_count
        fail_msg: "Requested CPUs ({{ cpu_number }}) must be greater than the current ones ({{ vm_info.instance.hw_processor_count }})"

    - name: Raise the number of CPUs (hot add must be enabled on the VM, otherwise power it off first)
      community.vmware.vmware_guest:
        uuid: "{{ vm_info.instance.hw_product_uuid }}"
        hardware:
          num_cpus: "{{ cpu_number | int }}"
```

### `vmware/raise_ram_vm.yaml`

```yaml title="vmware/raise_ram_vm.yaml"
---
# Raise the memory of a VM
# Usage: ansible-playbook vmware/raise_ram_vm.yaml   (asks for the VM name and your vCenter credentials)
# Needs: ansible-galaxy collection install community.vmware ; pip install pyvmomi
- name: "Raise the memory of a VM"
  hosts: localhost
  connection: local
  gather_facts: false
  vars_files:
    - vars/vcenter.yaml
  vars_prompt:
    - name: vm_name
      prompt: "VM name"
      private: false
    - name: memory_size
      prompt: "New memory size (GB)"
      private: false
    - name: vcenter_username
      prompt: "vCenter username"
      private: false
    - name: vcenter_password
      prompt: "vCenter password"
      private: true
  module_defaults:
    group/community.vmware.vmware:
      hostname: "{{ vcenter_hostname }}"
      username: "{{ vcenter_username }}"
      password: "{{ vcenter_password }}"
      validate_certs: "{{ vcenter_validate_certs }}"
      datacenter: "{{ vcenter_datacenter }}"

  tasks:
    - name: Get VM info
      community.vmware.vmware_guest_info:
        name: "{{ vm_name }}"
      register: vm_info

    - name: Refuse to lower the memory
      ansible.builtin.assert:
        that: memory_size | int * 1024 > vm_info.instance.hw_memtotal_mb
        fail_msg: "Requested memory ({{ memory_size | int * 1024 }} MB) must be larger than the current one ({{ vm_info.instance.hw_memtotal_mb }} MB)"

    - name: Raise the memory (hot add must be enabled on the VM, otherwise power it off first)
      community.vmware.vmware_guest:
        uuid: "{{ vm_info.instance.hw_product_uuid }}"
        hardware:
          memory_mb: "{{ memory_size | int * 1024 }}"
```

### `vmware/vm_disk_expand.yaml`

```yaml title="vmware/vm_disk_expand.yaml"
---
# Grow the first disk of a VM
# Usage: ansible-playbook vmware/vm_disk_expand.yaml   (asks for the VM name and your vCenter credentials)
# Needs: ansible-galaxy collection install community.vmware ; pip install pyvmomi
- name: "Grow the first disk of a VM"
  hosts: localhost
  connection: local
  gather_facts: false
  vars_files:
    - vars/vcenter.yaml
  vars_prompt:
    - name: vm_name
      prompt: "VM name"
      private: false
    - name: size_gb_to_add
      prompt: "GB to add to the first disk"
      private: false
    - name: vcenter_username
      prompt: "vCenter username"
      private: false
    - name: vcenter_password
      prompt: "vCenter password"
      private: true
  module_defaults:
    group/community.vmware.vmware:
      hostname: "{{ vcenter_hostname }}"
      username: "{{ vcenter_username }}"
      password: "{{ vcenter_password }}"
      validate_certs: "{{ vcenter_validate_certs }}"
      datacenter: "{{ vcenter_datacenter }}"

  tasks:
    - name: Get the disks of the VM
      community.vmware.vmware_guest_disk_info:
        name: "{{ vm_name }}"
      register: existing_disk

    - name: Read the first disk (key "0")
      ansible.builtin.set_fact:
        disk0: "{{ existing_disk.guest_disk_info[\"0\"] }}"

    - name: Show the current disk and the new size
      ansible.builtin.debug:
        msg: >-
          {{ disk0.backing_datastore }} SCSI {{ disk0.controller_bus_number }}:{{ disk0.unit_number }}
          ({{ disk0.controller_type }}): {{ (disk0.capacity_in_kb / 1048576) | round(1) }} GB
          -> {{ (disk0.capacity_in_kb / 1048576 + size_gb_to_add | int) | round(1) }} GB

    - name: Grow the disk (a disk with snapshots cannot be grown)
      community.vmware.vmware_guest_disk:
        name: "{{ vm_name }}"
        disk:
          - size_kb: "{{ disk0.capacity_in_kb + size_gb_to_add | int * 1048576 }}"
            datastore: "{{ disk0.backing_datastore }}"
            scsi_controller: "{{ disk0.controller_bus_number }}"
            scsi_type: "{{ disk0.controller_type }}"
            unit_number: "{{ disk0.unit_number }}"
            state: present

    - name: Next step
      ansible.builtin.debug:
        msg: "Now grow the partition/LVM inside the guest: volume_manager/tpl-extend-root.yaml (or resize.sh)"
```

## LVM Inside the Guest

### `volume_manager/tpl-extend-root.yaml`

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

### `volume_manager/tpl-extend-swap.yaml`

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
