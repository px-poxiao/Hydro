#!/bin/bash
set -euo pipefail
# Requires the packaged worker, Node.js, go-judge, and the private account password.
test -s /etc/rjoi/spot.secret
test -x /usr/bin/pypy3
test -x /usr/bin/g++-14
test -x /opt/rjoi/node/bin/node
test -x /opt/rjoi/worker/sandbox-1.14.2/go-judge
getent passwd rjoi-judge >/dev/null || useradd -r -d /var/lib/rjoi-judge -s /usr/sbin/nologin rjoi-judge
install -d -m 0700 -o rjoi-judge -g rjoi-judge /var/lib/rjoi-judge{,/cache,/tmp}
install -d -m 0700 /var/lib/rjoi-sandbox
cat >/opt/rjoi/prepare <<'EOF'
#!/bin/bash
set -eu
umask 077
n=$(nproc)
m=$(awk '/MemTotal/{print int(($2-524288)/786432)}' /proc/meminfo)
if (( n > m )); then n=$m; fi
if (( n < 1 )); then n=1; fi
install -d -m 0750 -g rjoi-judge /run/rjoi
echo "SLOTS=$n" >/run/rjoi/slots
id=$(cat /var/lib/cloud/data/instance-id 2>/dev/null || true)
if [[ -z "$id" || "$id" = iid-datasource-none ]]; then id=$(cat /sys/class/dmi/id/product_uuid); fi
echo "HYDRO_SPOT_ID=$(printf '%s' "$id" | sha256sum | cut -c1-32)" >>/run/rjoi/slots
cat >/run/rjoi/judge.yaml <<YAML
hosts:
  rjoi:
    type: hydro
    server_url: https://rjoi.cn/
    uname: rjoi-spot
    password: '$(cat /etc/rjoi/spot.secret)'
    concurrency: $n
    lang: ["c","cc","cc.cc98","cc.cc98o2","cc.cc11","cc.cc11o2","cc.cc14","cc.cc14o2","cc.cc17","cc.cc17o2","cc.cc20","cc.cc20o2","cc.cc23","cc.cc23o2","py.py3","py.pypy3"]
sandbox_host: http://127.0.0.1:5050
cache_dir: /var/lib/rjoi-judge/cache
tmp_dir: /var/lib/rjoi-judge/tmp
parallelism: $n
concurrency: $n
singleTaskParallelism: 1
memoryMax: 512m
stdio_size: 16m
processLimit: 32
total_time_limit: 600
env: |
  PATH=/usr/bin:/bin
  HOME=/w
YAML
chown root:rjoi-judge /run/rjoi/judge.yaml
chmod 640 /run/rjoi/judge.yaml
EOF
chmod 750 /opt/rjoi/prepare
cat >/etc/systemd/system/rjoi-prepare.service <<'EOF'
[Unit]
Description=Prepare RJOI ECS worker configuration
After=cloud-init.service network-online.target
[Service]
Type=oneshot
ExecStart=/opt/rjoi/prepare
RemainAfterExit=yes
EOF
cat >/etc/systemd/system/rjoi-sandbox.service <<'EOF'
[Unit]
Description=RJOI sandbox
Requires=rjoi-prepare.service
After=rjoi-prepare.service
[Service]
EnvironmentFile=/run/rjoi/slots
WorkingDirectory=/var/lib/rjoi-sandbox
ExecStart=/opt/rjoi/worker/sandbox-1.14.2/go-judge -http-addr=127.0.0.1:5050 -no-fallback -container-cred-start=65536 -parallelism=${SLOTS} -pre-fork=${SLOTS} -cgroup-prefix=rjoi-judge -dir=/var/lib/rjoi-sandbox -file-timeout=10m -tmp-fs-param=size=96m,nr_inodes=4k -src-prefix=/var/lib/rjoi-judge/cache,/var/lib/rjoi-judge/tmp,/opt/rjoi/worker/packages/hydrojudge/vendor/testlib/testlib.h -release
Delegate=yes
IPAddressDeny=any
IPAddressAllow=localhost
Restart=always
RestartSec=5
EOF
cat >/etc/systemd/system/rjoi-judge.service <<'EOF'
[Unit]
Description=RJOI ECS spot judge
After=rjoi-sandbox.service network-online.target
Wants=rjoi-sandbox.service network-online.target
Requires=rjoi-prepare.service
After=rjoi-prepare.service
[Service]
User=rjoi-judge
Group=rjoi-judge
WorkingDirectory=/opt/rjoi/worker
Environment=HOME=/var/lib/rjoi-judge
Environment=PATH=/opt/rjoi/node/bin:/usr/bin:/bin
Environment=NODE_ENV=production
Environment=HYDRO_ALIYUN_SPOT=1
EnvironmentFile=/run/rjoi/slots
Environment=CONFIG_FILE=/run/rjoi/judge.yaml
ExecStart=/opt/rjoi/node/bin/node --unhandled-rejections=strict packages/hydrojudge/bin/hydrojudge.js
Restart=always
RestartSec=10
NoNewPrivileges=yes
PrivateTmp=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=/var/lib/rjoi-judge
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable --now rjoi-judge.service
