require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const path = require('path');

// 导入自定义模块
const logger = require('./config/logger');
const database = require('./config/database');
const errorHandler = require('./middleware/errorHandler');
const authMiddleware = require('./middleware/auth');

// 导入路由
const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const dataSourceRoutes = require('./routes/dataSources');
const diaryRoutes = require('./routes/diaries');
const manualEntryRoutes = require('./routes/manualEntries');
const voiceRoutes = require('./routes/voices');
const tagRoutes = require('./routes/tags');
const statsRoutes = require('./routes/stats');

// 导入定时任务服务
const cronService = require('./services/cronService');

// 创建Express应用
const app = express();

// ==================== 中间件配置 ====================

// 安全中间件
app.use(helmet());

// CORS配置
app.use(cors({
  origin: process.env.CORS_ORIGIN || 'http://localhost:8080',
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// 请求体解析
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 响应压缩
app.use(compression());

// HTTP请求日志
const morganStream = {
  write: (message) => logger.http(message.trim())
};
app.use(morgan('combined', { stream: morganStream }));

// 速率限制
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15分钟
  max: 100, // 每个IP最多100个请求
  message: {
    success: false,
    message: '请求过于频繁，请稍后再试'
  },
  standardHeaders: true,
  legacyHeaders: false
});
app.use('/api/', limiter);

// 静态文件服务
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));
app.use('/public', express.static(path.join(__dirname, '../public')));

// ==================== 路由配置 ====================

// 健康检查
app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: '服务运行正常',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// API路由
app.use('/api/auth', authRoutes);
app.use('/api/users', authMiddleware, userRoutes);
app.use('/api/data-sources', authMiddleware, dataSourceRoutes);
app.use('/api/diaries', authMiddleware, diaryRoutes);
app.use('/api/manual-entries', authMiddleware, manualEntryRoutes);
app.use('/api/voices', authMiddleware, voiceRoutes);
app.use('/api/tags', authMiddleware, tagRoutes);
app.use('/api/stats', authMiddleware, statsRoutes);

// 前端静态文件（生产环境）
if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../frontend')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../frontend/index.html'));
  });
}

// 404处理
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: '请求的资源不存在'
  });
});

// 错误处理中间件
app.use(errorHandler);

// ==================== 服务器启动 ====================

const PORT = process.env.PORT || 3000;

// 初始化数据库并启动服务器
const startServer = async () => {
  try {
    // 初始化数据库
    await database.initialize();
    logger.info('数据库初始化成功');

    // 初始化定时任务
    cronService.initialize();
    logger.info('定时任务初始化成功');

    // 启动服务器
    const server = app.listen(PORT, () => {
      logger.info(`服务器运行在端口 ${PORT}`);
      logger.info(`环境: ${process.env.NODE_ENV || 'development'}`);
      logger.info(`健康检查: http://localhost:${PORT}/health`);
    });

    // 优雅关闭
    const gracefulShutdown = (signal) => {
      logger.info(`收到 ${signal} 信号，开始优雅关闭...`);
      server.close(() => {
        logger.info('HTTP服务器已关闭');
        database.close();
        logger.info('数据库连接已关闭');
        process.exit(0);
      });

      // 超时强制关闭
      setTimeout(() => {
        logger.error('优雅关闭超时，强制退出');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // 未捕获异常处理
    process.on('uncaughtException', (error) => {
      logger.error('未捕获的异常:', error);
      gracefulShutdown('uncaughtException');
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('未处理的Promise拒绝:', reason);
    });

  } catch (error) {
    logger.error('服务器启动失败:', error);
    process.exit(1);
  }
};

startServer();

module.exports = app;