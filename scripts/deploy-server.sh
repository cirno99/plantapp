#!/usr/bin/env bash
# ============================================================================
# 花间（PlantApp）快速部署脚本
#
# 流程：
#   1. 写入 VERSION 并生成 compose 用的 .env
#   2. scripts/build-image.sh --gzip 构建并导出镜像包
#   3. scp 镜像包、.env、docker-compose.yml 到远端
#   4. 校验本地 / 远端 tar.gz 的 md5，不一致则重传
#   5. 远端 gunzip -c | docker load 加载镜像
#   6. 远端 docker compose up -d 更新容器，并清理旧镜像包
#
# 用法：
#   scripts/deploy-server.sh 0.1.0
#
# 可覆盖的环境变量（一般无需设置）：
#   DEPLOY_REMOTE      远端 ssh 别名（默认 pve-docker）
#   DEPLOY_REMOTE_DIR  远端目标目录（默认 /home/dpanel/compose/plantapp）
#   DEPLOY_MAX_RETRY   md5 校验失败时的最大重传次数（默认 5）
#   PLANTAPP_PORT      主机端口（默认 13100）
#   PLANT_TIME_SCALE   生长倍速（默认 10）
#   TZ                 时区（默认 Asia/Shanghai）
# ============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

REMOTE="${DEPLOY_REMOTE:-pve-docker}"
REMOTE_DIR="${DEPLOY_REMOTE_DIR:-/home/dpanel/compose/plantapp}"
REMOTE_DIR="${REMOTE_DIR%/}"
MAX_RETRY="${DEPLOY_MAX_RETRY:-5}"

info() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m  ✓\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m  !\033[0m %s\n' "$*" >&2; }
die()  { printf '\033[1;31m错误：\033[0m %s\n' "$*" >&2; exit 1; }

# ---- 参数校验 --------------------------------------------------------------
if [[ $# -ne 1 ]]; then
	die "用法：$(basename "$0") <版本号>，例如 $(basename "$0") 0.1.0"
fi
VERSION="$1"
if [[ ! "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
	die "版本号格式非法：$VERSION（应形如 0.1.0）"
fi

# ---- 前置检查 --------------------------------------------------------------
[[ -f "$ROOT/Dockerfile" ]] || die "缺少 Dockerfile"
[[ -f "$ROOT/docker-compose.yml" ]] || die "缺少 docker-compose.yml"
command -v docker >/dev/null || die "未找到 docker"
command -v scp >/dev/null || die "未找到 scp"
command -v ssh >/dev/null || die "未找到 ssh"
command -v md5sum >/dev/null || die "未找到 md5sum"

IMAGE_REPO="${IMAGE_REPO:-plantapp}"
TARBALL_NAME="${IMAGE_REPO}-${VERSION}.tar.gz"
TARBALL="$ROOT/$TARBALL_NAME"
ENV_FILE="$ROOT/.env"
COMPOSE_FILE="$ROOT/docker-compose.yml"

# ---- 1. 写入版本与 compose 环境文件 ---------------------------------------
info "写入 VERSION=$VERSION 与 .env"
printf '%s\n' "$VERSION" > "$ROOT/VERSION"
cat > "$ENV_FILE" <<EOF
PLANTAPP_VERSION=${VERSION}
PLANTAPP_PORT=${PLANTAPP_PORT:-13100}
PLANT_TIME_SCALE=${PLANT_TIME_SCALE:-10}
PLANTAPP_PASSCODE=${PLANTAPP_PASSCODE:-}
TZ=${TZ:-Asia/Shanghai}
EOF
ok "VERSION=$VERSION，主机端口 $(grep '^PLANTAPP_PORT=' "$ENV_FILE" | cut -d= -f2-)"

# ---- 2. 构建并导出镜像 -----------------------------------------------------
info "构建镜像：scripts/build-image.sh --gzip"
bash "$ROOT/scripts/build-image.sh" --gzip
[[ -f "$TARBALL" ]] || die "构建后未找到镜像包：$TARBALL"
ok "镜像包已生成：$TARBALL（$(du -h "$TARBALL" | cut -f1)）"

# ---- 3. 上传到远端 ---------------------------------------------------------
# 统一使用 -T 禁用 pty：ssh 配置里的 RequestTTY yes 会让远端输出混入 \r 等控制字符
info "上传到 $REMOTE:$REMOTE_DIR"
ssh -T "$REMOTE" "mkdir -p '$REMOTE_DIR'"
scp "$TARBALL" "$ENV_FILE" "$COMPOSE_FILE" "$REMOTE:$REMOTE_DIR/"
ok "上传完成"

# ---- 4. md5 校验（不一致则重传）-------------------------------------------
local_md5() { md5sum "$TARBALL" | awk '{print $1}'; }
remote_md5() {
	# 取第一个 32 位十六进制哈希，并剔除可能的 \r 等控制字符
	ssh -T "$REMOTE" "md5sum '$REMOTE_DIR/$TARBALL_NAME' 2>/dev/null | awk '{print \$1}'" 2>/dev/null \
		| tr -d '\r' | grep -oE '[0-9a-f]{32}' | head -n 1 || true
}

info "校验 md5"
LMD5="$(local_md5)"
RMD5="$(remote_md5)"
retry=0
while [[ "$LMD5" != "$RMD5" ]]; do
	warn "md5 不一致：本地=$LMD5 远端=${RMD5:-<无>}"
	retry=$((retry + 1))
	if (( retry > MAX_RETRY )); then
		die "已重传 $MAX_RETRY 次仍不一致，请检查网络或远端目录权限"
	fi
	info "第 $retry 次重传..."
	scp "$TARBALL" "$REMOTE:$REMOTE_DIR/"
	LMD5="$(local_md5)"
	RMD5="$(remote_md5)"
done
ok "md5 一致：$LMD5"

# ---- 5. 远端加载镜像并启动 -------------------------------------------------
info "在 $REMOTE 上加载镜像 ${IMAGE_REPO}:${VERSION}"
LOAD_OUT="$(ssh -T "$REMOTE" "gunzip -c '$REMOTE_DIR/$TARBALL_NAME' | docker load")" \
	|| die "远端 docker load 失败"
printf '%s\n' "$LOAD_OUT"
LOADED_REF="$(printf '%s\n' "$LOAD_OUT" | tr -d '\r' | sed -n 's/^Loaded image: //p' | head -n 1)"
if [[ -n "$LOADED_REF" && "$LOADED_REF" != "${IMAGE_REPO}:${VERSION}" ]]; then
	# 本地可能是 podman，导出的镜像名带 localhost/ 前缀，
	# 需要重标为 compose 里引用的名称，否则 compose 会去镜像仓库拉取而失败
	ssh -T "$REMOTE" "docker tag '$LOADED_REF' '${IMAGE_REPO}:${VERSION}' \
		&& docker tag '$LOADED_REF' '${IMAGE_REPO}:latest' \
		&& docker rmi '$LOADED_REF' >/dev/null"
	ok "镜像加载完成：$LOADED_REF → ${IMAGE_REPO}:${VERSION}"
else
	ok "镜像加载完成"
fi

info "启动 / 更新容器"
ssh -T "$REMOTE" "cd '$REMOTE_DIR' && docker compose up -d --remove-orphans"
ssh -T "$REMOTE" "rm -f '$REMOTE_DIR/$TARBALL_NAME'"
ok "已清理远端镜像包"

info "部署完成（版本 $VERSION）"
echo "  访问地址：http://<服务器地址>:${PLANTAPP_PORT:-13100}"
echo "  数据目录：$REMOTE:$REMOTE_DIR/data"
