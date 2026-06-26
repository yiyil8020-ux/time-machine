const database = require('../config/database');
const logger = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');
const dataSourceService = require('../services/dataSourceService');

class DataSourceController {
  // 获取用户的所有数据源
  async getDataSources(req, res, next) {
    try {
      const db = database.getDb();
      const { type, is_active } = req.query;

      let sql = 'SELECT * FROM data_sources WHERE user_id = ?';
      const params = [req.user.id];

      if (type) {
        sql += ' AND type = ?';
        params.push(type);
      }

      if (is_active !== undefined) {
        sql += ' AND is_active = ?';
        params.push(is_active === 'true' ? 1 : 0);
      }

      sql += ' ORDER BY created_at DESC';

      const dataSources = db.prepare(sql).all(...params);

      // 解析config JSON
      const parsedDataSources = dataSources.map(ds => ({
        ...ds,
        config: JSON.parse(ds.config),
        is_active: Boolean(ds.is_active)
      }));

      res.json({
        success: true,
        data: { dataSources: parsedDataSources }
      });
    } catch (error) {
      next(error);
    }
  }

  // 获取单个数据源
  async getDataSource(req, res, next) {
    try {
      const { id } = req.params;
      const db = database.getDb();

      const dataSource = db.prepare(
        'SELECT * FROM data_sources WHERE id = ? AND user_id = ?'
      ).get(id, req.user.id);

      if (!dataSource) {
        throw new AppError('数据源不存在', 404, 'DATA_SOURCE_NOT_FOUND');
      }

      res.json({
        success: true,
        data: {
          dataSource: {
            ...dataSource,
            config: JSON.parse(dataSource.config),
            is_active: Boolean(dataSource.is_active)
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }

  // 创建数据源
  async createDataSource(req, res, next) {
    try {
      const { type, name, config, sync_frequency } = req.body;
      const db = database.getDb();

      // 验证配置
      const validationResult = dataSourceService.validateConfig(type, config);
      if (!validationResult.valid) {
        throw new AppError(validationResult.message, 400, 'INVALID_CONFIG');
      }

      // 创建数据源
      const result = db.prepare(
        `INSERT INTO data_sources (user_id, type, name, config, sync_frequency)
         VALUES (?, ?, ?, ?, ?)`
      ).run(req.user.id, type, name, JSON.stringify(config), sync_frequency || 'daily');

      const dataSource = db.prepare(
        'SELECT * FROM data_sources WHERE id = ?'
      ).get(result.lastInsertRowid);

      logger.info(`数据源创建: ${name} (${type})`);

      res.status(201).json({
        success: true,
        message: '数据源创建成功',
        data: {
          dataSource: {
            ...dataSource,
            config: JSON.parse(dataSource.config),
            is_active: Boolean(dataSource.is_active)
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }

  // 更新数据源
  async updateDataSource(req, res, next) {
    try {
      const { id } = req.params;
      const { name, config, is_active, sync_frequency } = req.body;
      const db = database.getDb();

      // 检查数据源是否存在
      const existing = db.prepare(
        'SELECT * FROM data_sources WHERE id = ? AND user_id = ?'
      ).get(id, req.user.id);

      if (!existing) {
        throw new AppError('数据源不存在', 404, 'DATA_SOURCE_NOT_FOUND');
      }

      // 构建更新语句
      const updates = [];
      const values = [];

      if (name) {
        updates.push('name = ?');
        values.push(name);
      }
      if (config) {
        // 验证配置
        const validationResult = dataSourceService.validateConfig(existing.type, config);
        if (!validationResult.valid) {
          throw new AppError(validationResult.message, 400, 'INVALID_CONFIG');
        }
        updates.push('config = ?');
        values.push(JSON.stringify(config));
      }
      if (is_active !== undefined) {
        updates.push('is_active = ?');
        values.push(is_active ? 1 : 0);
      }
      if (sync_frequency) {
        updates.push('sync_frequency = ?');
        values.push(sync_frequency);
      }

      if (updates.length === 0) {
        throw new AppError('没有需要更新的字段', 400, 'NO_UPDATES');
      }

      updates.push('updated_at = CURRENT_TIMESTAMP');
      values.push(id, req.user.id);

      const sql = `UPDATE data_sources SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`;
      db.prepare(sql).run(...values);

      const dataSource = db.prepare(
        'SELECT * FROM data_sources WHERE id = ?'
      ).get(id);

      logger.info(`数据源更新: ${dataSource.name}`);

      res.json({
        success: true,
        message: '数据源更新成功',
        data: {
          dataSource: {
            ...dataSource,
            config: JSON.parse(dataSource.config),
            is_active: Boolean(dataSource.is_active)
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }

  // 删除数据源
  async deleteDataSource(req, res, next) {
    try {
      const { id } = req.params;
      const db = database.getDb();

      // 检查数据源是否存在
      const existing = db.prepare(
        'SELECT * FROM data_sources WHERE id = ? AND user_id = ?'
      ).get(id, req.user.id);

      if (!existing) {
        throw new AppError('数据源不存在', 404, 'DATA_SOURCE_NOT_FOUND');
      }

      // 删除数据源（级联删除相关数据）
      db.prepare('DELETE FROM data_sources WHERE id = ?').run(id);

      logger.info(`数据源删除: ${existing.name}`);

      res.json({
        success: true,
        message: '数据源删除成功'
      });
    } catch (error) {
      next(error);
    }
  }

  // 测试数据源连接
  async testDataSource(req, res, next) {
    try {
      const { id } = req.params;
      const db = database.getDb();

      const dataSource = db.prepare(
        'SELECT * FROM data_sources WHERE id = ? AND user_id = ?'
      ).get(id, req.user.id);

      if (!dataSource) {
        throw new AppError('数据源不存在', 404, 'DATA_SOURCE_NOT_FOUND');
      }

      // 测试连接
      const testResult = await dataSourceService.testConnection(
        dataSource.type,
        JSON.parse(dataSource.config)
      );

      res.json({
        success: true,
        data: { testResult }
      });
    } catch (error) {
      next(error);
    }
  }

  // 手动触发数据同步
  async syncDataSource(req, res, next) {
    try {
      const { id } = req.params;
      const db = database.getDb();

      const dataSource = db.prepare(
        'SELECT * FROM data_sources WHERE id = ? AND user_id = ?'
      ).get(id, req.user.id);

      if (!dataSource) {
        throw new AppError('数据源不存在', 404, 'DATA_SOURCE_NOT_FOUND');
      }

      // 执行同步
      const syncResult = await dataSourceService.syncData(
        dataSource,
        req.user.id
      );

      // 更新最后同步时间
      db.prepare(
        'UPDATE data_sources SET last_sync_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).run(id);

      logger.info(`数据源同步完成: ${dataSource.name}`);

      res.json({
        success: true,
        message: '数据同步完成',
        data: { syncResult }
      });
    } catch (error) {
      next(error);
    }
  }

  // 获取数据源同步历史
  async getSyncHistory(req, res, next) {
    try {
      const { id } = req.params;
      const { page = 1, limit = 20 } = req.query;
      const db = database.getDb();

      const dataSource = db.prepare(
        'SELECT * FROM data_sources WHERE id = ? AND user_id = ?'
      ).get(id, req.user.id);

      if (!dataSource) {
        throw new AppError('数据源不存在', 404, 'DATA_SOURCE_NOT_FOUND');
      }

      const offset = (page - 1) * limit;
      const rawData = db.prepare(
        `SELECT * FROM raw_data 
         WHERE source_id = ? AND user_id = ?
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`
      ).all(id, req.user.id, limit, offset);

      const total = db.prepare(
        'SELECT COUNT(*) as count FROM raw_data WHERE source_id = ? AND user_id = ?'
      ).get(id, req.user.id).count;

      res.json({
        success: true,
        data: {
          rawData: rawData.map(data => ({
            ...data,
            content: JSON.parse(data.content),
            metadata: data.metadata ? JSON.parse(data.metadata) : null
          })),
          pagination: {
            page: parseInt(page),
            limit: parseInt(limit),
            total,
            pages: Math.ceil(total / limit)
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }

  // 获取支持的数据源类型
  async getSupportedTypes(req, res, next) {
    try {
      const types = dataSourceService.getSupportedTypes();

      res.json({
        success: true,
        data: { types }
      });
    } catch (error) {
      next(error);
    }
  }
}

module.exports = new DataSourceController();