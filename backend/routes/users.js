const express = require('express');
const router = express.Router();
const userController = require('../controllers/userController');
const { validate, userSchemas, commonSchemas } = require('../middleware/validate');

// 获取用户列表（管理员功能）
router.get('/',
  userController.getUsers
);

// 获取当前用户信息
router.get('/me',
  userController.getCurrentUser
);

// 获取指定用户信息
router.get('/:id',
  validate(commonSchemas.id, 'params'),
  userController.getUserById
);

// 更新用户信息
router.put('/me',
  validate(userSchemas.update),
  userController.updateUser
);

// 删除用户账户
router.delete('/me',
  userController.deleteUser
);

// 上传头像
router.post('/me/avatar',
  userController.uploadAvatar
);

// 获取用户统计信息
router.get('/me/stats',
  userController.getUserStats
);

module.exports = router;