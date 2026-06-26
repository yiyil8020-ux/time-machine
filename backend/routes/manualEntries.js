const express = require('express');
const router = express.Router();
const manualEntryController = require('../controllers/manualEntryController');
const { validate, manualEntrySchemas, commonSchemas } = require('../middleware/validate');

// 获取日记的所有手动补充
router.get('/diary/:diaryId',
  manualEntryController.getEntriesByDiary
);

// 获取单个手动补充
router.get('/:id',
  validate(commonSchemas.id, 'params'),
  manualEntryController.getEntry
);

// 创建手动补充
router.post('/',
  validate(manualEntrySchemas.create),
  manualEntryController.createEntry
);

// 更新手动补充
router.put('/:id',
  validate(commonSchemas.id, 'params'),
  validate(manualEntrySchemas.update),
  manualEntryController.updateEntry
);

// 删除手动补充
router.delete('/:id',
  validate(commonSchemas.id, 'params'),
  manualEntryController.deleteEntry
);

// 重新排序手动补充
router.put('/reorder',
  manualEntryController.reorderEntries
);

// 获取用户的所有手动补充（分页）
router.get('/',
  manualEntryController.getUserEntries
);

module.exports = router;