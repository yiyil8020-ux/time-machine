#!/usr/bin/env node

/**
 * 数据库迁移脚本
 * 用于初始化数据库或升级数据库结构
 * 
 * 使用方式：
 *   node scripts/migrate.js
 */

require('dotenv').config();
const database = require('../config/database');
const logger = require('../config/logger');

async function migrate() {
  try {
    logger.info('开始数据库迁移...');

    // 初始化数据库（会自动创建表）
    await database.initialize();

    logger.info('数据库迁移完成！');
    logger.info('已创建的表：');
    logger.info('  - users');
    logger.info('  - data_sources');
    logger.info('  - raw_data');
    logger.info('  - diaries');
    logger.info('  - manual_entries');
    logger.info('  - tags');
    logger.info('  - diary_tags');
    logger.info('  - voice_records');

    // 关闭数据库连接
    database.close();

    process.exit(0);
  } catch (error) {
    logger.error('数据库迁移失败:', error);
    process.exit(1);
  }
}

migrate();