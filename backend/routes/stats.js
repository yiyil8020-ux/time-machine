const express = require('express');
const router = express.Router();
const statsController = require('../controllers/statsController');

// 获取总体统计
router.get('/overview',
  statsController.getOverview
);

// 获取日记统计
router.get('/diaries',
  statsController.getDiaryStats
);

// 获取数据源统计
router.get('/data-sources',
  statsController.getDataSourceStats
);

// 获取活动趋势
router.get('/trends',
  statsController.getTrends
);

// 获取心情统计
router.get('/mood',
  statsController.getMoodStats
);

// 获取词云数据
router.get('/word-cloud',
  statsController.getWordCloud
);

// 获取时间分布
router.get('/time-distribution',
  statsController.getTimeDistribution
);

// 获取月度报告
router.get('/monthly/:year/:month',
  statsController.getMonthlyReport
);

// 获取年度报告
router.get('/yearly/:year',
  statsController.getYearlyReport
);

module.exports = router;