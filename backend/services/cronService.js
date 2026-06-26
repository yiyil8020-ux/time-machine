const cron = require('node-cron');
const logger = require('../config/logger');
const database = require('../config/database');
const dataSourceService = require('./dataSourceService');
const diaryService = require('./diaryService');

class CronService {
  constructor() {
    this.jobs = [];
  }

  // 初始化所有定时任务
  initialize() {
    // 数据同步任务 - 每天凌晨1点执行
    this.addJob('data-sync', '0 1 * * *', this.syncAllData.bind(this));

    // 日记生成任务 - 每天凌晨2点执行
    this.addJob('diary-generation', '0 2 * * *', this.generateAllDiaries.bind(this));

    // 数据库备份任务 - 每天凌晨3点执行
    this.addJob('db-backup', '0 3 * * *', this.backupDatabase.bind(this));

    // 清理过期数据任务 - 每周日凌晨4点执行
    this.addJob('cleanup', '0 4 * * 0', this.cleanupOldData.bind(this));

    logger.info(`定时任务初始化完成，共 ${this.jobs.length} 个任务`);
  }

  // 添加定时任务
  addJob(name, schedule, handler) {
    const job = cron.schedule(schedule, async () => {
      logger.info(`开始执行定时任务: ${name}`);
      const startTime = Date.now();

      try {
        await handler();
        const duration = Date.now() - startTime;
        logger.info(`定时任务完成: ${name}，耗时 ${duration}ms`);
      } catch (error) {
        logger.error(`定时任务失败: ${name}`, error);
      }
    }, {
      scheduled: true,
      timezone: 'Asia/Shanghai'
    });

    this.jobs.push({ name, schedule, job });
    logger.info(`定时任务已注册: ${name} (${schedule})`);
  }

  // 同步所有用户的数据源
  async syncAllData() {
    const db = database.getDb();

    // 获取所有活跃的数据源
    const dataSources = db.prepare(
      `SELECT ds.*, u.timezone FROM data_sources ds 
       INNER JOIN users u ON ds.user_id = u.id 
       WHERE ds.is_active = 1 AND ds.sync_frequency = 'daily'`
    ).all();

    logger.info(`开始同步 ${dataSources.length} 个数据源`);

    const results = {
      success: 0,
      failed: 0,
      skipped: 0
    };

    for (const dataSource of dataSources) {
      try {
        // 检查是否已同步过今天
        const today = new Date().toISOString().slice(0, 10);
        const lastSync = dataSource.last_sync_at ? new Date(dataSource.last_sync_at).toISOString().slice(0, 10) : null;

        if (lastSync === today) {
          results.skipped++;
          continue;
        }

        await dataSourceService.syncData(dataSource, dataSource.user_id);

        // 更新同步时间
        db.prepare(
          'UPDATE data_sources SET last_sync_at = CURRENT_TIMESTAMP WHERE id = ?'
        ).run(dataSource.id);

        results.success++;
      } catch (error) {
        logger.error(`数据源同步失败 (${dataSource.name}):`, error);
        results.failed++;
      }
    }

    logger.info(`数据同步完成: 成功 ${results.success}, 失败 ${results.failed}, 跳过 ${results.skipped}`);
    return results;
  }

  // 为所有用户生成日记
  async generateAllDiaries() {
    const db = database.getDb();

    // 获取所有用户
    const users = db.prepare('SELECT id, timezone FROM users').all();

    const today = new Date().toISOString().slice(0, 10);

    logger.info(`开始为 ${users.length} 个用户生成日记`);

    const results = {
      success: 0,
      failed: 0,
      skipped: 0
    };

    for (const user of users) {
      try {
        // 检查今天是否已有日记
        const existing = db.prepare(
          'SELECT id FROM diaries WHERE user_id = ? AND date = ?'
        ).get(user.id, today);

        if (existing) {
          results.skipped++;
          continue;
        }

        // 检查是否有原始数据
        const rawData = db.prepare(
          'SELECT COUNT(*) as count FROM raw_data WHERE user_id = ? AND captured_at LIKE ?'
        ).get(user.id, `${today}%`);

        if (rawData.count === 0) {
          results.skipped++;
          continue;
        }

        await diaryService.generateDiary(user.id, today);
        results.success++;
      } catch (error) {
        logger.error(`日记生成失败 (用户ID: ${user.id}):`, error);
        results.failed++;
      }
    }

    logger.info(`日记生成完成: 成功 ${results.success}, 失败 ${results.failed}, 跳过 ${results.skipped}`);
    return results;
  }

  // 备份数据库
  async backupDatabase() {
    const db = database.getDb();
    const backupDir = './backups';

    // 确保备份目录存在
    const fs = require('fs');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const today = new Date().toISOString().slice(0, 10);
    const backupPath = `${backupDir}/time-machine-${today}.db`;

    try {
      await database.backup(backupPath);
      logger.info(`数据库备份成功: ${backupPath}`);

      // 清理30天前的备份
      const files = fs.readdirSync(backupDir);
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

      for (const file of files) {
        if (!file.endsWith('.db')) continue;
        const filePath = `${backupDir}/${file}`;
        const stats = fs.statSync(filePath);
        if (stats.mtime < thirtyDaysAgo) {
          fs.unlinkSync(filePath);
          logger.info(`清理旧备份: ${file}`);
        }
      }
    } catch (error) {
      logger.error('数据库备份失败:', error);
      throw error;
    }
  }

  // 清理过期数据
  async cleanupOldData() {
    const db = database.getDb();

    // 清理90天前的原始数据（可配置）
    const days = process.env.CLEANUP_DAYS || 90;
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - days);
    const cutoffStr = cutoffDate.toISOString();

    const result = db.prepare(
      'DELETE FROM raw_data WHERE created_at < ?'
    ).run(cutoffStr);

    logger.info(`清理过期数据完成: 删除 ${result.changes} 条原始数据`);
  }

  // 手动触发任务
  async triggerJob(jobName) {
    const job = this.jobs.find(j => j.name === jobName);
    if (!job) {
      throw new Error(`未找到任务: ${jobName}`);
    }

    logger.info(`手动触发任务: ${jobName}`);
    // 这里需要实际执行任务的逻辑
    // 简化实现，直接调用handler
  }

  // 获取任务状态
  getJobStatus() {
    return this.jobs.map(j => ({
      name: j.name,
      schedule: j.schedule,
      running: j.job.running
    }));
  }

  // 停止所有任务
  stopAll() {
    for (const job of this.jobs) {
      job.job.stop();
    }
    logger.info('所有定时任务已停止');
  }
}

module.exports = new CronService();