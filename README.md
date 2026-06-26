# ⏰ 个人时光机 - Personal Time Machine

> 记录每一天，回忆每一刻

一个自动化个人日记系统，每天自动抓取你指定的数据源（微信运动、GitHub提交等），生成每日日记，并可手动补充。

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Node](https://img.shields.io/badge/node-%3E%3D18.0.0-green.svg)
![Docker](https://img.shields.io/badge/docker-supported-blue.svg)

## ✨ 功能特点

### 🤖 自动化日记生成
- **微信运动**：自动获取每日步数数据
- **GitHub**：追踪代码提交、Issue、PR等活动
- **手机相册**：获取每日拍摄的照片（需客户端配合）
- **自定义数据源**：通过API获取任何你想要的数据

### 📝 丰富的日记功能
- Markdown编辑器，支持实时预览
- 语音记录，支持语音转文字
- 心情评分（1-5分，带表情）
- 标签管理，方便分类
- 天气和位置记录
- 手动补充功能

### 📊 数据可视化
- 仪表盘，一目了然
- 心情趋势图
- 词云分析
- 日历视图
- 月度/年度报告

### 🔒 安全可靠
- JWT认证
- 密码加密存储
- 数据本地存储，隐私安全
- 定时自动备份

## 🚀 快速开始

### 方式一：Docker部署（推荐）

#### 1. 克隆项目
```bash
git clone https://github.com/yourusername/time-machine.git
cd time-machine
```

#### 2. 配置环境变量
```bash
# 复制环境变量模板
cp .env.example .env

# 编辑.env文件，配置你的API密钥
# 必须修改：JWT_SECRET（改为随机强密钥）
nano .env
```

#### 3. 一键启动
```bash
# 启动所有服务
docker-compose up -d

# 查看日志
docker-compose logs -f

# 停止服务
docker-compose down
```

#### 4. 访问应用
- 前端：http://localhost:8080
- API：http://localhost:3000
- 健康检查：http://localhost:3000/health

### 方式二：本地开发

#### 1. 安装依赖
```bash
# 后端依赖
cd backend
npm install

# 前端无需安装依赖（纯静态文件）
```

#### 2. 配置环境变量
```bash
# 复制环境变量
cp .env.example .env

# 修改.env，设置JWT_SECRET等
```

#### 3. 启动服务
```bash
# 启动后端（开发模式，支持热重载）
cd backend
npm run dev

# 前端直接用浏览器打开 frontend/index.html
# 或使用简单HTTP服务器
cd frontend
python -m http.server 8080
```

## 📁 项目结构

```
time-machine/
├── backend/                    # 后端服务
│   ├── config/                 # 配置文件
│   │   ├── database.js        # 数据库连接
│   │   └── logger.js          # 日志配置
│   ├── controllers/            # 控制器
│   │   ├── authController.js  # 认证
│   │   ├── diaryController.js # 日记
│   │   └── ...
│   ├── middleware/             # 中间件
│   │   ├── auth.js           # JWT认证
│   │   ├── errorHandler.js   # 错误处理
│   │   └── validate.js       # 请求验证
│   ├── models/                # 数据模型（使用SQLite）
│   ├── routes/                # 路由定义
│   │   ├── auth.js           # 认证路由
│   │   ├── diaries.js        # 日记路由
│   │   └── ...
│   ├── services/              # 业务逻辑
│   │   ├── dataSourceService.js # 数据源服务
│   │   ├── diaryService.js      # 日记生成
│   │   ├── markdownService.js   # Markdown处理
│   │   ├── voiceService.js      # 语音转文字
│   │   └── cronService.js       # 定时任务
│   ├── app.js                 # 应用入口
│   └── package.json           # 依赖配置
├── frontend/                   # 前端代码
│   ├── css/                   # 样式文件
│   ├── js/                    # JavaScript
│   └── index.html             # 主页面
├── tests/                     # 测试文件
│   └── unit.test.js          # 单元测试
├── docs/                      # 文档
│   └── ARCHITECTURE.md       # 架构设计
├── docker-compose.yml         # Docker编排
├── Dockerfile                 # Docker镜像
├── nginx.conf                 # Nginx配置
├── .env.example               # 环境变量模板
└── README.md                  # 本文件
```

## 🔧 配置说明

### 数据源配置

#### GitHub数据源
1. 访问 GitHub Settings -> Developer settings -> Personal access tokens
2. 创建新token，勾选 `repo` 和 `read:user` 权限
3. 在应用中添加GitHub数据源，填入token和用户名

#### 微信运动数据源
1. 需要微信公众号或小程序的AppID和AppSecret
2. 配置用户OpenID
3. 注意：需要企业认证才能获取运动数据

#### 百度语音API（语音转文字）
1. 访问 https://ai.baidu.com/tech/speech
2. 创建应用，获取API Key和Secret Key
3. 配置到.env文件

### 定时任务配置

默认配置：
- 凌晨1点：同步所有数据源
- 凌晨2点：生成自动日记
- 凌晨3点：数据库备份
- 每周日凌晨4点：清理过期数据

可在 `backend/services/cronService.js` 中修改。

## 📖 API文档

### 认证
```bash
# 注册
POST /api/auth/register
{
  "username": "testuser",
  "email": "test@example.com",
  "password": "StrongPass123!",
  "confirmPassword": "StrongPass123!"
}

# 登录
POST /api/auth/login
{
  "email": "test@example.com",
  "password": "StrongPass123!"
}

# 获取当前用户
GET /api/auth/me
Authorization: Bearer <token>
```

### 日记
```bash
# 获取日记列表
GET /api/diaries?page=1&limit=20

# 获取今日日记
GET /api/diaries/today

# 创建日记
POST /api/diaries
{
  "date": "2024-01-15",
  "title": "我的一天",
  "content_md": "# 今天发生了...",
  "mood_score": 4,
  "weather": "晴天",
  "location": "北京"
}

# 生成自动日记
POST /api/diaries/generate
{
  "date": "2024-01-15"
}
```

### 数据源
```bash
# 添加GitHub数据源
POST /api/data-sources
{
  "type": "github",
  "name": "我的GitHub",
  "config": {
    "token": "ghp_xxxx",
    "username": "your-username"
  }
}

# 手动同步数据
POST /api/data-sources/1/sync
```

## 🧪 测试

```bash
# 运行所有测试
npm test

# 运行测试并查看覆盖率
npm test -- --coverage

# 监听模式（开发时使用）
npm run test:watch
```

## 🔍 故障排除

### 常见问题

**Q: Docker启动失败？**
```bash
# 检查Docker是否运行
docker info

# 查看详细日志
docker-compose logs backend

# 重新构建镜像
docker-compose build --no-cache
```

**Q: 数据库错误？**
```bash
# 检查数据目录权限
ls -la backend/data/

# 重置数据库（会丢失数据！）
rm backend/data/time-machine.db
docker-compose restart backend
```

**Q: API调用失败？**
```bash
# 检查后端健康状态
curl http://localhost:3000/health

# 查看API日志
docker-compose logs -f backend
```

**Q: 前端无法连接API？**
- 检查CORS配置
- 确认API地址配置正确
- 检查浏览器控制台错误

## 🤝 贡献

欢迎贡献！请遵循以下步骤：

1. Fork本项目
2. 创建功能分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 创建Pull Request

### 开发规范

- 使用ESLint进行代码规范检查
- 提交前运行测试
- 保持代码注释清晰
- 遵循现有代码风格

## 📄 许可证

本项目采用 MIT 许可证 - 查看 [LICENSE](LICENSE) 文件了解详情

## 🙏 致谢

- [Express.js](https://expressjs.com/) - 后端框架
- [better-sqlite3](https://github.com/WiseLibs/better-sqlite3) - SQLite数据库
- [marked](https://github.com/markedjs/marked) - Markdown解析
- [highlight.js](https://highlightjs.org/) - 代码高亮
- [node-cron](https://github.com/node-cron/node-cron) - 定时任务

## 📞 联系方式

- 项目链接：https://github.com/yourusername/time-machine
- 问题反馈：https://github.com/yourusername/time-machine/issues

---

**享受记录生活的乐趣！** ⏰✨