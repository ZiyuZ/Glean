# ============================================
# Stage 1: 构建前端
# ============================================
# (locked at 2026-12-18)
# FROM oven/bun:1 AS frontend-builder
FROM oven/bun@sha256:3aa040e5445efa09d75bb428a64ba50db13e2b3ac9b6b0c7f145615f62b2ee18 AS frontend-builder


WORKDIR /app

# 复制前端依赖文件
COPY frontend/package.json frontend/bun.lock ./

# 安装依赖
RUN bun install --frozen-lockfile

# 复制前端源代码
COPY frontend/ ./

# 构建前端
RUN bun run build

# ============================================
# Stage 2: 运行后端（包含前端静态文件）
# ============================================
# (locked at 2026-12-18)
# FROM ghcr.io/astral-sh/uv:python3.14-alpine AS runtime
FROM ghcr.io/astral-sh/uv:python3.14-alpine@sha256:cab54a0cebc90093b3b67c42a78b95f5ac1cc66432f1be96a59ae749029d6463 AS runtime

WORKDIR /app

# 安装系统依赖（用于健康检查）
RUN apk add --no-cache curl

# 复制后端依赖文件
COPY backend/pyproject.toml backend/uv.lock ./

# 安装 Python 依赖
RUN uv sync --frozen --no-dev

# 复制后端源代码
COPY backend/ ./

# 从 Stage 1 复制前端构建产物
COPY --from=frontend-builder /app/dist ./frontend/dist

# 暴露端口
EXPOSE 8000

# 设置环境变量（默认值，可通过 docker-compose 覆盖）
ENV PYTHONUNBUFFERED=1 \
    DATA_DIR=/app/data \
    APP_ENV=production

# 启动应用
CMD ["uv", "run", "fastapi", "run", "src/main.py", "--host", "0.0.0.0", "--port", "8000"]
