const express = require('express');
const router = express.Router();
const dataSourceController = require('../controllers/dataSourceController');
const { validate, dataSourceSchemas, commonSchemas } = require('../middleware/validate');

// 获取用户的所有数据源
router.get('/',
  dataSourceController.getDataSources
);

// 获取单个数据源
router.get('/:id',
  validate(commonSchemas.id, 'params'),
  dataSourceController.getDataSource
);

// 创建数据源
router.post('/',
  validate(dataSourceSchemas.create),
  dataSourceController.createDataSource
);

// 更新数据源
router.put('/:id',
  validate(commonSchemas.id, 'params'),
  validate(dataSourceSchemas.update),
  dataSourceController.updateDataSource
);

// 删除数据源
router.delete('/:id',
  validate(commonSchemas.id, 'params'),
  dataSourceController.deleteDataSource
);

// 测试数据源连接
router.post('/:id/test',
  validate(commonSchemas.id, 'params'),
  dataSourceController.testDataSource
);

// 手动触发数据同步
router.post('/:id/sync',
  validate(commonSchemas.id, 'params'),
  dataSourceController.syncDataSource
);

// 获取数据源同步历史
router.get('/:id/history',
  validate(commonSchemas.id, 'params'),
  dataSourceController.getSyncHistory
);

// 获取支持的数据源类型
router.get('/types/list',
  dataSourceController.getSupportedTypes
);

module.exports = router;