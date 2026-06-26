const database = require('../config/database');
const logger = require('../config/logger');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const diaryService = require('../services/diaryService');
const markdownService = require('../services/markdownService');

class DiaryController {
  constructor() {
    this.getDiaries = asyncHandler(this.getDiaries.bind(this));
    this.getTodayDiary = asyncHandler(this.getTodayDiary.bind(this));
    this.getDiaryByDate = asyncHandler(this.getDiaryByDate.bind(this));
    this.getDiary = asyncHandler(this.getDiary.bind(this));
    this.createDiary = asyncHandler(this.createDiary.bind(this));
    this.updateDiary = asyncHandler(this.updateDiary.bind(this));
    this.deleteDiary = asyncHandler(this.deleteDiary.bind(this));
    this.generateDiary = asyncHandler(this.generateDiary.bind(this));
    this.regenerateDiary = asyncHandler(this.regenerateDiary.bind(this));
    this.renderDiary = asyncHandler(this.renderDiary.bind(this));
    this.exportDiary = asyncHandler(this.exportDiary.bind(this));
    this.exportDiaries = asyncHandler(this.exportDiaries.bind(this));
    this.getDiaryStats = asyncHandler(this.getDiaryStats.bind(this));
    this.getDiaryCalendar = asyncHandler(this.getDiaryCalendar.bind(this));
    this.searchDiaries = asyncHandler(this.searchDiaries.bind(this));
  }

  _getDiaryWithRelations(db, diaryId) {
    const diary = db.prepare('SELECT * FROM diaries WHERE id = ?').get(diaryId);
    if (!diary) return null;
    const tags = db.prepare(
      'SELECT t.* FROM tags t INNER JOIN diary_tags dt ON t.id = dt.tag_id WHERE dt.diary_id = ?'
    ).all(diaryId);
    const manualEntries = db.prepare(
      'SELECT * FROM manual_entries WHERE diary_id = ? ORDER BY position ASC, created_at ASC'
    ).all(diaryId);
    return { ...diary, is_auto_generated: Boolean(diary.is_auto_generated), tags, manualEntries };
  }

  syncDiaryTags(db, diaryId, tagIds) {
    db.prepare('DELETE FROM diary_tags WHERE diary_id = ?').run(diaryId);
    if (tagIds && tagIds.length > 0) {
      const stmt = db.prepare('INSERT INTO diary_tags (diary_id, tag_id) VALUES (?, ?)');
      for (const tagId of tagIds) {
        stmt.run(diaryId, tagId);
      }
    }
  }

  async getDiaries(req, res, next) {
    const db = database.getDb();
    const { page = 1, limit = 20, date, start_date, end_date, mood_score, tags, search } = req.query;
    const offset = (page - 1) * limit;
    let sql = 'SELECT * FROM diaries WHERE user_id = ?';
    let countSql = 'SELECT COUNT(*) as count FROM diaries WHERE user_id = ?';
    const params = [req.user.id];
    const countParams = [req.user.id];

    if (date) {
      sql += ' AND date = ?'; countSql += ' AND date = ?';
      params.push(date); countParams.push(date);
    }
    if (start_date) {
      sql += ' AND date >= ?'; countSql += ' AND date >= ?';
      params.push(start_date); countParams.push(start_date);
    }
    if (end_date) {
      sql += ' AND date <= ?'; countSql += ' AND date <= ?';
      params.push(end_date); countParams.push(end_date);
    }
    if (mood_score) {
      sql += ' AND mood_score = ?'; countSql += ' AND mood_score = ?';
      params.push(mood_score); countParams.push(mood_score);
    }
    if (tags) {
      const tagIds = Array.isArray(tags) ? tags : [tags];
      const ph = tagIds.map(() => '?').join(',');
      sql += ` AND id IN (SELECT diary_id FROM diary_tags WHERE tag_id IN (${ph}))`;
      countSql += ` AND id IN (SELECT diary_id FROM diary_tags WHERE tag_id IN (${ph}))`;
      params.push(...tagIds); countParams.push(...tagIds);
    }
    if (search) {
      sql += ' AND (title LIKE ? OR content_md LIKE ?)';
      countSql += ' AND (title LIKE ? OR content_md LIKE ?)';
      const st = `%${search}%`;
      params.push(st, st); countParams.push(st, st);
    }

    sql += ' ORDER BY date DESC, created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), offset);

    const diaries = db.prepare(sql).all(...params);
    const total = db.prepare(countSql).get(...countParams).count;
    const diariesWithTags = diaries.map(d => {
      const t = db.prepare('SELECT t.* FROM tags t INNER JOIN diary_tags dt ON t.id = dt.tag_id WHERE dt.diary_id = ?').all(d.id);
      return { ...d, is_auto_generated: Boolean(d.is_auto_generated), tags: t };
    });

    res.json({
      success: true,
      data: {
        diaries: diariesWithTags,
        pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) }
      }
    });
  }

  async getTodayDiary(req, res, next) {
    const db = database.getDb();
    const today = new Date().toISOString().slice(0, 10);
    const diary = db.prepare('SELECT * FROM diaries WHERE user_id = ? AND date = ?').get(req.user.id, today);
    if (!diary) {
      return res.json({ success: true, data: { diary: null }, message: '今日暂无日记' });
    }
    res.json({ success: true, data: { diary: this._getDiaryWithRelations(db, diary.id) } });
  }

  async getDiaryByDate(req, res, next) {
    const db = database.getDb();
    const { date } = req.params;
    const diary = db.prepare('SELECT * FROM diaries WHERE user_id = ? AND date = ?').get(req.user.id, date);
    if (!diary) throw new AppError('该日期暂无日记', 404, 'DIARY_NOT_FOUND');
    res.json({ success: true, data: { diary: this._getDiaryWithRelations(db, diary.id) } });
  }

  async getDiary(req, res, next) {
    const { id } = req.params;
    const db = database.getDb();
    const diary = db.prepare('SELECT * FROM diaries WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!diary) throw new AppError('日记不存在', 404, 'DIARY_NOT_FOUND');
    res.json({ success: true, data: { diary: this._getDiaryWithRelations(db, diary.id) } });
  }

  async createDiary(req, res, next) {
    const { date, title, content_md, mood_score, weather, location, tags } = req.body;
    const db = database.getDb();
    const existing = db.prepare('SELECT id FROM diaries WHERE user_id = ? AND date = ?').get(req.user.id, date);
    if (existing) throw new AppError('该日期已有日记，请使用更新功能', 400, 'DIARY_EXISTS');

    const content_html = content_md ? markdownService.render(content_md) : null;
    const result = db.prepare(
      'INSERT INTO diaries (user_id, date, title, content_md, content_html, mood_score, weather, location, is_auto_generated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(req.user.id, date, title, content_md, content_html, mood_score, weather, location, false);

    if (tags && tags.length > 0) this.syncDiaryTags(db, result.lastInsertRowid, tags);

    logger.info(`日记创建: ${date}`);
    res.status(201).json({
      success: true, message: '日记创建成功',
      data: { diary: this._getDiaryWithRelations(db, result.lastInsertRowid) }
    });
  }

  async updateDiary(req, res, next) {
    const { id } = req.params;
    const { title, content_md, mood_score, weather, location, tags } = req.body;
    const db = database.getDb();
    const existing = db.prepare('SELECT * FROM diaries WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!existing) throw new AppError('日记不存在', 404, 'DIARY_NOT_FOUND');

    const updates = [];
    const values = [];
    if (title !== undefined) { updates.push('title = ?'); values.push(title); }
    if (content_md !== undefined) {
      updates.push('content_md = ?'); values.push(content_md);
      updates.push('content_html = ?'); values.push(content_md ? markdownService.render(content_md) : null);
    }
    if (mood_score !== undefined) { updates.push('mood_score = ?'); values.push(mood_score); }
    if (weather !== undefined) { updates.push('weather = ?'); values.push(weather); }
    if (location !== undefined) { updates.push('location = ?'); values.push(location); }
    updates.push('updated_at = CURRENT_TIMESTAMP');
    updates.push('is_auto_generated = 0');
    values.push(id, req.user.id);

    db.prepare(`UPDATE diaries SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`).run(...values);
    if (tags !== undefined) this.syncDiaryTags(db, id, tags);

    logger.info(`日记更新: ${existing.date}`);
    res.json({
      success: true, message: '日记更新成功',
      data: { diary: this._getDiaryWithRelations(db, id) }
    });
  }

  async deleteDiary(req, res, next) {
    const { id } = req.params;
    const db = database.getDb();
    const existing = db.prepare('SELECT * FROM diaries WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!existing) throw new AppError('日记不存在', 404, 'DIARY_NOT_FOUND');
    db.prepare('DELETE FROM diaries WHERE id = ?').run(id);
    logger.info(`日记删除: ${existing.date}`);
    res.json({ success: true, message: '日记删除成功' });
  }

  async generateDiary(req, res, next) {
    const { date } = req.body;
    const db = database.getDb();
    const targetDate = date || new Date().toISOString().slice(0, 10);
    const existing = db.prepare('SELECT id FROM diaries WHERE user_id = ? AND date = ?').get(req.user.id, targetDate);
    if (existing) throw new AppError('该日期已有日记', 400, 'DIARY_EXISTS');

    const result = await diaryService.generateDiary(req.user.id, targetDate);
    logger.info(`日记生成: ${targetDate}`);
    res.status(201).json({ success: true, message: '日记生成成功', data: result });
  }

  async regenerateDiary(req, res, next) {
    const { id } = req.params;
    const db = database.getDb();
    const existing = db.prepare('SELECT * FROM diaries WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!existing) throw new AppError('日记不存在', 404, 'DIARY_NOT_FOUND');
    const result = await diaryService.regenerateDiary(id, req.user.id);
    logger.info(`日记重新生成: ${existing.date}`);
    res.json({ success: true, message: '日记重新生成成功', data: result });
  }

  async renderDiary(req, res, next) {
    const { id } = req.params;
    const db = database.getDb();
    const diary = db.prepare('SELECT * FROM diaries WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!diary) throw new AppError('日记不存在', 404, 'DIARY_NOT_FOUND');
    const html = markdownService.render(diary.content_md || '');
    res.json({ success: true, data: { html } });
  }

  async exportDiary(req, res, next) {
    const { id } = req.params;
    const { format = 'markdown' } = req.query;
    const db = database.getDb();
    const diary = db.prepare('SELECT * FROM diaries WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!diary) throw new AppError('日记不存在', 404, 'DIARY_NOT_FOUND');

    const tags = db.prepare('SELECT t.* FROM tags t INNER JOIN diary_tags dt ON t.id = dt.tag_id WHERE dt.diary_id = ?').all(id);
    const manualEntries = db.prepare('SELECT * FROM manual_entries WHERE diary_id = ? ORDER BY position ASC, created_at ASC').all(id);

    let content, contentType, filename;
    if (format === 'html') {
      content = markdownService.exportToHtml(diary, tags, manualEntries);
      contentType = 'text/html'; filename = `diary-${diary.date}.html`;
    } else {
      content = markdownService.exportToMarkdown(diary, tags, manualEntries);
      contentType = 'text/markdown'; filename = `diary-${diary.date}.md`;
    }

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(content);
  }

  async exportDiaries(req, res, next) {
    const { start_date, end_date, format = 'markdown' } = req.body;
    const db = database.getDb();
    let sql = 'SELECT * FROM diaries WHERE user_id = ?';
    const params = [req.user.id];
    if (start_date) { sql += ' AND date >= ?'; params.push(start_date); }
    if (end_date) { sql += ' AND date <= ?'; params.push(end_date); }
    sql += ' ORDER BY date ASC';

    const diaries = db.prepare(sql).all(...params);
    if (diaries.length === 0) throw new AppError('没有找到日记', 404, 'NO_DIARIES');

    const allContent = [];
    for (const diary of diaries) {
      const tags = db.prepare('SELECT t.* FROM tags t INNER JOIN diary_tags dt ON t.id = dt.tag_id WHERE dt.diary_id = ?').all(diary.id);
      const manualEntries = db.prepare('SELECT * FROM manual_entries WHERE diary_id = ? ORDER BY position ASC, created_at ASC').all(diary.id);
      allContent.push(markdownService.exportToMarkdown(diary, tags, manualEntries));
    }

    const content = allContent.join('\n\n---\n\n');
    const ext = format === 'html' ? 'html' : 'md';
    const contentType = format === 'html' ? 'text/html' : 'text/markdown';
    const filename = `diaries-export-${start_date || 'all'}-${end_date || 'all'}.${ext}`;

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(content);
  }

  async getDiaryStats(req, res, next) {
    const db = database.getDb();
    const userId = req.user.id;
    const totalCount = db.prepare('SELECT COUNT(*) as count FROM diaries WHERE user_id = ?').get(userId).count;
    const autoCount = db.prepare('SELECT COUNT(*) as count FROM diaries WHERE user_id = ? AND is_auto_generated = 1').get(userId).count;
    const manualCount = totalCount - autoCount;
    const avgMood = db.prepare('SELECT AVG(mood_score) as avg FROM diaries WHERE user_id = ? AND mood_score IS NOT NULL').get(userId).avg;

    res.json({
      success: true,
      data: { totalCount, autoCount, manualCount, avgMood: avgMood ? Math.round(avgMood * 10) / 10 : null }
    });
  }

  async getDiaryCalendar(req, res, next) {
    const { year, month } = req.params;
    const db = database.getDb();
    const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
    const endDate = `${year}-${String(month).padStart(2, '0')}-31`;

    const diaries = db.prepare(
      'SELECT id, date, title, mood_score FROM diaries WHERE user_id = ? AND date >= ? AND date <= ?'
    ).all(req.user.id, startDate, endDate);

    res.json({ success: true, data: { calendar: diaries } });
  }

  async searchDiaries(req, res, next) {
    const { q, page = 1, limit = 20 } = req.query;
    const db = database.getDb();
    const offset = (page - 1) * limit;
    const searchTerm = `%${q}%`;

    const diaries = db.prepare(
      'SELECT * FROM diaries WHERE user_id = ? AND (title LIKE ? OR content_md LIKE ?) ORDER BY date DESC LIMIT ? OFFSET ?'
    ).all(req.user.id, searchTerm, searchTerm, limit, offset);

    const total = db.prepare(
      'SELECT COUNT(*) as count FROM diaries WHERE user_id = ? AND (title LIKE ? OR content_md LIKE ?)'
    ).get(req.user.id, searchTerm, searchTerm).count;

    res.json({
      success: true,
      data: {
        diaries: diaries.map(d => ({ ...d, is_auto_generated: Boolean(d.is_auto_generated) })),
        pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) }
      }
    });
  }
}

module.exports = new DiaryController();