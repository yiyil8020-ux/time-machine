const express = require('express');
const router = express.Router();
const diaryController = require('../controllers/diaryController');
const { validate, diarySchemas, commonSchemas } = require('../middleware/validate');

// 获取日记列表
router.get('/',
  validate(diarySchemas.query, 'query'),
  diaryController.getDiaries
);

// 获取今日日记
router.get('/today',
  diaryController.getTodayDiary
);

// 获取指定日期的日记
router.get('/date/:date',
  diaryController.getDiaryByDate
);

// 获取单个日记
router.get('/:id',
  validate(commonSchemas.id, 'params'),
  diaryController.getDiary
);

// 创建日记
router.post('/',
  validate(diarySchemas.create),
  diaryController.createDiary
);

// 更新日记
router.put('/:id',
  validate(commonSchemas.id, 'params'),
  validate(diarySchemas.update),
  diaryController.updateDiary
);

// 删除日记
router.delete('/:id',
  validate(commonSchemas.id, 'params'),
  diaryController.deleteDiary
);

// 生成日记（从原始数据自动生成）
router.post('/generate',
  diaryController.generateDiary
);

// 重新生成日记
router.post('/:id/regenerate',
  validate(commonSchemas.id, 'params'),
  diaryController.regenerateDiary
);

// 获取日记的Markdown渲染
router.get('/:id/render',
  validate(commonSchemas.id, 'params'),
  diaryController.renderDiary
);

// 导出日记
router.get('/:id/export',
  validate(commonSchemas.id, 'params'),
  diaryController.exportDiary
);

// 批量导出日记
router.post('/export',
  diaryController.exportDiaries
);

// 获取日记统计
router.get('/stats/overview',
  diaryController.getDiaryStats
);

// 获取日记日历数据
router.get('/calendar/:year/:month',
  diaryController.getDiaryCalendar
);

// 搜索日记
router.get('/search',
  diaryController.searchDiaries
);

module.exports = router;