const express = require('express');
const router = express.Router();
const tagController = require('../controllers/tagController');
const { validate, tagSchemas, commonSchemas } = require('../middleware/validate');

// 获取用户的所有标签
router.get('/',
  tagController.getTags
);

// 获取单个标签
router.get('/:id',
  validate(commonSchemas.id, 'params'),
  tagController.getTag
);

// 创建标签
router.post('/',
  validate(tagSchemas.create),
  tagController.createTag
);

// 更新标签
router.put('/:id',
  validate(commonSchemas.id, 'params'),
  validate(tagSchemas.update),
  tagController.updateTag
);

// 删除标签
router.delete('/:id',
  validate(commonSchemas.id, 'params'),
  tagController.deleteTag
);

// 获取标签下的日记
router.get('/:id/diaries',
  validate(commonSchemas.id, 'params'),
  tagController.getTagDiaries
);

// 合并标签
router.post('/merge',
  tagController.mergeTags
);

// 获取热门标签
router.get('/popular/list',
  tagController.getPopularTags
);

module.exports = router;