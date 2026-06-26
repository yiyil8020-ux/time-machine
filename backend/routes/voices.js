const express = require('express');
const router = express.Router();
const voiceController = require('../controllers/voiceController');
const { validate, voiceSchemas, commonSchemas } = require('../middleware/validate');

// 上传语音文件
router.post('/upload',
  voiceController.uploadAudio,
  validate(voiceSchemas.upload),
  voiceController.processUpload
);

// 语音转文字
router.post('/transcribe',
  validate(voiceSchemas.transcribe),
  voiceController.transcribeAudio
);

// 获取语音记录列表
router.get('/',
  voiceController.getVoiceRecords
);

// 获取单个语音记录
router.get('/:id',
  validate(commonSchemas.id, 'params'),
  voiceController.getVoiceRecord
);

// 删除语音记录
router.delete('/:id',
  validate(commonSchemas.id, 'params'),
  voiceController.deleteVoiceRecord
);

// 获取支持的语言列表
router.get('/languages/list',
  voiceController.getSupportedLanguages
);

// 重新转写语音
router.post('/:id/retranscribe',
  validate(commonSchemas.id, 'params'),
  voiceController.retranscribeVoice
);

module.exports = router;