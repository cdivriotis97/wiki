---
title: "Useful Commands"
description: "Ansible inventory, ad-hoc, playbook, vault and galaxy commands"
sidebar:
  order: 1
---

Commands I use every day. Ready-to-use playbooks (VMware, LVM, EPEL): see [Playbooks](/guides/ansible/playbooks/). `<...>` = to replace.

## Inventory

```bash
ansible-inventory -i <inventory> --graph            # groups and hosts as a tree
ansible-inventory -i <inventory> --host <host>      # variables of one host (after group_vars/host_vars)
ansible-inventory -i <inventory> --list -y          # everything, as YAML
ansible all -i <inventory> --list-hosts             # who would be targeted
```

Minimal `inventory.ini`:

```ini
[webservers]
web1.example.com
web2.example.com ansible_port=2222

[dbservers]
db1.example.com ansible_user=admin

[prod:children]
webservers
dbservers
```

## Ad-Hoc Commands

One-liner tasks, without a playbook: `ansible <pattern> -m <module> -a "<args>"`.

```bash
ansible all -m ansible.builtin.ping                         # connection + Python OK?
ansible webservers -m ansible.builtin.command -a "uptime"   # command: no shell features (pipes, >, $VAR)
ansible webservers -m ansible.builtin.shell -a "df -h | grep /var"   # shell: when you need them
ansible all -b -m ansible.builtin.dnf -a "name=git state=present"    # -b = become (sudo)
ansible all -b -m ansible.builtin.service -a "name=httpd state=restarted"
ansible all -m ansible.builtin.copy -a "src=./motd dest=/etc/motd" -b
ansible all -m ansible.builtin.setup -a "filter=ansible_distribution*"   # some facts
ansible group -a "cmd" -u <remote_user> -b -K               # -K asks for the sudo password
```

Patterns: `all`, `webservers:dbservers` (or), `webservers:&prod` (and), `prod:!db1.example.com` (not).
`-f 20` = 20 hosts in parallel (default 5).

## Playbooks

```bash
ansible-playbook <playbook.yml> --syntax-check
ansible-playbook <playbook.yml> --list-hosts
ansible-playbook <playbook.yml> --list-tasks
ansible-playbook <playbook.yml> --check --diff       # dry run: shows what would change, changes nothing
ansible-playbook <playbook.yml> -l <host_or_group>   # limit to some hosts
ansible-playbook <playbook.yml>
ansible-playbook <playbook.yml> -vvv                 # verbose (-vvvv: connection debug)
ansible-playbook <playbook.yml> --step               # confirm each task
ansible-playbook <playbook.yml> --start-at-task "<task name>"
ansible-playbook <playbook.yml> --tags "install,copy"
ansible-playbook <playbook.yml> --skip-tags "copy"
ansible-playbook <playbook.yml> -e "package_name=httpd"   # extra vars (highest precedence)
ansible-playbook <playbook.yml> -e @vars.yml              # extra vars from a file
```

A failed run prints the hosts that failed: re-run only them with `-l @<playbook>.retry` when
`retry_files_enabled = True` in `ansible.cfg` (off by default).

## Facts and Variables

```bash
ansible <host> -m ansible.builtin.setup | less                     # every fact of a host
ansible <host> -m ansible.builtin.setup -a "gather_subset=network" # one subset
ansible <host> -m ansible.builtin.debug -a "var=hostvars[inventory_hostname]"   # all its variables
```

Useful facts: `ansible_distribution`, `ansible_distribution_major_version`, `ansible_os_family`,
`ansible_default_ipv4.address`, `ansible_memtotal_mb`, `ansible_mounts`, `ansible_lvm`, `ansible_virtualization_type`.

## Vault

```bash
ansible-vault create secrets.yml           # new encrypted file
ansible-vault encrypt <file.yml>
ansible-vault view <file.yml>
ansible-vault edit <file.yml>
ansible-vault decrypt <file.yml>
ansible-vault rekey <file.yml>             # change the password
ansible-vault encrypt_string 'S3cr3t' --name 'db_password'   # one encrypted variable, to paste in a vars file
ansible-playbook <playbook.yml> --ask-vault-pass
ansible-playbook <playbook.yml> --vault-password-file ~/.vault_pass   # chmod 600, never in Git
```

Several passwords (e.g. dev and prod): `--vault-id dev@prompt --vault-id prod@~/.vault_prod`.

## Roles and Collections

```bash
ansible-galaxy role init <role_name>                 # skeleton: tasks/, handlers/, defaults/, templates/...
ansible-galaxy role install -r requirements.yml
ansible-galaxy collection install community.general community.vmware
ansible-galaxy collection install -r requirements.yml
ansible-galaxy collection list                       # installed collections and versions
```

`requirements.yml`:

```yaml
collections:
  - name: community.general
  - name: community.vmware
    version: ">=4.0.0"
roles:
  - name: geerlingguy.docker
```

## Documentation, Lint, Config

```bash
ansible-doc ansible.builtin.copy           # module documentation, with examples at the end
ansible-doc -s ansible.builtin.lineinfile  # short form: just the parameters
ansible-doc -l | grep vmware               # list modules
ansible-lint <playbook.yml>
ansible --version                          # version, config file in use, Python
ansible-config dump --only-changed         # settings that differ from the defaults
ansible all -u ansible -m ansible.builtin.ping   # test with a given remote user
```

## Ready-to-Use Playbooks

Full code on the [Playbooks](/guides/ansible/playbooks/) page; each playbook explains its usage in its header.

| Playbook | What it does |
|---|---|
| [`configuration/epel/epel.yaml`](/guides/ansible/playbooks/#configurationepelepelyaml) | Installs EPEL on RHEL 8/9/10 and clones (GPG key, right version, optional proxy, CodeReady Builder on RHEL) |
| [`vmware/vm_poweron.yaml`](/guides/ansible/playbooks/#vmwarevm_poweronyaml), [`vm_poweroff.yaml`](/guides/ansible/playbooks/#vmwarevm_poweroffyaml), [`vm_reboot.yaml`](/guides/ansible/playbooks/#vmwarevm_rebootyaml) | Power on / clean shutdown / clean reboot of a VM |
| [`vmware/snapshot_creation.yaml`](/guides/ansible/playbooks/#vmwaresnapshot_creationyaml), [`snapshot_deletion.yaml`](/guides/ansible/playbooks/#vmwaresnapshot_deletionyaml) | Take a snapshot; delete one snapshot, or all with `ALL` |
| [`vmware/raise_cpu_vm.yaml`](/guides/ansible/playbooks/#vmwareraise_cpu_vmyaml), [`raise_ram_vm.yaml`](/guides/ansible/playbooks/#vmwareraise_ram_vmyaml) | Raise CPUs / memory (refuses to lower them) |
| [`vmware/vm_disk_expand.yaml`](/guides/ansible/playbooks/#vmwarevm_disk_expandyaml) | Grow the first disk of a VM by N GB |
| [`volume_manager/tpl-extend-root.yaml`](/guides/ansible/playbooks/#volume_managertpl-extend-rootyaml) | Inside the guest: grow partition + PV + root LV + filesystem with the new space |
| [`volume_manager/tpl-extend-swap.yaml`](/guides/ansible/playbooks/#volume_managertpl-extend-swapyaml) | Same for the swap LV (keeps the swap UUID) |

The VMware playbooks share [`vmware/vars/vcenter.yaml`](/guides/ansible/playbooks/#vmwarevarsvcenteryaml) (vCenter host, datacenter) and
ask for the VM name and your vCenter credentials. They need `ansible-galaxy collection install community.vmware`
and `pip install pyvmomi`.

Typical "grow a VM disk" sequence (VMware cannot grow a disk that has snapshots: delete them first, and rely on
the regular backup instead):

```bash
ansible-playbook vmware/snapshot_deletion.yaml        # answer ALL, if the VM still has snapshots
ansible-playbook vmware/vm_disk_expand.yaml
ansible-playbook -i <inventory> volume_manager/tpl-extend-root.yaml -l <host>
```
