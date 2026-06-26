const fs = require('fs');
const path = require('path');
const logger = require('../config/logger');

class VoiceService {
  // 语音转文字
  // 支持多种语音识别服务：百度、讯飞、Google等
  async transcribe(audioUrl, language = 'zh-CN') {
    try {
      // 优先使用百度语音API
      if (process.env.BAIDU_API_KEY && process.env.BAIDU_SECRET_KEY) {
        return await this._transcribeWithBaidu(audioUrl, language);
      }

      // 备选：使用本地语音识别（Whisper）
      return await this._transcribeWithLocal(audioUrl, language);
    } catch (error) {
      logger.error('语音转写失败:', error);
      throw new Error(`语音转写失败: ${error.message}`);
    }
  }

  // 百度语音API
  async _transcribeWithBaidu(audioUrl, language) {
    const axios = require('axios');

    // 1. 获取access_token
    const tokenResponse = await axios.post(
      'https://aip.baidubce.com/oauth/2.0/token',
      null,
      {
        params: {
          grant_type: 'client_credentials',
          client_id: process.env.BAIDU_API_KEY,
          client_secret: process.env.BAIDU_SECRET_KEY
        }
      }
    );

    const accessToken = tokenResponse.data.access_token;

    // 2. 读取音频文件
    const audioPath = path.join(process.cwd(), audioUrl);
    const audioData = fs.readFileSync(audioPath);
    const base64Audio = audioData.toString('base64');

    // 3. 调用语音识别API
    const dev_pid = language === 'zh-CN' ? 1537 : language === 'en-US' ? 1737 : 1537;

    const response = await axios.post(
      `https://vop.baidu.com/server_api?access_token=${accessToken}`,
      {
        format: 'wav',
        rate: 16000,
        channel: 1,
        cuid: 'time-machine-' + Date.now(),
        token: accessToken,
        dev_pid: dev_pid,
        speech: base64Audio,
        len: audioData.length
      },
      {
        headers: { 'Content-Type': 'application/json' }
      }
    );

    if (response.data.err_no !== 0) {
      throw new Error(`百度语音API错误: ${response.data.err_msg}`);
    }

    return {
      text: response.data.result.join(''),
      confidence: 0.9,
      language: language
    };
  }

  // 本地语音识别（使用Whisper）
  async _transcribeWithLocal(audioUrl, language) {
    // 这里是一个伪代码实现
    // 实际应用中需要安装 whisper 包或调用 whisper API

    logger.info('使用本地语音识别（伪代码实现）');

    // 模拟语音转写结果
    return {
      text: '[语音转写功能需要配置百度语音API或Whisper服务]',
      confidence: 0,
      language: language,
      note: '请配置 BAIDU_API_KEY 和 BAIDU_SECRET_KEY 环境变量'
    };
  }

  // 获取支持的语言
  getSupportedLanguages() {
    return [
      { code: 'zh-CN', name: '中文（普通话）', dev_pid: 1537 },
      { code: 'en-US', name: 'English (US)', dev_pid: 1737 },
      { code: 'ja-JP', name: '日本語', dev_pid: 1736 }
    ];
  }

  // 验证音频文件
  validateAudioFile(filePath) {
    const allowedExtensions = ['.wav', '.mp3', '.ogg', '.webm', '.flac'];
    const ext = path.extname(filePath).toLowerCase();

    if (!allowedExtensions.includes(ext)) {
      throw new Error(`不支持的音频格式: ${ext}`);
    }

    const stats = fs.statSync(filePath);
    const maxSize = parseInt(process.env.MAX_FILE_SIZE) || 10 * 1024 * 1024;

    if (stats.size > maxSize) {
      throw new Error(`文件大小超过限制: ${stats.size} > ${maxSize}`);
    }

    return true;
  }
}

module.exports = new VoiceService();