---
title: "Zabbix"
description: "Running Zabbix in Docker, configuration as code, proxies, encryption and day-to-day commands"
---

My notes on running Zabbix: a platform fully in Docker, automated, with templates and dashboards kept in Git
([cdivriotis97/zabbix](https://github.com/cdivriotis97/zabbix)). `<...>` = to replace.

## Architecture

| Component | Role |
|---|---|
| Server | Polls, receives, evaluates triggers, sends alerts. The only component that writes to the database |
| Database | PostgreSQL (with TimescaleDB for large history), or MySQL/MariaDB |
| Frontend | PHP web UI and the JSON-RPC API (`/api_jsonrpc.php`) |
| Proxy | Collects on behalf of the server (remote sites, DMZ, network zones), buffers data when the server is down |
| Agent / Agent 2 | Runs on the host. Agent 2 (Go) adds plugins (PostgreSQL, Docker, MQTT…) and is the one to use on new hosts |

Ports: `10050` = agent (passive checks), `10051` = server/proxy trapper (active checks, active proxies, `zabbix_sender`).

## Run in Docker

Official images: `zabbix/zabbix-server-pgsql`, `zabbix/zabbix-web-nginx-pgsql`, `zabbix/zabbix-proxy-sqlite3`,
`zabbix/zabbix-agent2`. Tags follow `<os>-<version>-latest`, e.g. `alpine-7.0-latest`: pin the LTS version.

```yaml
# compose.yaml (minimal)
services:
  postgres:
    image: postgres:16
    environment:
      POSTGRES_USER: zabbix
      POSTGRES_PASSWORD: <password>
      POSTGRES_DB: zabbix
    volumes:
      - pgdata:/var/lib/postgresql/data

  zabbix-server:
    image: zabbix/zabbix-server-pgsql:alpine-7.0-latest
    environment:
      DB_SERVER_HOST: postgres
      POSTGRES_USER: zabbix
      POSTGRES_PASSWORD: <password>
      POSTGRES_DB: zabbix
      ZBX_CACHESIZE: 256M          # configuration cache, grow it with the number of hosts
    ports:
      - "10051:10051"
    depends_on: [postgres]

  zabbix-web:
    image: zabbix/zabbix-web-nginx-pgsql:alpine-7.0-latest
    environment:
      DB_SERVER_HOST: postgres
      POSTGRES_USER: zabbix
      POSTGRES_PASSWORD: <password>
      POSTGRES_DB: zabbix
      ZBX_SERVER_HOST: zabbix-server
      PHP_TZ: Europe/Luxembourg
    ports:
      - "8080:8080"
    depends_on: [zabbix-server]

volumes:
  pgdata:
```

Every `zabbix_server.conf` parameter has an environment variable: `ZBX_<PARAMETER>` (e.g. `ZBX_STARTPOLLERS`,
`ZBX_HISTORYCACHESIZE`). Default login: `Admin` / `zabbix`, change it first.

## Configuration as code

Templates and dashboards are exported as YAML and stored in Git, then imported through the API.
No click in the UI that is not also in the repo.

```bash
# API token: Users > API tokens. Zabbix 7.0 takes it as a Bearer header.
ZBX_URL=https://<zabbix>/api_jsonrpc.php
ZBX_TOKEN=<token>

# Import (create or update) one template
jq -n --rawfile src templates/<template>.yaml '{
  jsonrpc: "2.0", method: "configuration.import", id: 1,
  params: {
    format: "yaml", source: $src,
    rules: {
      template_groups: {createMissing: true, updateExisting: true},
      templates:       {createMissing: true, updateExisting: true},
      items:           {createMissing: true, updateExisting: true, deleteMissing: true},
      triggers:        {createMissing: true, updateExisting: true, deleteMissing: true},
      discoveryRules:  {createMissing: true, updateExisting: true, deleteMissing: true},
      graphs:          {createMissing: true, updateExisting: true, deleteMissing: true},
      valueMaps:       {createMissing: true, updateExisting: true, deleteMissing: true},
      templateDashboards: {createMissing: true, updateExisting: true, deleteMissing: true},
      templateLinkage: {createMissing: true}
    }
  }}' |
curl -s -H "Authorization: Bearer $ZBX_TOKEN" -H 'Content-Type: application/json-rpc' -d @- "$ZBX_URL" | jq
```

`"result": true` = imported. `deleteMissing` makes Git the source of truth: an item removed from the file is removed
from Zabbix (with its history).

Writing templates:

* One template per product, standalone where possible (no hidden dependency on a linked template).
* Thresholds in user macros (`{$CPU.UTIL.MAX}`), so a host can override them without touching the template.
* Numeric OIDs in SNMP templates: no MIB files to ship in the server/proxy containers.
* Trigger dependencies on the availability trigger (ICMP or agent), so a host that is down raises one problem, not twenty.
* Example: [Skyhigh SWG by SNMP](https://github.com/cdivriotis97/zabbix/blob/main/templates/skyhigh_swg_snmp.yaml).

## Proxies

* **Active** proxy (default): the proxy connects to the server on `10051`. Only outgoing traffic from the proxy zone, the easiest through a firewall.
* **Passive** proxy: the server connects to the proxy on `10051`.
* The proxy `Hostname` must be exactly the proxy name declared in the frontend (Administration > Proxies).
* Zabbix 7.0: **proxy groups** spread hosts over several proxies and move them when one goes down.

```bash
docker run -d --name zabbix-proxy \
  -e ZBX_HOSTNAME=<proxy-name> \
  -e ZBX_SERVER_HOST=<zabbix-server> \
  -e ZBX_PROXYMODE=0 \
  -p 10051:10051 \
  zabbix/zabbix-proxy-sqlite3:alpine-7.0-latest     # 0 = active, 1 = passive
```

SQLite is enough for a proxy: its database is only a buffer.

## Encryption (PSK)

Without encryption, agent and proxy traffic is plain text. PSK is the simplest option when there is no certificate
per host (certificates signed by an internal CA are the other option: `TLSCAFile`, `TLSCertFile`, `TLSKeyFile`).

```bash
openssl rand -hex 32 > /etc/zabbix/zabbix_agent2.psk
chown zabbix:zabbix /etc/zabbix/zabbix_agent2.psk && chmod 600 /etc/zabbix/zabbix_agent2.psk
```

```ini
# /etc/zabbix/zabbix_agent2.conf
TLSConnect=psk
TLSAccept=psk
TLSPSKIdentity=<identity>
TLSPSKFile=/etc/zabbix/zabbix_agent2.psk
```

Then on the host in the frontend: *Encryption* tab, *Connections to host* and *from host* = PSK, same identity and key.
Proxies: same `TLS*` parameters (`ZBX_TLSCONNECT`, `ZBX_TLSPSKIDENTITY`, `ZBX_TLSPSKFILE` in Docker).

:::caution
One PSK deployed everywhere is easy to automate, but whoever gets it from one host can talk to every agent.
Acceptable as a first step; one key per host (or per zone) is better.
:::

Start with the agent of the Zabbix server itself, then roll out with Ansible. A wrong key shows in the agent log as
a failed TLS handshake and the host turns red in *Availability*.

## Agent

```ini
# /etc/zabbix/zabbix_agent2.d/custom.conf
UserParameter=app.queue.size,/usr/local/bin/queue-size.sh
UserParameter=app.service.status[*],systemctl is-active $1 >/dev/null && echo 1 || echo 0
```

```bash
zabbix_agent2 -t app.queue.size               # test locally, with the agent's config
zabbix_get -s <agent_ip> -k app.queue.size    # from the server/proxy: same key through the network
zabbix_sender -z <server> -s <host> -k <trapper.key> -o 42   # push a value to a "Zabbix trapper" item
```

More agent commands in [Linux Useful Commands](/guides/linux/commands/#zabbix-agent).

## Useful commands

```bash
# Runtime control of the server (also works with zabbix_proxy)
docker exec zabbix-server zabbix_server -R config_cache_reload   # apply config changes now
docker exec zabbix-server zabbix_server -R diaginfo              # caches, queues, preprocessing
docker exec zabbix-server zabbix_server -R housekeeper_execute
docker exec zabbix-server zabbix_server -R log_level_increase=poller   # debug one process type
docker exec zabbix-server zabbix_server -R log_level_decrease=poller

docker logs -f --tail 100 zabbix-server
```

```bash
# Which hosts make the queue grow (API)
curl -s -H "Authorization: Bearer $ZBX_TOKEN" -H 'Content-Type: application/json-rpc' \
  -d '{"jsonrpc":"2.0","method":"host.get","params":{"output":["host"],"filter":{"active_available":"2"}},"id":1}' \
  "$ZBX_URL" | jq -r '.result[].host'     # active checks not available
```

## Troubleshooting

### Agent not available

1. `zabbix_get -s <ip> -k agent.ping` from the server or the proxy that monitors the host (not from your laptop).
2. Firewall on `10050` (passive) or `10051` towards the server/proxy (active).
3. `Server=` / `ServerActive=` in the agent config: the proxy address if the host is monitored by a proxy.
4. Active checks: `Hostname=` in the agent config must match the host name in Zabbix, letter for letter.
5. Encryption: PSK identity and key identical on both sides.

### "Less than 25% remaining" / cache full

Grow the cache named in the message (`ZBX_CACHESIZE`, `ZBX_HISTORYCACHESIZE`, `ZBX_VALUECACHESIZE`) and restart.
*Monitoring > Hosts > Zabbix server > Dashboards* shows the cache and process usage.

### Busy pollers / growing queue

*Administration > Queue*: if items wait, raise the matching `ZBX_START*` (pollers, SNMP pollers, preprocessors)
or move the load to a proxy. Unreachable hosts block pollers: fix or disable them.

### SNMP item not supported

```bash
snmpwalk -v2c -c <community> -On <device_ip> <oid>     # from the server/proxy container host
```

`Timeout` = ACL or community on the device; `No Such Object` = wrong OID or MIB root for that firmware.
