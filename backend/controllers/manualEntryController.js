const database = require('../config/database');
const logger = require('../config/logger');
const { AppError, asyncHandler } = require('../middleware/errorHandler');

class ManualEntryController {
  constructor() {
    this.getEntriesByDiary = asyncHandler(this.getEntriesByDiary.bind(this));
    this.getEntry = asyncHandler(this.getEntry.bind(this));
    this.createEntry = asyncHandler(this.createEntry.bind(this));
    this.updateEntry = asyncHandler(this.updateEntry.bind(this));
    this.deleteEntry = asyncHandler(this.deleteEntry.bind(this));
    this.reorderEntries = asyncHandler(this.reorderEntries.bind(this));
    this.getUserEntries = asyncHandler(this.getUserEntries.bind(this));
  }

  async getEntriesByDiary(req, res, next) {
    const { diaryId } = req.params;
    const db = database.getDb();
    const diary = db.prepare('SELECT id FROM diaries WHERE id = ? AND user_id = ?').get(diaryId, req.user.id);
    if (!diary) throw new AppError('日记不存在', 404, 'DIARY_NOT_FOUND');

    const entries = db.prepare(
      'SELECT * FROM manual_entries WHERE diary_id = ? ORDER BY position ASC, created_at ASC'
    ).all(diaryId);

    res.json({ success: true, data: { entries } });
  }

  async getEntry(req, res, next) {
    const { id } = req.params;
    const db = database.getDb();
    const entry = db.prepare('SELECT * FROM manual_entries WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!entry) throw new AppError('手动补充不存在', 404, 'ENTRY_NOT_FOUND');
    res.json({ success: true, data: { entry } });
  }

  async createEntry(req, res, next) {
    const { diary_id, content, entry_type, voice_url, photo_url, link_url, position } = req.body;
    const db = database.getDb();

    const diary = db.prepare('SELECT id FROM diaries WHERE id = ? AND user_id = ?').get(diary_id, req.user.id);
    if (!diary) throw new AppError('日记不存在', 404, 'DIARY_NOT_FOUND');

    const maxPos = db.prepare('SELECT MAX(position) as max FROM manual_entries WHERE diary_id = ?').get(diary_id).max;
    const entryPosition = position !== undefined ? position : (maxPos !== null ? maxPos + 1 : 0);

    const result = db.prepare(
      'INSERT INTO manual_entries (diary_id, user_id, content, entry_type, voice_url, photo_url, link_url, position) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(diary_id, req.user.id, content, entry_type || 'text', voice_url, photo_url, link_url, entryPosition);

    const entry = db.prepare('SELECT * FROM manual_entries WHERE id = ?').get(result.lastInsertRowid);
    logger.info(`手动补充创建: 日记${diary_id}`);

    res.status(201).json({ success: true, message: '补充创建成功', data: { entry } });
  }

  async updateEntry(req, res, next) {
    const { id } = req.params;
    const { content, position } = req.body;
    const db = database.getDb();

    const existing = db.prepare('SELECT * FROM manual_entries WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!existing) throw new AppError('手动补充不存在', 404, 'ENTRY_NOT_FOUND');

    const updates = [];
    const values = [];
    if (content !== undefined) { updates.push('content = ?'); values.push(content); }
    if (position !== undefined) { updates.push('position = ?'); values.push(position); }
    updates.push('updated_at = CURRENT_TIMESTAMP');
    values.push(id, req.user.id);

    db.prepare(`UPDATE manual_entries SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`).run(...values);
    const entry = db.prepare('SELECT * FROM manual_entries WHERE id = ?').get(id);

    logger.info(`手动补充更新: ${id}`);
    res.json({ success: true, message: '补充更新成功', data: { entry } });
  }

  async deleteEntry(req, res, next) {
    const { id } = req.params;
    const db = database.getDb();
    const existing = db.prepare('SELECT * FROM manual_entries WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!existing) throw new AppError('手动补充不存在', 404, 'ENTRY_NOT_FOUND');
    db.prepare('DELETE FROM manual_entries WHERE id = ?').run(id);
    logger.info(`手动补充删除: ${id}`);
    res.json({ success: true, message: '补充删除成功' });
  }

  async reorderEntries(req, res, next) {
    const { entries } = req.body;
    const db = database.getDb();

    const reorder = db.transaction(() => {
      const stmt = db.prepare('UPDATE manual_entries SET position = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ?');
      for (const item of entries) {
        stmt.run(item.position, item.id, req.user.id);
      }
    });
    reorder();

    res.json({ success: true, message: '排序更新成功' });
  }

  async getUserEntries(req, res, next) {
    const { page = 1, limit = 20, type } = req.query;
    const db = database.getDb();
    const offset = (page - 1) * limit;

    let sql = 'SELECT me.*, d.date as diary_date FROM manual_entries me INNER JOIN diaries d ON me.diary_id = d.id WHERE me.user_id = ?';
    let countSql = 'SELECT COUNT(*) as count FROM manual_entries WHERE user_id = ?';
    const params = [req.user.id];
    const countParams = [req.user.id];

    if (type) {
      sql += ' AND me.entry_type = ?'; countSql += ' AND entry_type = ?';
      params.push(type); countParams.push(type);
    }

    sql += ' ORDER BY me.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), offset);

    const entries = db.prepare(sql).all(...params);
    const total = db.prepare(countSql).get(...countParams).count;

    res.json({
      success: true,
      data: {
        entries,
        pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) }
      }
    });
  }
}

module.exports = new ManualEntryController();