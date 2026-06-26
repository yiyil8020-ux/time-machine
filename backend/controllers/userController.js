const database = require('../config/database');
const logger = require('../config/logger');
const { AppError } = require('../middleware/errorHandler');

class UserController {
  // 获取用户列表（管理员功能）
  async getUsers(req, res, next) {
    try {
      const db = database.getDb();
      const { page = 1, limit = 20 } = req.query;
      const offset = (page - 1) * limit;

      const users = db.prepare(
        'SELECT id, username, email, avatar_url, created_at FROM users LIMIT ? OFFSET ?'
      ).all(limit, offset);

      const total = db.prepare('SELECT COUNT(*) as count FROM users').get().count;

      res.json({
        success: true,
        data: {
          users,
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

  // 获取当前用户信息
  async getCurrentUser(req, res, next) {
    try {
      const db = database.getDb();
      const user = db.prepare(
        'SELECT id, username, email, avatar_url, timezone, created_at, updated_at FROM users WHERE id = ?'
      ).get(req.user.id);

      if (!user) {
        throw new AppError('用户不存在', 404, 'USER_NOT_FOUND');
      }

      res.json({
        success: true,
        data: { user }
      });
    } catch (error) {
      next(error);
    }
  }

  // 获取指定用户信息
  async getUserById(req, res, next) {
    try {
      const { id } = req.params;
      const db = database.getDb();

      const user = db.prepare(
        'SELECT id, username, email, avatar_url, created_at FROM users WHERE id = ?'
      ).get(id);

      if (!user) {
        throw new AppError('用户不存在', 404, 'USER_NOT_FOUND');
      }

      res.json({
        success: true,
        data: { user }
      });
    } catch (error) {
      next(error);
    }
  }

  // 更新用户信息
  async updateUser(req, res, next) {
    try {
      const { username, email, avatar_url, timezone } = req.body;
      const db = database.getDb();

      // 检查用户名是否已存在
      if (username) {
        const existingUser = db.prepare(
          'SELECT id FROM users WHERE username = ? AND id != ?'
        ).get(username, req.user.id);

        if (existingUser) {
          throw new AppError('用户名已存在', 400, 'DUPLICATE_USERNAME');
        }
      }

      // 检查邮箱是否已存在
      if (email) {
        const existingEmail = db.prepare(
          'SELECT id FROM users WHERE email = ? AND id != ?'
        ).get(email, req.user.id);

        if (existingEmail) {
          throw new AppError('邮箱已存在', 400, 'DUPLICATE_EMAIL');
        }
      }

      // 构建更新语句
      const updates = [];
      const values = [];

      if (username) {
        updates.push('username = ?');
        values.push(username);
      }
      if (email) {
        updates.push('email = ?');
        values.push(email);
      }
      if (avatar_url !== undefined) {
        updates.push('avatar_url = ?');
        values.push(avatar_url);
      }
      if (timezone) {
        updates.push('timezone = ?');
        values.push(timezone);
      }

      if (updates.length === 0) {
        throw new AppError('没有需要更新的字段', 400, 'NO_UPDATES');
      }

      updates.push('updated_at = CURRENT_TIMESTAMP');
      values.push(req.user.id);

      const sql = `UPDATE users SET ${updates.join(', ')} WHERE id = ?`;
      db.prepare(sql).run(...values);

      // 获取更新后的用户信息
      const user = db.prepare(
        'SELECT id, username, email, avatar_url, timezone, created_at, updated_at FROM users WHERE id = ?'
      ).get(req.user.id);

      logger.info(`用户信息更新: ${user.username}`);

      res.json({
        success: true,
        message: '用户信息更新成功',
        data: { user }
      });
    } catch (error) {
      next(error);
    }
  }

  // 删除用户账户
  async deleteUser(req, res, next) {
    try {
      const db = database.getDb();

      // 删除用户（级联删除相关数据）
      db.prepare('DELETE FROM users WHERE id = ?').run(req.user.id);

      logger.info(`用户账户删除: ${req.user.username}`);

      res.json({
        success: true,
        message: '账户删除成功'
      });
    } catch (error) {
      next(error);
    }
  }

  // 上传头像
  async uploadAvatar(req, res, next) {
    try {
      // 这里简化处理，实际应用中应使用multer处理文件上传
      const { avatar_url } = req.body;
      const db = database.getDb();

      db.prepare(
        'UPDATE users SET avatar_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).run(avatar_url, req.user.id);

      res.json({
        success: true,
        message: '头像更新成功',
        data: { avatar_url }
      });
    } catch (error) {
      next(error);
    }
  }

  // 获取用户统计信息
  async getUserStats(req, res, next) {
    try {
      const db = database.getDb();
      const userId = req.user.id;

      // 获取日记数量
      const diaryCount = db.prepare(
        'SELECT COUNT(*) as count FROM diaries WHERE user_id = ?'
      ).get(userId).count;

      // 获取数据源数量
      const dataSourceCount = db.prepare(
        'SELECT COUNT(*) as count FROM data_sources WHERE user_id = ?'
      ).get(userId).count;

      // 获取手动补充数量
      const manualEntryCount = db.prepare(
        'SELECT COUNT(*) as count FROM manual_entries WHERE user_id = ?'
      ).get(userId).count;

      // 获取标签数量
      const tagCount = db.prepare(
        'SELECT COUNT(*) as count FROM tags WHERE user_id = ?'
      ).get(userId).count;

      // 获取连续写日记天数
      const streak = this.calculateDiaryStreak(db, userId);

      // 获取本月日记数量
      const currentMonth = new Date().toISOString().slice(0, 7);
      const monthlyDiaryCount = db.prepare(
        'SELECT COUNT(*) as count FROM diaries WHERE user_id = ? AND date LIKE ?'
      ).get(userId, `${currentMonth}%`).count;

      res.json({
        success: true,
        data: {
          stats: {
            diaryCount,
            dataSourceCount,
            manualEntryCount,
            tagCount,
            streak,
            monthlyDiaryCount
          }
        }
      });
    } catch (error) {
      next(error);
    }
  }

  // 计算连续写日记天数
  calculateDiaryStreak(db, userId) {
    const today = new Date();
    let streak = 0;
    let currentDate = new Date(today);

    while (true) {
      const dateStr = currentDate.toISOString().slice(0, 10);
      const diary = db.prepare(
        'SELECT id FROM diaries WHERE user_id = ? AND date = ?'
      ).get(userId, dateStr);

      if (!diary) {
        break;
      }

      streak++;
      currentDate.setDate(currentDate.getDate() - 1);
    }

    return streak;
  }
}

module.exports = new UserController();