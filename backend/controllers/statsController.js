const database = require('../config/database');
const { asyncHandler } = require('../middleware/errorHandler');

class StatsController {
  constructor() {
    this.getOverview = asyncHandler(this.getOverview.bind(this));
    this.getDiaryStats = asyncHandler(this.getDiaryStats.bind(this));
    this.getDataSourceStats = asyncHandler(this.getDataSourceStats.bind(this));
    this.getTrends = asyncHandler(this.getTrends.bind(this));
    this.getMoodStats = asyncHandler(this.getMoodStats.bind(this));
    this.getWordCloud = asyncHandler(this.getWordCloud.bind(this));
    this.getTimeDistribution = asyncHandler(this.getTimeDistribution.bind(this));
    this.getMonthlyReport = asyncHandler(this.getMonthlyReport.bind(this));
    this.getYearlyReport = asyncHandler(this.getYearlyReport.bind(this));
  }

  async getOverview(req, res, next) {
    const db = database.getDb();
    const uid = req.user.id;

    const totalDiaries = db.prepare('SELECT COUNT(*) as c FROM diaries WHERE user_id = ?').get(uid).c;
    const totalEntries = db.prepare('SELECT COUNT(*) as c FROM manual_entries WHERE user_id = ?').get(uid).c;
    const totalSources = db.prepare('SELECT COUNT(*) as c FROM data_sources WHERE user_id = ?').get(uid).c;
    const totalTags = db.prepare('SELECT COUNT(*) as c FROM tags WHERE user_id = ?').get(uid).c;
    const totalVoices = db.prepare('SELECT COUNT(*) as c FROM voice_records WHERE user_id = ?').get(uid).c;

    // 连续天数
    let streak = 0;
    const today = new Date();
    const d = new Date(today);
    while (true) {
      const ds = d.toISOString().slice(0, 10);
      const row = db.prepare('SELECT id FROM diaries WHERE user_id = ? AND date = ?').get(uid, ds);
      if (!row) break;
      streak++;
      d.setDate(d.getDate() - 1);
    }

    // 最长连续天数
    const allDates = db.prepare('SELECT date FROM diaries WHERE user_id = ? ORDER BY date DESC').all(uid);
    let maxStreak = 0;
    let currentStreak = 0;
    let prevDate = null;
    for (const row of allDates) {
      const date = new Date(row.date);
      if (prevDate && (prevDate - date) === 86400000) {
        currentStreak++;
      } else {
        currentStreak = 1;
      }
      maxStreak = Math.max(maxStreak, currentStreak);
      prevDate = date;
    }

    // 本月数量
    const monthPrefix = today.toISOString().slice(0, 7);
    const monthlyCount = db.prepare('SELECT COUNT(*) as c FROM diaries WHERE user_id = ? AND date LIKE ?').get(uid, `${monthPrefix}%`).c;

    res.json({
      success: true,
      data: { totalDiaries, totalEntries, totalSources, totalTags, totalVoices, streak, maxStreak, monthlyCount }
    });
  }

  async getDiaryStats(req, res, next) {
    const db = database.getDb();
    const uid = req.user.id;

    const total = db.prepare('SELECT COUNT(*) as c FROM diaries WHERE user_id = ?').get(uid).c;
    const auto = db.prepare('SELECT COUNT(*) as c FROM diaries WHERE user_id = ? AND is_auto_generated = 1').get(uid).c;
    const avgMood = db.prepare('SELECT AVG(mood_score) as v FROM diaries WHERE user_id = ? AND mood_score IS NOT NULL').get(uid).v;
    const withWeather = db.prepare('SELECT COUNT(*) as c FROM diaries WHERE user_id = ? AND weather IS NOT NULL AND weather != ""').get(uid).c;
    const withLocation = db.prepare('SELECT COUNT(*) as c FROM diaries WHERE user_id = ? AND location IS NOT NULL AND location != ""').get(uid).c;

    // 每月日记数
    const monthly = db.prepare(
      "SELECT strftime('%Y-%m', date) as month, COUNT(*) as count FROM diaries WHERE user_id = ? GROUP BY month ORDER BY month DESC LIMIT 12"
    ).all(uid);

    res.json({
      success: true,
      data: { total, auto, manual: total - auto, avgMood: avgMood ? Math.round(avgMood * 10) / 10 : null, withWeather, withLocation, monthly }
    });
  }

  async getDataSourceStats(req, res, next) {
    const db = database.getDb();
    const uid = req.user.id;

    const sources = db.prepare(
      'SELECT type, COUNT(*) as count, SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) as active FROM data_sources WHERE user_id = ? GROUP BY type'
    ).all(uid);

    const totalRaw = db.prepare('SELECT COUNT(*) as c FROM raw_data WHERE user_id = ?').get(uid).c;

    res.json({ success: true, data: { sources, totalRawData: totalRaw } });
  }

  async getTrends(req, res, next) {
    const { days = 30 } = req.query;
    const db = database.getDb();
    const uid = req.user.id;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));
    const startStr = startDate.toISOString().slice(0, 10);

    const trends = db.prepare(
      'SELECT date, COUNT(*) as entries, mood_score FROM diaries WHERE user_id = ? AND date >= ? GROUP BY date ORDER BY date ASC'
    ).all(uid, startStr);

    res.json({ success: true, data: { trends } });
  }

  async getMoodStats(req, res, next) {
    const db = database.getDb();
    const uid = req.user.id;

    const distribution = db.prepare(
      'SELECT mood_score, COUNT(*) as count FROM diaries WHERE user_id = ? AND mood_score IS NOT NULL GROUP BY mood_score ORDER BY mood_score'
    ).all(uid);

    const avgByMonth = db.prepare(
      "SELECT strftime('%Y-%m', date) as month, AVG(mood_score) as avg_mood FROM diaries WHERE user_id = ? AND mood_score IS NOT NULL GROUP BY month ORDER BY month DESC LIMIT 12"
    ).all(uid);

    res.json({ success: true, data: { distribution, avgByMonth } });
  }

  async getWordCloud(req, res, next) {
    const { days = 30 } = req.query;
    const db = database.getDb();
    const uid = req.user.id;

    const startDate = new Date();
    startDate.setDate(startDate.getDate() - parseInt(days));
    const startStr = startDate.toISOString().slice(0, 10);

    const diaries = db.prepare(
      'SELECT content_md FROM diaries WHERE user_id = ? AND date >= ? AND content_md IS NOT NULL'
    ).all(uid, startStr);

    const entries = db.prepare(
      'SELECT content FROM manual_entries WHERE user_id = ? AND created_at >= ?'
    ).all(uid, startStr.toISOString());

    // 简单词频统计
    const wordCount = {};
    const stopWords = new Set(['的', '了', '是', '在', '我', '有', '和', '就', '不', '人', '都', '一', '一个', '上', '也', '很', '到', '说', '要', '去', '你', '会', '着', '没有', '看', '好', '自己', '这']);

    const processText = (text) => {
      if (!text) return;
      const words = text.replace(/[^\u4e00-\u9fa5a-zA-Z0-9\s]/g, ' ').split(/\s+/);
      for (const word of words) {
        const w = word.trim().toLowerCase();
        if (w.length >= 2 && !stopWords.has(w)) {
          wordCount[w] = (wordCount[w] || 0) + 1;
        }
      }
    };

    for (const d of diaries) processText(d.content_md);
    for (const e of entries) processText(e.content);

    const words = Object.entries(wordCount)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 100)
      .map(([text, count]) => ({ text, count }));

    res.json({ success: true, data: { words } });
  }

  async getTimeDistribution(req, res, next) {
    const db = database.getDb();
    const uid = req.user.id;

    const byHour = db.prepare(
      "SELECT strftime('%H', created_at) as hour, COUNT(*) as count FROM manual_entries WHERE user_id = ? GROUP BY hour ORDER BY hour"
    ).all(uid);

    const byWeekday = db.prepare(
      "SELECT strftime('%w', date) as weekday, COUNT(*) as count FROM diaries WHERE user_id = ? GROUP BY weekday ORDER BY weekday"
    ).all(uid);

    res.json({ success: true, data: { byHour, byWeekday } });
  }

  async getMonthlyReport(req, res, next) {
    const { year, month } = req.params;
    const db = database.getDb();
    const uid = req.user.id;
    const prefix = `${year}-${String(month).padStart(2, '0')}`;

    const diaries = db.prepare(
      'SELECT * FROM diaries WHERE user_id = ? AND date LIKE ? ORDER BY date ASC'
    ).all(uid, `${prefix}%`);

    const totalEntries = db.prepare(
      'SELECT COUNT(*) as c FROM manual_entries me INNER JOIN diaries d ON me.diary_id = d.id WHERE d.user_id = ? AND d.date LIKE ?'
    ).get(uid, `${prefix}%`).c;

    const avgMood = db.prepare(
      'SELECT AVG(mood_score) as v FROM diaries WHERE user_id = ? AND date LIKE ? AND mood_score IS NOT NULL'
    ).get(uid, `${prefix}%`).v;

    res.json({
      success: true,
      data: {
        year: parseInt(year),
        month: parseInt(month),
        totalDiaries: diaries.length,
        totalEntries,
        avgMood: avgMood ? Math.round(avgMood * 10) / 10 : null,
        diaries
      }
    });
  }

  async getYearlyReport(req, res, next) {
    const { year } = req.params;
    const db = database.getDb();
    const uid = req.user.id;

    const monthly = db.prepare(
      "SELECT strftime('%m', date) as month, COUNT(*) as count, AVG(mood_score) as avg_mood FROM diaries WHERE user_id = ? AND strftime('%Y', date) = ? GROUP BY month ORDER BY month"
    ).all(uid, year);

    const totalDiaries = db.prepare(
      "SELECT COUNT(*) as c FROM diaries WHERE user_id = ? AND strftime('%Y', date) = ?"
    ).get(uid, year).c;

    const topTags = db.prepare(
      "SELECT t.name, t.color, COUNT(*) as count FROM tags t INNER JOIN diary_tags dt ON t.id = dt.tag_id INNER JOIN diaries d ON dt.diary_id = d.id WHERE d.user_id = ? AND strftime('%Y', d.date) = ? GROUP BY t.id ORDER BY count DESC LIMIT 10"
    ).all(uid, year);

    res.json({
      success: true,
      data: { year: parseInt(year), totalDiaries, monthly, topTags }
    });
  }
}

module.exports = new StatsController();