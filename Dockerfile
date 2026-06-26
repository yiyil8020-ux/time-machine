# Dockerfile - 个人时光机后端
# 多阶段构建，优化镜像大小

# ==================== 阶段1: 安装依赖 ====================
FROM node:18-alpine AS deps

# 设置工作目录
WORKDIR /app

# 复制 package.json 和 package-lock.json
COPY backend/package*.json ./

# 安装生产依赖（不安装开发依赖）
RUN npm ci --only=production && npm cache clean --force

# ==================== 阶段2: 构建应用 ====================
FROM node:18-alpine AS builder

WORKDIR /app

# 复制所有后端文件
COPY backend/ ./

# 复制依赖
COPY --from=deps /app/node_modules ./node_modules

# ==================== 阶段3: 生产镜像 ====================
FROM node:18-alpine AS production

# 创建非root用户（安全最佳实践）
RUN addgroup -g 1001 -S appgroup && \
    adduser -S appuser -u 1001 -G appgroup

# 设置工作目录
WORKDIR /app

# 从构建阶段复制文件
COPY --from=builder /app .

# 创建必要的目录
RUN mkdir -p /app/data /app/logs /app/uploads /app/backups && \
    chown -R appuser:appgroup /app

# 切换到非root用户
USER appuser

# 暴露端口
EXPOSE 3000

# 健康检查
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://localhost:3000/health || exit 1

# 启动命令
CMD ["node", "app.js"]