const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');
const logger = require('./logger');

class DatabaseManager {
  constructor() {
    this.db = null;
    this.dbPath = process.env.DB_PATH || './data/time-machine.db';
  }

  // 初始化数据库连接
  async initialize() {
    try {
      // 确保数据目录存在
      const dbDir = path.dirname(this.dbPath);
      if (!fs.existsSync(dbDir)) {
        fs.mkdirSync(dbDir, { recursive: true });
      }

      // 创建数据库连接
      this.db = new Database(this.dbPath, {
        verbose: process.env.NODE_ENV === 'development' ? (msg) => logger.debug(msg) : null
      });

      // 启用WAL模式提高性能
      this.db.pragma('journal_mode = WAL');
      this.db.pragma('foreign_keys = ON');
      this.db.pragma('busy_timeout = 5000');

      // 创建表结构
      this.createTables();

      logger.info('数据库连接成功');
      return this.db;
    } catch (error) {
      logger.error('数据库连接失败:', error);
      throw error;
    }
  }

  // 创建所有表
  createTables() {
    const tables = [
      // 用户表
      `CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username VARCHAR(50) NOT NULL UNIQUE,
        email VARCHAR(100) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        avatar_url VARCHAR(500),
        timezone VARCHAR(50) DEFAULT 'Asia/Shanghai',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`,

      // 数据源配置表
      `CREATE TABLE IF NOT EXISTS data_sources (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        type VARCHAR(50) NOT NULL,
        name VARCHAR(100) NOT NULL,
        config TEXT NOT NULL,
        is_active BOOLEAN DEFAULT 1,
        last_sync_at DATETIME,
        sync_frequency VARCHAR(20) DEFAULT 'daily',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,

      // 原始数据表
      `CREATE TABLE IF NOT EXISTS raw_data (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        source_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        data_type VARCHAR(50) NOT NULL,
        content TEXT NOT NULL,
        metadata TEXT,
        captured_at DATETIME NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (source_id) REFERENCES data_sources(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,

      // 日记表
      `CREATE TABLE IF NOT EXISTS diaries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        date DATE NOT NULL,
        title VARCHAR(200),
        content_md TEXT,
        content_html TEXT,
        summary TEXT,
        mood_score INTEGER CHECK(mood_score >= 1 AND mood_score <= 5),
        weather VARCHAR(50),
        location VARCHAR(200),
        is_auto_generated BOOLEAN DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(user_id, date)
      )`,

      // 手动补充表
      `CREATE TABLE IF NOT EXISTS manual_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        diary_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        content TEXT NOT NULL,
        entry_type VARCHAR(20) DEFAULT 'text',
        voice_url VARCHAR(500),
        voice_transcript TEXT,
        photo_url VARCHAR(500),
        link_url VARCHAR(500),
        position INTEGER DEFAULT 0,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (diary_id) REFERENCES diaries(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )`,

      // 标签表
      `CREATE TABLE IF NOT EXISTS tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name VARCHAR(50) NOT NULL,
        user_id INTEGER NOT NULL,
        color VARCHAR(7) DEFAULT '#3B82F6',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        UNIQUE(user_id, name)
      )`,

      // 日记标签关联表
      `CREATE TABLE IF NOT EXISTS diary_tags (
        diary_id INTEGER NOT NULL,
        tag_id INTEGER NOT NULL,
        PRIMARY KEY (diary_id, tag_id),
        FOREIGN KEY (diary_id) REFERENCES diaries(id) ON DELETE CASCADE,
        FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
      )`,

      // 语音记录表
      `CREATE TABLE IF NOT EXISTS voice_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        diary_id INTEGER,
        audio_url VARCHAR(500) NOT NULL,
        duration_seconds INTEGER,
        transcript TEXT,
        transcript_confidence REAL,
        language VARCHAR(10) DEFAULT 'zh-CN',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (diary_id) REFERENCES diaries(id) ON DELETE SET NULL
      )`
    ];

    // 创建索引
    const indexes = [
      'CREATE INDEX IF NOT EXISTS idx_users_email ON users(email)',
      'CREATE INDEX IF NOT EXISTS idx_users_username ON users(username)',
      'CREATE INDEX IF NOT EXISTS idx_data_sources_user_id ON data_sources(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_data_sources_type ON data_sources(type)',
      'CREATE INDEX IF NOT EXISTS idx_raw_data_source_id ON raw_data(source_id)',
      'CREATE INDEX IF NOT EXISTS idx_raw_data_user_id ON raw_data(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_raw_data_captured_at ON raw_data(captured_at)',
      'CREATE INDEX IF NOT EXISTS idx_raw_data_data_type ON raw_data(data_type)',
      'CREATE INDEX IF NOT EXISTS idx_diaries_user_id ON diaries(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_diaries_date ON diaries(date)',
      'CREATE INDEX IF NOT EXISTS idx_diaries_user_date ON diaries(user_id, date)',
      'CREATE INDEX IF NOT EXISTS idx_manual_entries_diary_id ON manual_entries(diary_id)',
      'CREATE INDEX IF NOT EXISTS idx_manual_entries_user_id ON manual_entries(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_tags_user_id ON tags(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_voice_records_user_id ON voice_records(user_id)',
      'CREATE INDEX IF NOT EXISTS idx_voice_records_diary_id ON voice_records(diary_id)'
    ];

    // 执行创建表
    const createTable = this.db.transaction(() => {
      tables.forEach(sql => {
        this.db.exec(sql);
      });
      indexes.forEach(sql => {
        this.db.exec(sql);
      });
    });

    createTable();
    logger.info('数据库表创建完成');
  }

  // 获取数据库实例
  getDb() {
    if (!this.db) {
      throw new Error('数据库未初始化，请先调用 initialize()');
    }
    return this.db;
  }

  // 关闭数据库连接
  close() {
    if (this.db) {
      this.db.close();
      logger.info('数据库连接已关闭');
    }
  }

  // 备份数据库
  async backup(backupPath) {
    try {
      await this.db.backup(backupPath);
      logger.info(`数据库备份成功: ${backupPath}`);
    } catch (error) {
      logger.error('数据库备份失败:', error);
      throw error;
    }
  }

  // 执行事务
  transaction(fn) {
    return this.db.transaction(fn)();
  }

  // 准备SQL语句
  prepare(sql) {
    return this.db.prepare(sql);
  }

  // 执行SQL
  exec(sql) {
    return this.db.exec(sql);
  }
}

// 创建单例实例
const database = new DatabaseManager();

module.exports = database;