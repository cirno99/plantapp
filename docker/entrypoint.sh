#!/bin/sh
# 启动入口：修正好挂载数据目录权限后，以 UID 1000 运行 Node 服务。
set -eu

DATA_DIR="${DATA_DIR:-/app/data}"
mkdir -p "$DATA_DIR"

if [ "$(id -u)" = "0" ]; then
	chown -R 1000:1000 "$DATA_DIR" 2>/dev/null || true
	exec setpriv --reuid=1000 --regid=1000 --clear-groups "$@"
fi

exec "$@"
