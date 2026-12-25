#!/usr/bin/env bash
# ============================================================================
# 构建花间（PlantApp）镜像
#
# 用法：
#   scripts/build-image.sh           # 构建 plantapp:<VERSION> 与 plantapp:latest
#   scripts/build-image.sh --gzip    # 额外导出 plantapp-<VERSION>.tar.gz
#
# 可覆盖的环境变量：
#   IMAGE_REPO  镜像仓库名（默认 plantapp）
# ============================================================================
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

IMAGE_REPO="${IMAGE_REPO:-plantapp}"
VERSION_FILE="$ROOT/VERSION"

info() { printf '\033[1;34m==>\033[0m %s\n' "$*"; }
ok()   { printf '\033[1;32m  ✓\033[0m %s\n' "$*"; }
die()  { printf '\033[1;31m错误：\033[0m %s\n' "$*" >&2; exit 1; }

EXPORT_GZIP=false
for arg in "$@"; do
	case "$arg" in
		--gzip) EXPORT_GZIP=true ;;
		-h|--help)
			sed -n '2,10p' "$0"
			exit 0
			;;
		*) die "未知参数：$arg（可用参数：--gzip）" ;;
	esac
done

[[ -f "$VERSION_FILE" ]] || die "缺少 $VERSION_FILE"
VERSION="$(tr -d '[:space:]' < "$VERSION_FILE")"
[[ -n "$VERSION" ]] || die "VERSION 文件为空"

command -v docker >/dev/null || die "未找到 docker 命令"
[[ -f "$ROOT/Dockerfile" ]] || die "缺少 Dockerfile"

info "构建镜像 $IMAGE_REPO:$VERSION（同时更新 latest）"
docker build \
	--tag "${IMAGE_REPO}:${VERSION}" \
	--tag "${IMAGE_REPO}:latest" \
	--file "$ROOT/Dockerfile" \
	"$ROOT"
ok "镜像构建完成：${IMAGE_REPO}:${VERSION}"

if [[ "$EXPORT_GZIP" == true ]]; then
	command -v gzip >/dev/null || die "未找到 gzip 命令"
	TARBALL="$ROOT/${IMAGE_REPO}-${VERSION}.tar.gz"
	info "导出镜像包 ${TARBALL}"
	docker save "${IMAGE_REPO}:${VERSION}" | gzip -c > "$TARBALL"
	ok "已生成：$TARBALL（$(du -h "$TARBALL" | cut -f1)）"
fi
