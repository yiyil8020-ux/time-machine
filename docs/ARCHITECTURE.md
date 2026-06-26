# 个人时光机 - 系统架构设计文档

## 1. 系统架构概述

### 1.1 整体架构图描述

```
┌─────────────────────────────────────────────────────────────────┐
│                        客户端 (浏览器)                           │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │  日记查看   │  │  手动补充   │  │  设置管理   │             │
│  └─────────────┘  └─────────────┘  └─────────────┘             │
└───────────────────────────┬─────────────────────────────────────┘
                            │ HTTP/HTTPS
┌───────────────────────────▼─────────────────────────────────────┐
│                    API 网关 / 反向代理                           │
│                         (Nginx)                                 │
└───────────────────────────┬─────────────────────────────────────┘
                            │
┌───────────────────────────▼─────────────────────────────────────┐
│                      后端服务 (Node.js)                         │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │   路由层    │  │  控制器层   │  │   服务层    │             │
│  └─────────────┘  └─────────────┘  └─────────────┘             │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │   模型层    │  │  定时任务   │  │  数据抓取   │             │
│  └─────────────┘  └─────────────┘  └─────────────┘             │
└───────────────────────────┬─────────────────────────────────────┘
                            │
┌───────────────────────────▼─────────────────────────────────────┐
│                      数据存储层                                 │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │   SQLite    │  │ 文件存储   │  │   缓存      │             │
│  │  (主数据库) │  │ (Markdown) │  │  (Redis)    │             │
│  └─────────────┘  └─────────────┘  └─────────────┘             │
└─────────────────────────────────────────────────────────────────┘
                            │
┌───────────────────────────▼─────────────────────────────────────┐
│                    外部数据源 API                               │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐             │
│  │  微信运动   │  │   GitHub    │  │  手机相册   │             │
│  │    API      │  │    API      │  │    API      │             │
│  └─────────────┘  └─────────────┘  └─────────────┘             │
└─────────────────────────────────────────────────────────────────┘
```

### 1.2 数据流说明

1. **数据采集流**：
   - 定时任务触发 → 数据抓取服务 → 外部API → 原始数据存储
   - 频率：每日凌晨1点执行，抓取前一天数据

2. **日记生成流**：
   - 原始数据 → 数据转换服务 → Markdown生成 → 文件存储 + 数据库索引

3. **用户交互流**：
   - 前端请求 → API路由 → 控制器 → 服务层 → 数据库 → 响应

## 2. 技术选型及理由

### 2.1 后端技术栈

| 技术 | 选型 | 理由 |
|------|------|------|
| **运行时** | Node.js 18 LTS | 异步非阻塞I/O，适合处理大量API调用；npm生态丰富 |
| **Web框架** | Express.js | 轻量、灵活、中间件生态成熟 |
| **数据库** | SQLite | 零配置、单文件、适合个人项目；通过better-sqlite3获得同步API |
| **ORM** | 直接SQL | 项目简单，避免ORM overhead；SQL可读性好 |
| **定时任务** | node-cron | 轻量级，支持cron表达式，内存占用小 |
| **HTTP客户端** | axios | 支持Promise、拦截器、请求取消 |
| **日志** | winston | 结构化日志、多传输、日志级别 |
| **验证** | joi | 声明式验证、错误消息友好 |
| **Markdown** | marked + highlight.js | 语法高亮、扩展性好 |

### 2.2 前端技术栈

| 技术 | 选型 | 理由 |
|------|------|------|
| **HTML5** | 原生 | 无框架依赖，加载快 |
| **CSS3** | CSS变量 + Flexbox/Grid | 现代布局，响应式设计 |
| **JavaScript** | ES6+ | 模块化、async/await、Fetch API |
| **构建工具** | 无 | 个人项目无需复杂构建 |
| **UI库** | 无 | 定制化设计，减少依赖 |

### 2.3 部署技术栈

| 技术 | 选型 | 理由 |
|------|------|------|
| **容器化** | Docker | 环境一致性、易于部署 |
| **编排** | Docker Compose | 本地开发、单机部署足够 |
| **反向代理** | Nginx | 高性能、配置灵活 |
| **SSL** | Let's Encrypt | 免费、自动续期 |

## 3. 数据库表结构设计

### 3.1 ER图描述

```
┌─────────────┐       ┌─────────────┐       ┌─────────────┐
│   users     │       │ data_sources│       │  raw_data   │
├─────────────┤       ├─────────────┤       ├─────────────┤
│ id (PK)     │◄──┐   │ id (PK)     │◄──┐   │ id (PK)     │
│ username    │   │   │ user_id(FK) │   │   │ source_id   │
│ email       │   │   │ type        │   │   │ (FK)        │
│ password_hash│   │   │ name        │   │   │ user_id(FK) │
│ created_at  │   │   │ config      │   │   │ data_type   │
│ updated_at  │   │   │ is_active   │   │   │ content     │
└─────────────┘   │   │ created_at  │   │   │ captured_at │
                  │   └─────────────┘   │   │ created_at  │
                  │                     │   └─────────────┘
                  │   ┌─────────────┐   │           │
                  │   │  diaries    │   │           │
                  │   ├─────────────┤   │           │
                  └───┤ id (PK)     │   │           │
                      │ user_id(FK) │   │           │
                      │ date        │◄──┘           │
                      │ title       │               │
                      │ content_md  │               │
                      │ summary     │               │
                      │ mood_score  │               │
                      │ created_at  │               │
                      │ updated_at  │               │
                      └─────────────┘               │
                              │                     │
                              │   ┌─────────────┐   │
                              │   │manual_entries│   │
                              │   ├─────────────┤   │
                              └───┤ id (PK)     │   │
                                  │ diary_id(FK)│   │
                                  │ user_id(FK) │   │
                                  │ content     │   │
                                  │ entry_type  │   │
                                  │ created_at  │   │
                                  └─────────────┘   │
                                          │         │
                                          │   ┌─────────────┐
                                          │   │  tags       │
                                          │   ├─────────────┤
                                          └───┤ id (PK)     │
                                              │ name        │
                                              │ user_id(FK) │
                                              └─────────────┘
```

### 3.2 表结构详细定义

#### 3.2.1 用户表 (users)

```sql
CREATE TABLE users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username VARCHAR(50) NOT NULL UNIQUE,
    email VARCHAR(100) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    avatar_url VARCHAR(500),
    timezone VARCHAR(50) DEFAULT 'Asia/Shanghai',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_username ON users(username);
```

#### 3.2.2 数据源配置表 (data_sources)

```sql
CREATE TABLE data_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    type VARCHAR(50) NOT NULL, -- 'wechat_sport', 'github', 'photos', 'custom'
    name VARCHAR(100) NOT NULL,
    config TEXT NOT NULL, -- JSON格式存储API密钥、配置参数
    is_active BOOLEAN DEFAULT 1,
    last_sync_at DATETIME,
    sync_frequency VARCHAR(20) DEFAULT 'daily', -- 'daily', 'weekly', 'manual'
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_data_sources_user_id ON data_sources(user_id);
CREATE INDEX idx_data_sources_type ON data_sources(type);
```

#### 3.2.3 原始数据表 (raw_data)

```sql
CREATE TABLE raw_data (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    data_type VARCHAR(50) NOT NULL, -- 'steps', 'commits', 'photos', 'custom'
    content TEXT NOT NULL, -- JSON格式存储原始数据
    metadata TEXT, -- 额外元数据
    captured_at DATETIME NOT NULL, -- 数据实际产生时间
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (source_id) REFERENCES data_sources(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_raw_data_source_id ON raw_data(source_id);
CREATE INDEX idx_raw_data_user_id ON raw_data(user_id);
CREATE INDEX idx_raw_data_captured_at ON raw_data(captured_at);
CREATE INDEX idx_raw_data_data_type ON raw_data(data_type);
```

#### 3.2.4 日记表 (diaries)

```sql
CREATE TABLE diaries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    date DATE NOT NULL, -- YYYY-MM-DD格式
    title VARCHAR(200),
    content_md TEXT, -- Markdown格式日记内容
    content_html TEXT, -- 渲染后的HTML
    summary TEXT, -- AI生成的摘要
    mood_score INTEGER CHECK(mood_score >= 1 AND mood_score <= 5), -- 心情评分
    weather VARCHAR(50),
    location VARCHAR(200),
    is_auto_generated BOOLEAN DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, date) -- 每个用户每天只能有一篇日记
);

CREATE INDEX idx_diaries_user_id ON diaries(user_id);
CREATE INDEX idx_diaries_date ON diaries(date);
CREATE INDEX idx_diaries_user_date ON diaries(user_id, date);
```

#### 3.2.5 手动补充表 (manual_entries)

```sql
CREATE TABLE manual_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    diary_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,
    content TEXT NOT NULL,
    entry_type VARCHAR(20) DEFAULT 'text', -- 'text', 'voice', 'photo', 'link'
    voice_url VARCHAR(500), -- 语音文件URL
    voice_transcript TEXT, -- 语音转文字结果
    photo_url VARCHAR(500),
    link_url VARCHAR(500),
    position INTEGER DEFAULT 0, -- 在日记中的位置顺序
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (diary_id) REFERENCES diaries(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_manual_entries_diary_id ON manual_entries(diary_id);
CREATE INDEX idx_manual_entries_user_id ON manual_entries(user_id);
```

#### 3.2.6 标签表 (tags)

```sql
CREATE TABLE tags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(50) NOT NULL,
    user_id INTEGER NOT NULL,
    color VARCHAR(7) DEFAULT '#3B82F6', -- HEX颜色
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, name)
);

CREATE INDEX idx_tags_user_id ON tags(user_id);
```

#### 3.2.7 日记标签关联表 (diary_tags)

```sql
CREATE TABLE diary_tags (
    diary_id INTEGER NOT NULL,
    tag_id INTEGER NOT NULL,
    PRIMARY KEY (diary_id, tag_id),
    FOREIGN KEY (diary_id) REFERENCES diaries(id) ON DELETE CASCADE,
    FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
);
```

#### 3.2.8 语音记录表 (voice_records)

```sql
CREATE TABLE voice_records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    diary_id INTEGER,
    audio_url VARCHAR(500) NOT NULL,
    duration_seconds INTEGER,
    transcript TEXT,
    transcript_confidence REAL, -- 0-1之间的置信度
    language VARCHAR(10) DEFAULT 'zh-CN',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (diary_id) REFERENCES diaries(id) ON DELETE SET NULL
);

CREATE INDEX idx_voice_records_user_id ON voice_records(user_id);
CREATE INDEX idx_voice_records_diary_id ON voice_records(diary_id);
```

### 3.3 索引策略

1. **单列索引**：用于等值查询（user_id, date, type）
2. **复合索引**：用于多条件查询（user_id + date）
3. **覆盖索引**：常用查询字段组合，减少回表

### 3.4 数据完整性约束

1. **外键约束**：确保引用完整性
2. **唯一约束**：防止重复数据
3. **检查约束**：数据范围验证
4. **非空约束**：关键字段必填

## 4. 安全设计

### 4.1 认证与授权

- JWT令牌认证
- 密码bcrypt加密
- API速率限制
- CORS配置

### 4.2 数据安全

- 敏感配置加密存储
- SQL注入防护（参数化查询）
- XSS防护（输出编码）
- HTTPS强制

## 5. 性能优化

### 5.1 数据库优化

- 适当索引
- 查询优化
- 定期VACUUM

### 5.2 应用层优化

- 响应缓存
- 数据分页
- 懒加载

## 6. 监控与日志

### 6.1 日志策略

- 错误日志：ERROR级别
- 访问日志：HTTP请求
- 操作日志：关键业务操作

### 6.2 监控指标

- API响应时间
- 数据库查询时间
- 内存使用情况
- 定时任务执行状态

## 7. 扩展性设计

### 7.1 水平扩展

- 无状态服务设计
- 数据库读写分离
- 缓存层添加

### 7.2 功能扩展

- 插件式数据源
- 自定义日记模板
- AI摘要生成
- 多用户支持
