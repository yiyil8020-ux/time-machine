const multer = require('multer');
const path = require('path');
const fs = require('fs');
const database = require('../config/database');
const logger = require('../config/logger');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const voiceService = require('../services/voiceService');

// 配置文件上传
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = process.env.UPLOAD_DIR || './uploads/voice';
    if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueName = `voice-${Date.now()}-${Math.round(Math.random() * 1E9)}${path.extname(file.originalname)}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['audio/wav', 'audio/mp3', 'audio/mpeg', 'audio/ogg', 'audio/webm', 'audio/flac'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new AppError('不支持的音频格式', 400, 'INVALID_FORMAT'), false);
    }
  }
}).single('audio');

class VoiceController {
  constructor() {
    this.uploadAudio = upload;
    this.processUpload = asyncHandler(this.processUpload.bind(this));
    this.transcribeAudio = asyncHandler(this.transcribeAudio.bind(this));
    this.getVoiceRecords = asyncHandler(this.getVoiceRecords.bind(this));
    this.getVoiceRecord = asyncHandler(this.getVoiceRecord.bind(this));
    this.deleteVoiceRecord = asyncHandler(this.deleteVoiceRecord.bind(this));
    this.getSupportedLanguages = asyncHandler(this.getSupportedLanguages.bind(this));
    this.retranscribeVoice = asyncHandler(this.retranscribeVoice.bind(this));
  }

  async processUpload(req, res, next) {
    if (!req.file) throw new AppError('请上传音频文件', 400, 'NO_FILE');

    const { diary_id, language } = req.body;
    const db = database.getDb();
    const audioUrl = `/uploads/voice/${req.file.filename}`;

    // 获取音频时长（简化处理）
    const duration = 0;

    // 自动转写
    let transcript = null;
    let confidence = null;
    try {
      const result = await voiceService.transcribe(audioUrl, language || 'zh-CN');
      transcript = result.text;
      confidence = result.confidence;
    } catch (err) {
      logger.warn('语音自动转写失败:', err.message);
    }

    const result = db.prepare(
      'INSERT INTO voice_records (user_id, diary_id, audio_url, duration_seconds, transcript, transcript_confidence, language) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(req.user.id, diary_id || null, audioUrl, duration, transcript, confidence, language || 'zh-CN');

    const record = db.prepare('SELECT * FROM voice_records WHERE id = ?').get(result.lastInsertRowid);
    logger.info(`语音上传成功: ${record.id}`);

    res.status(201).json({ success: true, message: '语音上传成功', data: { record } });
  }

  async transcribeAudio(req, res, next) {
    const { audio_url, language } = req.body;
    const result = await voiceService.transcribe(audio_url, language || 'zh-CN');
    res.json({ success: true, data: { transcript: result } });
  }

  async getVoiceRecords(req, res, next) {
    const { page = 1, limit = 20, diary_id } = req.query;
    const db = database.getDb();
    const offset = (page - 1) * limit;

    let sql = 'SELECT * FROM voice_records WHERE user_id = ?';
    let countSql = 'SELECT COUNT(*) as count FROM voice_records WHERE user_id = ?';
    const params = [req.user.id];
    const countParams = [req.user.id];

    if (diary_id) {
      sql += ' AND diary_id = ?'; countSql += ' AND diary_id = ?';
      params.push(diary_id); countParams.push(diary_id);
    }

    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), offset);

    const records = db.prepare(sql).all(...params);
    const total = db.prepare(countSql).get(...countParams).count;

    res.json({
      success: true,
      data: {
        records,
        pagination: { page: parseInt(page), limit: parseInt(limit), total, pages: Math.ceil(total / limit) }
      }
    });
  }

  async getVoiceRecord(req, res, next) {
    const { id } = req.params;
    const db = database.getDb();
    const record = db.prepare('SELECT * FROM voice_records WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!record) throw new AppError('语音记录不存在', 404, 'VOICE_NOT_FOUND');
    res.json({ success: true, data: { record } });
  }

  async deleteVoiceRecord(req, res, next) {
    const { id } = req.params;
    const db = database.getDb();
    const record = db.prepare('SELECT * FROM voice_records WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!record) throw new AppError('语音记录不存在', 404, 'VOICE_NOT_FOUND');

    // 删除文件
    const filePath = path.join(process.cwd(), record.audio_url);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);

    db.prepare('DELETE FROM voice_records WHERE id = ?').run(id);
    logger.info(`语音记录删除: ${id}`);
    res.json({ success: true, message: '语音记录删除成功' });
  }

  async getSupportedLanguages(req, res, next) {
    const languages = [
      { code: 'zh-CN', name: '中文（普通话）' },
      { code: 'en-US', name: 'English (US)' },
      { code: 'ja-JP', name: '日本語' }
    ];
    res.json({ success: true, data: { languages } });
  }

  async retranscribeVoice(req, res, next) {
    const { id } = req.params;
    const db = database.getDb();
    const record = db.prepare('SELECT * FROM voice_records WHERE id = ? AND user_id = ?').get(id, req.user.id);
    if (!record) throw new AppError('语音记录不存在', 404, 'VOICE_NOT_FOUND');

    const result = await voiceService.transcribe(record.audio_url, record.language);

    db.prepare(
      'UPDATE voice_records SET transcript = ?, transcript_confidence = ? WHERE id = ?'
    ).run(result.text, result.confidence, id);

    res.json({
      success: true, message: '重新转写成功',
      data: { transcript: result.text, confidence: result.confidence }
    });
  }
}

module.exports = new VoiceController();