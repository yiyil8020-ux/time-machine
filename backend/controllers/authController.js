const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const database = require('../config/database');
const logger = require('../config/logger');
const { AppError, asyncHandler } = require('../middleware/errorHandler');

class AuthController {
  constructor() {
    // Bind all methods to preserve 'this' context
    this.register = asyncHandler(this.register.bind(this));
    this.login = asyncHandler(this.login.bind(this));
    this.getCurrentUser = asyncHandler(this.getCurrentUser.bind(this));
    this.refreshToken = asyncHandler(this.refreshToken.bind(this));
    this.changePassword = asyncHandler(this.changePassword.bind(this));
    this.forgotPassword = asyncHandler(this.forgotPassword.bind(this));
    this.resetPassword = asyncHandler(this.resetPassword.bind(this));
    this.logout = asyncHandler(this.logout.bind(this));
  }

  // 用户注册
  async register(req, res, next) {
    try {
      const { username, email, password } = req.body;
      const db = database.getDb();

      // 检查用户名是否已存在
      const existingUser = db.prepare(
        'SELECT id FROM users WHERE username = ? OR email = ?'
      ).get(username, email);

      if (existingUser) {
        throw new AppError('用户名或邮箱已存在', 400, 'DUPLICATE_USER');
      }

      // 加密密码
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);

      // 创建用户
      const result = db.prepare(
        'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)'
      ).run(username, email, passwordHash);

      // 生成JWT
      const token = this.generateToken({
        id: result.lastInsertRowid,
        username,
        email
      });

      logger.info(`新用户注册: ${username}`);

      res.status(201).json({
        success: true,
        message: '注册成功',
        data: {
          user: {
            id: result.lastInsertRowid,
            username,
            email
          },
          token
        }
      });
    } catch (error) {
      next(error);
    }
  }

  // 用户登录
  async login(req, res, next) {
    try {
      const { email, password } = req.body;
      const db = database.getDb();

      // 查找用户
      const user = db.prepare(
        'SELECT * FROM users WHERE email = ?'
      ).get(email);

      if (!user) {
        throw new AppError('邮箱或密码错误', 401, 'INVALID_CREDENTIALS');
      }

      // 验证密码
      const isPasswordValid = await bcrypt.compare(password, user.password_hash);
      if (!isPasswordValid) {
        throw new AppError('邮箱或密码错误', 401, 'INVALID_CREDENTIALS');
      }

      // 生成JWT
      const token = this.generateToken({
        id: user.id,
        username: user.username,
        email: user.email
      });

      logger.info(`用户登录: ${user.username}`);

      res.json({
        success: true,
        message: '登录成功',
        data: {
          user: {
            id: user.id,
            username: user.username,
            email: user.email,
            avatar_url: user.avatar_url,
            timezone: user.timezone
          },
          token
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
        'SELECT id, username, email, avatar_url, timezone, created_at FROM users WHERE id = ?'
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

  // 刷新token
  async refreshToken(req, res, next) {
    try {
      const db = database.getDb();
      const user = db.prepare(
        'SELECT id, username, email FROM users WHERE id = ?'
      ).get(req.user.id);

      if (!user) {
        throw new AppError('用户不存在', 404, 'USER_NOT_FOUND');
      }

      const token = this.generateToken({
        id: user.id,
        username: user.username,
        email: user.email
      });

      res.json({
        success: true,
        data: { token }
      });
    } catch (error) {
      next(error);
    }
  }

  // 修改密码
  async changePassword(req, res, next) {
    try {
      const { currentPassword, newPassword } = req.body;
      const db = database.getDb();

      // 获取当前用户
      const user = db.prepare(
        'SELECT * FROM users WHERE id = ?'
      ).get(req.user.id);

      // 验证当前密码
      const isPasswordValid = await bcrypt.compare(currentPassword, user.password_hash);
      if (!isPasswordValid) {
        throw new AppError('当前密码错误', 400, 'INVALID_PASSWORD');
      }

      // 加密新密码
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(newPassword, salt);

      // 更新密码
      db.prepare(
        'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).run(passwordHash, req.user.id);

      logger.info(`用户修改密码: ${user.username}`);

      res.json({
        success: true,
        message: '密码修改成功'
      });
    } catch (error) {
      next(error);
    }
  }

  // 忘记密码（发送重置邮件）
  async forgotPassword(req, res, next) {
    try {
      const { email } = req.body;
      const db = database.getDb();

      // 查找用户
      const user = db.prepare(
        'SELECT id, username FROM users WHERE email = ?'
      ).get(email);

      if (!user) {
        // 为了安全，即使用户不存在也返回成功
        res.json({
          success: true,
          message: '如果邮箱存在，重置链接已发送'
        });
        return;
      }

      // 生成重置token（实际应用中应发送邮件）
      const resetToken = this.generateToken(
        { id: user.id, type: 'password_reset' },
        '1h'
      );

      // TODO: 发送重置邮件
      logger.info(`密码重置请求: ${email}`);

      res.json({
        success: true,
        message: '如果邮箱存在，重置链接已发送',
        // 开发环境返回token，生产环境应移除
        ...(process.env.NODE_ENV === 'development' && { resetToken })
      });
    } catch (error) {
      next(error);
    }
  }

  // 重置密码
  async resetPassword(req, res, next) {
    try {
      const { token } = req.params;
      const { password } = req.body;

      // 验证token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      if (decoded.type !== 'password_reset') {
        throw new AppError('无效的重置token', 400, 'INVALID_TOKEN');
      }

      const db = database.getDb();

      // 加密新密码
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);

      // 更新密码
      db.prepare(
        'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?'
      ).run(passwordHash, decoded.id);

      logger.info(`密码重置成功: 用户ID ${decoded.id}`);

      res.json({
        success: true,
        message: '密码重置成功'
      });
    } catch (error) {
      if (error.name === 'TokenExpiredError') {
        next(new AppError('重置链接已过期', 400, 'TOKEN_EXPIRED'));
      } else if (error.name === 'JsonWebTokenError') {
        next(new AppError('无效的重置链接', 400, 'INVALID_TOKEN'));
      } else {
        next(error);
      }
    }
  }

  // 退出登录
  async logout(req, res, next) {
    try {
      // JWT是无状态的，客户端删除token即可
      // 这里可以添加token黑名单逻辑（可选）
      
      logger.info(`用户退出: ${req.user.username}`);

      res.json({
        success: true,
        message: '退出成功'
      });
    } catch (error) {
      next(error);
    }
  }

  // 生成JWT
  generateToken(payload, expiresIn) {
    return jwt.sign(payload, process.env.JWT_SECRET, {
      expiresIn: expiresIn || process.env.JWT_EXPIRES_IN || '7d'
    });
  }
}

module.exports = new AuthController();