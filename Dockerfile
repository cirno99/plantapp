# syntax=docker/dockerfile:1
# ============================================================================
# 花间（PlantApp）镜像
#   - 构建阶段：Node 26 + 编译工具，生成 SvelteKit 产物与生产依赖
#   - 运行阶段：debian:trixie-slim，仅包含 Node 运行时、构建产物和 SQLite 数据目录
# ============================================================================

FROM docker.io/library/node:26-trixie-slim AS builder

WORKDIR /app

# better-sqlite3 在没有预编译包时需要 node-gyp 现场编译
RUN apt-get update \
	&& apt-get install -y --no-install-recommends python3 make g++ \
	&& rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci

COPY . .
RUN npm run build && npm prune --omit=dev

# ----------------------------------------------------------------------------

FROM docker.io/library/debian:trixie-slim AS runtime

# Node 运行时需要的动态库、时区数据与 setpriv（入口脚本降权用）
RUN apt-get update \
	&& apt-get install -y --no-install-recommends ca-certificates libstdc++6 libatomic1 tzdata util-linux \
	&& rm -rf /var/lib/apt/lists/*

COPY --from=builder /usr/local/bin/node /usr/local/bin/node

WORKDIR /app

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/build ./build
COPY --from=builder /app/node_modules ./node_modules
COPY --chmod=755 docker/entrypoint.sh /usr/local/bin/entrypoint.sh

RUN mkdir -p /app/data && chown -R 1000:1000 /app/data

ENV NODE_ENV=production \
	DATA_DIR=/app/data \
	PORT=3000 \
	HOST=0.0.0.0 \
	PLANT_TIME_SCALE=10 \
	TZ=Asia/Shanghai

VOLUME ["/app/data"]
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
	CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["node", "build"]
