const axios = require('axios');
const logger = require('../config/logger');
const database = require('../config/database');

// 支持的数据源类型
const SUPPORTED_TYPES = {
  wechat_sport: {
    name: '微信运动',
    description: '获取每日步数数据',
    configFields: [
      { name: 'app_id', label: 'App ID', required: true },
      { name: 'app_secret', label: 'App Secret', required: true },
      { name: 'user_id', label: '用户OpenID', required: true }
    ]
  },
  github: {
    name: 'GitHub',
    description: '获取代码提交、Issue、PR等活动',
    configFields: [
      { name: 'token', label: 'Personal Access Token', required: true },
      { name: 'username', label: 'GitHub用户名', required: true }
    ]
  },
  photos: {
    name: '手机相册',
    description: '获取每日拍摄的照片（需客户端配合）',
    configFields: [
      { name: 'api_url', label: '照片API地址', required: true },
      { name: 'api_key', label: 'API密钥', required: false }
    ]
  },
  custom: {
    name: '自定义数据源',
    description: '通过API获取自定义数据',
    configFields: [
      { name: 'api_url', label: 'API地址', required: true },
      { name: 'api_key', label: 'API密钥', required: false },
      { name: 'headers', label: '自定义请求头', required: false },
      { name: 'parser', label: '数据解析函数', required: false }
    ]
  }
};

class DataSourceService {
  // 获取支持的数据源类型
  getSupportedTypes() {
    return Object.entries(SUPPORTED_TYPES).map(([key, value]) => ({
      type: key,
      ...value
    }));
  }

  // 验证配置
  validateConfig(type, config) {
    const typeConfig = SUPPORTED_TYPES[type];
    if (!typeConfig) {
      return { valid: false, message: `不支持的数据源类型: ${type}` };
    }

    for (const field of typeConfig.configFields) {
      if (field.required && !config[field.name]) {
        return { valid: false, message: `缺少必填配置项: ${field.label}` };
      }
    }

    return { valid: true };
  }

  // 测试连接
  async testConnection(type, config) {
    try {
      switch (type) {
        case 'wechat_sport':
          return await this._testWechatConnection(config);
        case 'github':
          return await this._testGithubConnection(config);
        case 'photos':
          return await this._testPhotosConnection(config);
        case 'custom':
          return await this._testCustomConnection(config);
        default:
          throw new Error(`不支持的数据源类型: ${type}`);
      }
    } catch (error) {
      logger.error(`数据源连接测试失败 (${type}):`, error.message);
      return {
        success: false,
        message: `连接测试失败: ${error.message}`
      };
    }
  }

  // 同步数据
  async syncData(dataSource, userId) {
    const { type, config: configStr, id: sourceId } = dataSource;
    const config = JSON.parse(configStr);

    try {
      let result;
      switch (type) {
        case 'wechat_sport':
          result = await this._syncWechatData(config, userId, sourceId);
          break;
        case 'github':
          result = await this._syncGithubData(config, userId, sourceId);
          break;
        case 'photos':
          result = await this._syncPhotosData(config, userId, sourceId);
          break;
        case 'custom':
          result = await this._syncCustomData(config, userId, sourceId);
          break;
        default:
          throw new Error(`不支持的数据源类型: ${type}`);
      }

      return {
        success: true,
        message: '数据同步成功',
        data: result
      };
    } catch (error) {
      logger.error(`数据同步失败 (${type}):`, error.message);
      throw error;
    }
  }

  // ==================== 微信运动 ====================

  async _testWechatConnection(config) {
    const { app_id, app_secret } = config;
    // 获取access_token
    const response = await axios.get('https://api.weixin.qq.com/cgi-bin/token', {
      params: {
        grant_type: 'client_credential',
        appid: app_id,
        secret: app_secret
      }
    });

    if (response.data.errcode) {
      throw new Error(`微信API错误: ${response.data.errmsg}`);
    }

    return { success: true, message: '连接成功' };
  }

  async _syncWechatData(config, userId, sourceId) {
    const { app_id, app_secret, user_id } = config;

    // 1. 获取access_token
    const tokenResponse = await axios.get('https://api.weixin.qq.com/cgi-bin/token', {
      params: {
        grant_type: 'client_credential',
        appid: app_id,
        secret: app_secret
      }
    });

    if (tokenResponse.data.errcode) {
      throw new Error(`获取access_token失败: ${tokenResponse.data.errmsg}`);
    }

    const accessToken = tokenResponse.data.access_token;

    // 2. 获取运动数据（使用微信运动API）
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const timestamp = Math.floor(yesterday.getTime() / 1000);

    const sportResponse = await axios.post(
      `https://api.weixin.qq.com/cgi-bin/user/delfavorites?access_token=${accessToken}`,
      {
        openid: user_id,
        timestamp: timestamp
      }
    );

    // 3. 保存数据
    const db = database.getDb();
    const content = {
      steps: sportResponse.data.stepInfoList || [],
      date: yesterday.toISOString().slice(0, 10),
      source: 'wechat_sport'
    };

    db.prepare(
      'INSERT INTO raw_data (source_id, user_id, data_type, content, captured_at) VALUES (?, ?, ?, ?, ?)'
    ).run(sourceId, userId, 'steps', JSON.stringify(content), yesterday.toISOString());

    return { recordCount: 1 };
  }

  // ==================== GitHub ====================

  async _testGithubConnection(config) {
    const { token, username } = config;
    const response = await axios.get(`https://api.github.com/users/${username}`, {
      headers: { Authorization: `token ${token}` }
    });

    if (response.status !== 200) {
      throw new Error('GitHub API连接失败');
    }

    return { success: true, message: `连接成功: ${response.data.login}` };
  }

  async _syncGithubData(config, userId, sourceId) {
    const { token, username } = config;
    const headers = { Authorization: `token ${token}` };

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const since = yesterday.toISOString();

    const today = new Date();
    const until = today.toISOString();

    // 1. 获取事件
    const eventsResponse = await axios.get(
      `https://api.github.com/users/${username}/events`,
      { headers, params: { per_page: 100 } }
    );

    // 2. 过滤昨天的事件
    const yesterdayEvents = eventsResponse.data.filter(event => {
      const eventDate = new Date(event.created_at);
      return eventDate >= yesterday && eventDate < today;
    });

    // 3. 统计各类事件
    const stats = {
      pushEvents: 0,
      pullRequests: 0,
      issues: 0,
      reviews: 0,
      totalCommits: 0
    };

    const repos = new Set();

    for (const event of yesterdayEvents) {
      switch (event.type) {
        case 'PushEvent':
          stats.pushEvents++;
          stats.totalCommits += (event.payload.commits || []).length;
          repos.add(event.repo.name);
          break;
        case 'PullRequestEvent':
          stats.pullRequests++;
          repos.add(event.repo.name);
          break;
        case 'IssuesEvent':
          stats.issues++;
          repos.add(event.repo.name);
          break;
        case 'PullRequestReviewEvent':
          stats.reviews++;
          repos.add(event.repo.name);
          break;
      }
    }

    // 4. 保存数据
    const db = database.getDb();
    const content = {
      stats,
      repos: Array.from(repos),
      events: yesterdayEvents.map(e => ({
        type: e.type,
        repo: e.repo.name,
        created_at: e.created_at
      })),
      date: yesterday.toISOString().slice(0, 10),
      source: 'github'
    };

    db.prepare(
      'INSERT INTO raw_data (source_id, user_id, data_type, content, captured_at) VALUES (?, ?, ?, ?, ?)'
    ).run(sourceId, userId, 'commits', JSON.stringify(content), yesterday.toISOString());

    return { recordCount: 1, stats };
  }

  // ==================== 照片 ====================

  async _testPhotosConnection(config) {
    const { api_url, api_key } = config;
    const headers = api_key ? { Authorization: `Bearer ${api_key}` } : {};
    const response = await axios.get(api_url, { headers, timeout: 5000 });

    return {
      success: response.status === 200,
      message: response.status === 200 ? '连接成功' : '连接失败'
    };
  }

  async _syncPhotosData(config, userId, sourceId) {
    const { api_url, api_key } = config;
    const headers = api_key ? { Authorization: `Bearer ${api_key}` } : {};

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const response = await axios.get(api_url, {
      headers,
      params: {
        date: yesterday.toISOString().slice(0, 10),
        limit: 50
      }
    });

    const db = database.getDb();
    const content = {
      photos: response.data.photos || [],
      date: yesterday.toISOString().slice(0, 10),
      source: 'photos'
    };

    db.prepare(
      'INSERT INTO raw_data (source_id, user_id, data_type, content, captured_at) VALUES (?, ?, ?, ?, ?)'
    ).run(sourceId, userId, 'photos', JSON.stringify(content), yesterday.toISOString());

    return { recordCount: 1, photoCount: (response.data.photos || []).length };
  }

  // ==================== 自定义数据源 ====================

  async _testCustomConnection(config) {
    const { api_url, api_key, headers: customHeaders } = config;
    const headers = { ...customHeaders };
    if (api_key) headers['Authorization'] = `Bearer ${api_key}`;

    const response = await axios.get(api_url, { headers, timeout: 5000 });

    return {
      success: response.status === 200,
      message: response.status === 200 ? '连接成功' : '连接失败'
    };
  }

  async _syncCustomData(config, userId, sourceId) {
    const { api_url, api_key, headers: customHeaders } = config;
    const headers = { ...customHeaders };
    if (api_key) headers['Authorization'] = `Bearer ${api_key}`;

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const response = await axios.get(api_url, {
      headers,
      params: { date: yesterday.toISOString().slice(0, 10) }
    });

    const db = database.getDb();
    const content = {
      data: response.data,
      date: yesterday.toISOString().slice(0, 10),
      source: 'custom'
    };

    db.prepare(
      'INSERT INTO raw_data (source_id, user_id, data_type, content, captured_at) VALUES (?, ?, ?, ?, ?)'
    ).run(sourceId, userId, 'custom', JSON.stringify(content), yesterday.toISOString());

    return { recordCount: 1 };
  }
}

module.exports = new DataSourceService();