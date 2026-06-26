#!/usr/bin/env node

/**
 * 种子数据脚本
 * 用于创建测试数据
 * 
 * 使用方式：
 *   node scripts/seed.js
 */

require('dotenv').config();
const bcrypt = require('bcryptjs');
const database = require('../config/database');
const logger = require('../config/logger');

async function seed() {
  try {
    logger.info('开始创建种子数据...');

    // 初始化数据库
    await database.initialize();
    const db = database.getDb();

    // ==================== 创建测试用户 ====================
    logger.info('创建测试用户...');
    const passwordHash = await bcrypt.hash('TestPass123!', 10);
    
    const userResult = db.prepare(
      'INSERT OR IGNORE INTO users (username, email, password_hash, timezone) VALUES (?, ?, ?, ?)'
    ).run('testuser', 'test@example.com', passwordHash, 'Asia/Shanghai');

    const userId = userResult.lastInsertRowid || 1;
    logger.info(`用户创建成功，ID: ${userId}`);

    // ==================== 创建标签 ====================
    logger.info('创建标签...');
    const tags = [
      { name: '工作', color: '#3B82F6' },
      { name: '生活', color: '#10B981' },
      { name: '学习', color: '#8B5CF6' },
      { name: '运动', color: '#F59E0B' },
      { name: '旅行', color: '#EC4899' }
    ];

    const tagIds = [];
    for (const tag of tags) {
      const result = db.prepare(
        'INSERT OR IGNORE INTO tags (name, user_id, color) VALUES (?, ?, ?)'
      ).run(tag.name, userId, tag.color);
      tagIds.push(result.lastInsertRowid);
    }
    logger.info(`创建了 ${tagIds.length} 个标签`);

    // ==================== 创建数据源 ====================
    logger.info('创建示例数据源...');
    const dataSources = [
      {
        type: 'github',
        name: 'GitHub',
        config: JSON.stringify({
          token: 'demo-token',
          username: 'testuser'
        }),
        sync_frequency: 'daily'
      },
      {
        type: 'custom',
        name: '自定义API',
        config: JSON.stringify({
          api_url: 'https://api.example.com/data',
          api_key: 'demo-key'
        }),
        sync_frequency: 'daily'
      }
    ];

    for (const ds of dataSources) {
      db.prepare(
        'INSERT OR IGNORE INTO data_sources (user_id, type, name, config, sync_frequency) VALUES (?, ?, ?, ?, ?)'
      ).run(userId, ds.type, ds.name, ds.config, ds.sync_frequency);
    }
    logger.info(`创建了 ${dataSources.length} 个数据源`);

    // ==================== 创建示例日记 ====================
    logger.info('创建示例日记...');
    const today = new Date();
    const diaries = [];

    for (let i = 0; i < 7; i++) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().slice(0, 10);
      const weekdays = ['日', '一', '二', '三', '四', '五', '六'];

      const result = db.prepare(
        `INSERT OR IGNORE INTO diaries (user_id, date, title, content_md, mood_score, weather, is_auto_generated) 
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(
        userId,
        dateStr,
        `${dateStr} 星期${weekdays[date.getDay()]}`,
        `# ${dateStr} 星期${weekdays[date.getDay()]}\n\n## 今日概要\n\n今天是充实的一天，完成了很多工作。\n\n## 主要活动\n\n### 上午\n- 开会讨论项目进度\n- 修复了3个bug\n\n### 下午\n- 编写了新功能代码\n- 代码审查\n\n### 晚上\n- 阅读技术文档\n- 运动30分钟\n\n## 感想\n\n保持良好的工作节奏很重要。`,
        Math.floor(Math.random() * 3) + 3,
        ['晴天', '多云', '小雨', '阴天'][Math.floor(Math.random() * 4)],
        i > 3 ? 1 : 0
      );
      diaries.push(result.lastInsertRowid);
    }
    logger.info(`创建了 ${diaries.length} 篇日记`);

    // 为日记添加标签
    if (diaries.length > 0 && tagIds.length > 0) {
      for (const diaryId of diaries) {
        const randomTag = tagIds[Math.floor(Math.random() * tagIds.length)];
        db.prepare(
          'INSERT OR IGNORE INTO diary_tags (diary_id, tag_id) VALUES (?, ?)'
        ).run(diaryId, randomTag);
      }
    }

    // ==================== 创建手动补充 ====================
    logger.info('创建手动补充...');
    if (diaries.length > 0) {
      db.prepare(
        `INSERT INTO manual_entries (diary_id, user_id, content, entry_type, position) 
         VALUES (?, ?, ?, ?, ?)`
      ).run(diaries[0], userId, '今天和同事讨论了新方案，很有收获！', 'text', 0);

      db.prepare(
        `INSERT INTO manual_entries (diary_id, user_id, content, entry_type, position) 
         VALUES (?, ?, ?, ?, ?)`
      ).run(diaries[0], userId, '晚上吃了一顿美味的火锅', 'text', 1);
    }
    logger.info('手动补充创建完成');

    // ==================== 创建原始数据 ====================
    logger.info('创建示例原始数据...');
    if (diaries.length > 0) {
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);

      // GitHub数据
      db.prepare(
        `INSERT INTO raw_data (source_id, user_id, data_type, content, captured_at) 
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        1,
        userId,
        'commits',
        JSON.stringify({
          stats: {
            totalCommits: 5,
            pushEvents: 3,
            pullRequests: 2,
            issues: 1
          },
          repos: ['time-machine', 'my-project'],
          date: yesterday.toISOString().slice(0, 10)
        }),
        yesterday.toISOString()
      );

      // 运动数据
      db.prepare(
        `INSERT INTO raw_data (source_id, user_id, data_type, content, captured_at) 
         VALUES (?, ?, ?, ?, ?)`
      ).run(
        1,
        userId,
        'steps',
        JSON.stringify({
          steps: [{ step: 8523 }],
          date: yesterday.toISOString().slice(0, 10)
        }),
        yesterday.toISOString()
      );
    }
    logger.info('原始数据创建完成');

    logger.info('种子数据创建完成！');
    logger.info('');
    logger.info('测试账号信息：');
    logger.info('  邮箱：test@example.com');
    logger.info('  密码：TestPass123!');

    database.close();
    process.exit(0);
  } catch (error) {
    logger.error('种子数据创建失败:', error);
    process.exit(1);
  }
}

seed();