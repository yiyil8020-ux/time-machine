const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');
const { validate, userSchemas } = require('../middleware/validate');
const authMiddleware = require('../middleware/auth');

// 用户注册
router.post('/register',
  validate(userSchemas.register),
  authController.register
);

// 用户登录
router.post('/login',
  validate(userSchemas.login),
  authController.login
);

// 获取当前用户信息
router.get('/me',
  authMiddleware,
  authController.getCurrentUser
);

// 刷新token
router.post('/refresh',
  authMiddleware,
  authController.refreshToken
);

// 修改密码
router.put('/change-password',
  authMiddleware,
  validate(userSchemas.changePassword),
  authController.changePassword
);

// 忘记密码（发送重置邮件）
router.post('/forgot-password',
  authController.forgotPassword
);

// 重置密码
router.post('/reset-password/:token',
  authController.resetPassword
);

// 退出登录（使token失效）
router.post('/logout',
  authMiddleware,
  authController.logout
);

module.exports = router;