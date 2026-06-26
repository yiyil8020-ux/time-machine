const Joi = require('joi');
const { AppError } = require('./errorHandler');

// 验证中间件工厂函数
const validate = (schema, source = 'body') => {
  return (req, res, next) => {
    const dataToValidate = req[source];
    
    const { error, value } = schema.validate(dataToValidate, {
      abortEarly: false, // 返回所有错误
      stripUnknown: true, // 移除未知字段
      convert: true // 自动类型转换
    });

    if (error) {
      const errorMessage = error.details
        .map(detail => detail.message)
        .join('; ');
      
      return next(new AppError(errorMessage, 400, 'VALIDATION_ERROR'));
    }

    // 将验证后的数据放回请求对象
    req[source] = value;
    next();
  };
};

// 通用验证规则
const commonSchemas = {
  // 分页参数
  pagination: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    sort: Joi.string().valid('created_at', 'updated_at', 'date').default('created_at'),
    order: Joi.string().valid('asc', 'desc').default('desc')
  }),

  // ID参数
  id: Joi.object({
    id: Joi.number().integer().positive().required()
  }),

  // 日期范围
  dateRange: Joi.object({
    start_date: Joi.date().iso().required(),
    end_date: Joi.date().iso().min(Joi.ref('start_date')).required()
  }),

  // 搜索参数
  search: Joi.object({
    q: Joi.string().min(1).max(100).required(),
    type: Joi.string().valid('diary', 'entry', 'tag'),
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20)
  })
};

// 用户相关验证
const userSchemas = {
  // 注册
  register: Joi.object({
    username: Joi.string().min(3).max(50).required()
      .messages({
        'string.min': '用户名至少3个字符',
        'string.max': '用户名最多50个字符',
        'any.required': '用户名为必填项'
      }),
    email: Joi.string().email().required()
      .messages({
        'string.email': '请输入有效的邮箱地址',
        'any.required': '邮箱为必填项'
      }),
    password: Joi.string().min(8).max(100).required()
      .pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#$%^&*])'))
      .messages({
        'string.min': '密码至少8个字符',
        'string.max': '密码最多100个字符',
        'string.pattern.base': '密码必须包含大小写字母、数字和特殊字符',
        'any.required': '密码为必填项'
      }),
    confirmPassword: Joi.string().valid(Joi.ref('password')).required()
      .messages({
        'any.only': '两次输入的密码不一致',
        'any.required': '请确认密码'
      })
  }),

  // 登录
  login: Joi.object({
    email: Joi.string().email().required(),
    password: Joi.string().required()
  }),

  // 更新用户信息
  update: Joi.object({
    username: Joi.string().min(3).max(50),
    email: Joi.string().email(),
    avatar_url: Joi.string().uri().allow('', null),
    timezone: Joi.string()
  }),

  // 修改密码
  changePassword: Joi.object({
    currentPassword: Joi.string().required(),
    newPassword: Joi.string().min(8).max(100).required()
      .pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[!@#$%^&*])')),
    confirmNewPassword: Joi.string().valid(Joi.ref('newPassword')).required()
  })
};

// 数据源验证
const dataSourceSchemas = {
  // 创建数据源
  create: Joi.object({
    type: Joi.string().valid('wechat_sport', 'github', 'photos', 'custom').required()
      .messages({
        'any.only': '不支持的数据源类型',
        'any.required': '数据源类型为必填项'
      }),
    name: Joi.string().min(1).max(100).required(),
    config: Joi.object().required(),
    sync_frequency: Joi.string().valid('daily', 'weekly', 'manual').default('daily')
  }),

  // 更新数据源
  update: Joi.object({
    name: Joi.string().min(1).max(100),
    config: Joi.object(),
    is_active: Joi.boolean(),
    sync_frequency: Joi.string().valid('daily', 'weekly', 'manual')
  }),

  // 数据源配置验证
  config: Joi.object({
    // 微信运动配置
    wechat: Joi.object({
      app_id: Joi.string().required(),
      app_secret: Joi.string().required(),
      user_id: Joi.string().required()
    }),
    // GitHub配置
    github: Joi.object({
      token: Joi.string().required(),
      username: Joi.string().required(),
      repos: Joi.array().items(Joi.string())
    }),
    // 自定义配置
    custom: Joi.object({
      api_url: Joi.string().uri().required(),
      api_key: Joi.string(),
      headers: Joi.object(),
      parser: Joi.string()
    })
  })
};

// 日记验证
const diarySchemas = {
  // 创建日记
  create: Joi.object({
    date: Joi.date().iso().required()
      .messages({
        'date.base': '请输入有效的日期',
        'any.required': '日期为必填项'
      }),
    title: Joi.string().max(200).allow('', null),
    content_md: Joi.string().allow('', null),
    mood_score: Joi.number().integer().min(1).max(5).allow(null),
    weather: Joi.string().max(50).allow('', null),
    location: Joi.string().max(200).allow('', null),
    tags: Joi.array().items(Joi.number().integer().positive())
  }),

  // 更新日记
  update: Joi.object({
    title: Joi.string().max(200).allow('', null),
    content_md: Joi.string().allow('', null),
    mood_score: Joi.number().integer().min(1).max(5).allow(null),
    weather: Joi.string().max(50).allow('', null),
    location: Joi.string().max(200).allow('', null),
    tags: Joi.array().items(Joi.number().integer().positive())
  }),

  // 查询日记
  query: Joi.object({
    page: Joi.number().integer().min(1).default(1),
    limit: Joi.number().integer().min(1).max(100).default(20),
    date: Joi.date().iso(),
    start_date: Joi.date().iso(),
    end_date: Joi.date().iso().min(Joi.ref('start_date')),
    mood_score: Joi.number().integer().min(1).max(5),
    tags: Joi.array().items(Joi.number().integer().positive()),
    search: Joi.string().max(100)
  })
};

// 手动补充验证
const manualEntrySchemas = {
  // 创建手动补充
  create: Joi.object({
    diary_id: Joi.number().integer().positive().required(),
    content: Joi.string().min(1).required()
      .messages({
        'string.min': '内容不能为空',
        'any.required': '内容为必填项'
      }),
    entry_type: Joi.string().valid('text', 'voice', 'photo', 'link').default('text'),
    voice_url: Joi.string().uri().when('entry_type', {
      is: 'voice',
      then: Joi.required()
    }),
    photo_url: Joi.string().uri().when('entry_type', {
      is: 'photo',
      then: Joi.required()
    }),
    link_url: Joi.string().uri().when('entry_type', {
      is: 'link',
      then: Joi.required()
    }),
    position: Joi.number().integer().min(0).default(0)
  }),

  // 更新手动补充
  update: Joi.object({
    content: Joi.string().min(1),
    position: Joi.number().integer().min(0)
  })
};

// 语音验证
const voiceSchemas = {
  // 上传语音
  upload: Joi.object({
    diary_id: Joi.number().integer().positive(),
    language: Joi.string().valid('zh-CN', 'en-US', 'ja-JP').default('zh-CN')
  }),

  // 语音转文字
  transcribe: Joi.object({
    audio_url: Joi.string().uri().required(),
    language: Joi.string().valid('zh-CN', 'en-US', 'ja-JP').default('zh-CN')
  })
};

// 标签验证
const tagSchemas = {
  // 创建标签
  create: Joi.object({
    name: Joi.string().min(1).max(50).required(),
    color: Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/).default('#3B82F6')
  }),

  // 更新标签
  update: Joi.object({
    name: Joi.string().min(1).max(50),
    color: Joi.string().pattern(/^#[0-9A-Fa-f]{6}$/)
  })
};

module.exports = {
  validate,
  commonSchemas,
  userSchemas,
  dataSourceSchemas,
  diarySchemas,
  manualEntrySchemas,
  voiceSchemas,
  tagSchemas
};