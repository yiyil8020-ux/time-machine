const database = require('../config/database');
const logger = require('../config/logger');
const { AppError, asyncHandler } = require('../middleware/errorHandler');

class TagController {
  constructor() {
    this.getTags = asyncHandler(this.getTags.bind(this));
    this.getTag = asyncHandler(this.getTag.bind(this));
    this.createTag = asyncHandler(this.createTag.bind(this));
    this.updateTag = asyncHandler(this.updateTag.bind(this));
    this.deleteTag = asyncHandler(this.deleteTag.bind(this));
    this.getTagDiaries = asyncHandler(this.getTagDiaries.bind(this));
    this.mergeTags = asyncHandler(this.mergeTags.bind(this));
    this.getPopularTags = asyncHandler(this.getPopularTags.bind(this));
  }

  async getTags(req, res, next) {
    const db = database.getDb();
    const tags = db.prepare(
      'SELECT t.*, COUNT(dt.diary_id) as diary_count FROM tags t LEFT JOIN diary_tags dt ON t.id = dt.tag_id WHERE t.user_id = ? GROUP BY t.id ORDER BY t.name ASC'
    ).all(req.user.id);
    res.json({ success: true, data: { tags } });
  }

  async getTag(req, res, next) {
    const { id } = req.params;
    const db = database.getDb();
    const tag = db.prepare('SELECT * FROM tags WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!tag) throw new AppError('标签不存在', 404, 'TAG_NOT_FOUND');
    res.json({ success: true, data: { tag } });
  }

  async createTag(req, res, next) {
    const { name, color } = req.body;
    const db = database.getDb();
    const existing = db.prepare('SELECT id FROM tags WHERE name = ? AND user_id = ?').get(name, req.user.id);
    if (existing) throw new AppError('标签已存在', 400, 'TAG_EXISTS');

    const result = db.prepare('INSERT INTO tags (name, user_id, color) VALUES (?, ?, ?)').run(name, req.user.id, color || '#3B82F6');
    const tag = db.prepare('SELECT * FROM tags WHERE id = ?').get(result.lastInsertRowid);
    logger.info(`标签创建: ${name}`);
    res.status(201).json({ success: true, message: '标签创建成功', data: { tag } });
  }

  async updateTag(req, res, next) {
    const { id } = req.params;
    const { name, color } = req.body;
    const db = database.getDb();
    const existing = db.prepare('SELECT * FROM tags WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!existing) throw new AppError('标签不存在', 404, 'TAG_NOT_FOUND');

    const updates = [];
    const values = [];
    if (name) { updates.push('name = ?'); values.push(name); }
    if (color) { updates.push('color = ?'); values.push(color); }
    if (updates.length === 0) throw new AppError('没有需要更新的字段', 400, 'NO_UPDATES');
    values.push(id, req.user.id);

    db.prepare(`UPDATE tags SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`).run(...values);
    const tag = db.prepare('SELECT * FROM tags WHERE id = ?').get(id);
    logger.info(`标签更新: ${tag.name}`);
    res.json({ success: true, message: '标签更新成功', data: { tag } });
  }

  async deleteTag(req, res, next) {
    const { id } = req.params;
    const db = database.getDb();
    const existing = db.prepare('SELECT * FROM tags WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!existing) throw new AppError('标签不存在', 404, 'TAG_NOT_FOUND');
    db.prepare('DELETE FROM tags WHERE id = ?').run(id);
    logger.info(`标签删除: ${existing.name}`);
    res.json({ success: true, message: '标签删除成功' });
  }

  async getTagDiaries(req, res, next) {
    const { id } = req.params;
    const { page = 1, limit = 20 } = req.query;
    const db = database.getDb();
    const offset = (page - 1) * limit;

    const tag = db.prepare('SELECT * FROM tags WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!tag) throw new AppError('标签不存在', 404, 'TAG_NOT_FOUND');

    const diaries = db.prepare(
      'SELECT d.* FROM diaries d INNER JOIN diary_tags dt ON d.id = dt.diary_id WHERE dt.tag_id = ? AND d.user_id = ? ORDER BY d.date DESC LIMIT ? OFFSET ?'
    ).all(id, req.user.id, limit, offset);

    const total = db.prepare(
      'SELECT COUNT(*) as count FROM diary_tags dt INNER JOIN diaries d ON dt.diary_id = d.id WHERE dt.tag_id = ? AND d.user_id = ?'
    ).get(id, req.user.id).count;

    res.json({
      success: true,
      data: {
        diaries: diaries.map(d => ({ ...d, is_auto_generated: Boolean(d.is_auto_generated) })),
        pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) }
      }
    });
  }

  async mergeTags(req, res, next) {
    const { source_ids, target_id } = req.body;
    const db = database.getDb();

    const target = db.prepare('SELECT * FROM tags WHERE id = ? AND user_id = ?').get(target_id, req.user.id);
    if (!target) throw new AppError('目标标签不存在', 404, 'TAG_NOT_FOUND');

    const merge = db.transaction(() => {
      for (const sourceId of source_ids) {
        if (sourceId === target_id) continue;
        const entries = db.prepare('SELECT diary_id FROM diary_tags WHERE tag_id = ?').all(sourceId);
        const stmt = db.prepare('INSERT OR IGNORE INTO diary_tags (diary_id, tag_id) VALUES (?, ?)');
        for (const e of entries) {
          stmt.run(e.diary_id, target_id);
        }
        db.prepare('DELETE FROM diary_tags WHERE tag_id = ?').run(sourceId);
        db.prepare('DELETE FROM tags WHERE id = ? AND user_id = ?').run(sourceId, req.user.id);
      }
    });
    merge();

    logger.info(`标签合并: ${source_ids.length} -> ${target_id}`);
    res.json({ success: true, message: '标签合并成功', data: { tag: target } });
  }

  async getPopularTags(req, res, next) {
    const { limit = 10 } = req.query;
    const db = database.getDb();
    const tags = db.prepare(
      'SELECT t.*, COUNT(dt.diary_id) as diary_count FROM tags t LEFT JOIN diary_tags dt ON t.id = dt.tag_id WHERE t.user_id = ? GROUP BY t.id ORDER BY diary_count DESC LIMIT ?'
    ).all(req.user.id, limit);
    res.json({ success: true, data: { tags } });
  }
}

module.exports = new TagController();