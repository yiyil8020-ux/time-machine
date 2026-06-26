/**
 * 单元测试文件 - 个人时光机后端
 * 使用 Jest 测试框架
 * 
 * 运行方式: npm test
 */

const request = require('supertest');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// 模拟数据库
let mockDb = {};
let mockStatements = {};

// 模拟 better-sqlite3
jest.mock('better-sqlite3', () => {
  return jest.fn().mockImplementation(() => ({
    pragma: jest.fn(),
    exec: jest.fn(),
    prepare: jest.fn().mockImplementation((sql) => {
      const key = sql.trim();
      if (!mockStatements[key]) {
        mockStatements[key] = {
          run: jest.fn().mockReturnValue({ lastInsertRowid: 1, changes: 1 }),
          get: jest.fn().mockReturnValue(null),
          all: jest.fn().mockReturnValue([])
        };
      }
      return mockStatements[key];
    }),
    transaction: jest.fn().mockImplementation((fn) => fn),
    close: jest.fn(),
    backup: jest.fn()
  }));
});

// 模拟日志
jest.mock('../config/logger', () => ({
  info: jest.fn(),
  error: jest.fn(),
  warn: jest.fn(),
  debug: jest.fn(),
  http: jest.fn()
}));

// 设置测试环境变量
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-key';
process.env.DB_PATH = ':memory:';

describe('个人时光机 - 单元测试', () => {

  // ==================== 1. 用户认证测试 ====================
  
  describe('用户认证 (Auth)', () => {
    test('1. 应该成功注册新用户', async () => {
      const app = require('../app');
      const userData = {
        username: 'testuser',
        email: 'test@example.com',
        password: 'TestPass123!',
        confirmPassword: 'TestPass123!'
      };

      const response = await request(app)
        .post('/api/auth/register')
        .send(userData);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user).toBeDefined();
      expect(response.body.data.token).toBeDefined();
    });

    test('2. 应该成功登录用户', async () => {
      // 先模拟数据库返回用户
      const hash = await bcrypt.hash('TestPass123!', 10);
      const mockUser = {
        id: 1,
        username: 'testuser',
        email: 'test@example.com',
        password_hash: hash,
        avatar_url: null,
        timezone: 'Asia/Shanghai'
      };

      // 设置模拟返回
      const db = require('../config/database').getDb();
      db.prepare('SELECT * FROM users WHERE email = ?').get.mockReturnValue(mockUser);

      const response = await request(require('../app'))
        .post('/api/auth/login')
        .send({ email: 'test@example.com', password: 'TestPass123!' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.token).toBeDefined();
    });

    test('3. 应该拒绝无效的登录凭证', async () => {
      const db = require('../config/database').getDb();
      db.prepare('SELECT * FROM users WHERE email = ?').get.mockReturnValue(null);

      const response = await request(require('../app'))
        .post('/api/auth/login')
        .send({ email: 'wrong@example.com', password: 'wrongpassword' });

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    test('4. 应该验证JWT令牌', () => {
      const payload = { id: 1, username: 'test', email: 'test@example.com' };
      const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '1h' });

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      expect(decoded.id).toBe(1);
      expect(decoded.username).toBe('test');
    });

    test('5. 应该拒绝过期的JWT令牌', () => {
      const payload = { id: 1, username: 'test', email: 'test@example.com' };
      const token = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: '0s' });

      expect(() => {
        jwt.verify(token, process.env.JWT_SECRET);
      }).toThrow('jwt expired');
    });
  });

  // ==================== 2. 日记功能测试 ====================
  
  describe('日记功能 (Diaries)', () => {
    let authToken;

    beforeAll(() => {
      // 生成测试token
      authToken = jwt.sign(
        { id: 1, username: 'test', email: 'test@example.com' },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );
    });

    test('6. 应该成功创建日记', async () => {
      const db = require('../config/database').getDb();
      db.prepare('SELECT id FROM diaries WHERE user_id = ? AND date = ?').get.mockReturnValue(null);
      db.prepare('INSERT INTO diaries').run.mockReturnValue({ lastInsertRowid: 1 });
      db.prepare('SELECT * FROM diaries WHERE id = ?').get.mockReturnValue({
        id: 1,
        user_id: 1,
        date: '2024-01-15',
        title: '测试日记',
        content_md: '# 今天天气很好',
        mood_score: 4,
        is_auto_generated: 0
      });

      const response = await request(require('../app'))
        .post('/api/diaries')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          date: '2024-01-15',
          title: '测试日记',
          content_md: '# 今天天气很好',
          mood_score: 4
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
    });

    test('7. 应该拒绝重复日期的日记', async () => {
      const db = require('../config/database').getDb();
      db.prepare('SELECT id FROM diaries WHERE user_id = ? AND date = ?').get.mockReturnValue({ id: 1 });

      const response = await request(require('../app'))
        .post('/api/diaries')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          date: '2024-01-15',
          title: '重复日记'
        });

      expect(response.status).toBe(400);
      expect(response.body.code).toBe('DIARY_EXISTS');
    });

    test('8. 应该获取日记列表', async () => {
      const db = require('../config/database').getDb();
      db.prepare('SELECT * FROM diaries WHERE user_id = ?').all.mockReturnValue([
        { id: 1, date: '2024-01-15', title: '日记1', is_auto_generated: 0 },
        { id: 2, date: '2024-01-14', title: '日记2', is_auto_generated: 1 }
      ]);
      db.prepare('SELECT COUNT(*) as count').get.mockReturnValue({ count: 2 });
      db.prepare('SELECT t.* FROM tags t').all.mockReturnValue([]);

      const response = await request(require('../app'))
        .get('/api/diaries')
        .set('Authorization', `Bearer ${authToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data.diaries)).toBe(true);
    });

    test('9. 应该验证必填字段', async () => {
      const response = await request(require('../app'))
        .post('/api/diaries')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          title: '缺少日期'
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });
  });

  // ==================== 3. 数据源测试 ====================
  
  describe('数据源管理 (Data Sources)', () => {
    let authToken;

    beforeAll(() => {
      authToken = jwt.sign(
        { id: 1, username: 'test', email: 'test@example.com' },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );
    });

    test('10. 应该成功创建数据源', async () => {
      const db = require('../config/database').getDb();
      db.prepare('INSERT INTO data_sources').run.mockReturnValue({ lastInsertRowid: 1 });
      db.prepare('SELECT * FROM data_sources WHERE id = ?').get.mockReturnValue({
        id: 1,
        user_id: 1,
        type: 'github',
        name: 'GitHub',
        config: '{"token":"test","username":"testuser"}',
        is_active: 1
      });

      const response = await request(require('../app'))
        .post('/api/data-sources')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          type: 'github',
          name: 'GitHub',
          config: { token: 'test', username: 'testuser' }
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
    });

    test('11. 应该拒绝不支持的数据源类型', async () => {
      const response = await request(require('../app'))
        .post('/api/data-sources')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          type: 'unsupported_type',
          name: 'Test'
        });

      expect(response.status).toBe(400);
    });
  });

  // ==================== 4. 标签测试 ====================
  
  describe('标签管理 (Tags)', () => {
    let authToken;

    beforeAll(() => {
      authToken = jwt.sign(
        { id: 1, username: 'test', email: 'test@example.com' },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );
    });

    test('12. 应该成功创建标签', async () => {
      const db = require('../config/database').getDb();
      db.prepare('SELECT id FROM tags WHERE name = ? AND user_id = ?').get.mockReturnValue(null);
      db.prepare('INSERT INTO tags').run.mockReturnValue({ lastInsertRowid: 1 });
      db.prepare('SELECT * FROM tags WHERE id = ?').get.mockReturnValue({
        id: 1, name: '工作', color: '#3B82F6', user_id: 1
      });

      const response = await request(require('../app'))
        .post('/api/tags')
        .set('Authorization', `Bearer ${authToken}`)
        .send({ name: '工作', color: '#3B82F6' });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
    });
  });

  // ==================== 5. 手动补充测试 ====================
  
  describe('手动补充 (Manual Entries)', () => {
    let authToken;

    beforeAll(() => {
      authToken = jwt.sign(
        { id: 1, username: 'test', email: 'test@example.com' },
        process.env.JWT_SECRET,
        { expiresIn: '1h' }
      );
    });

    test('13. 应该成功创建手动补充', async () => {
      const db = require('../config/database').getDb();
      db.prepare('SELECT id FROM diaries WHERE id = ? AND user_id = ?').get.mockReturnValue({ id: 1 });
      db.prepare('SELECT MAX(position) as max').get.mockReturnValue({ max: 0 });
      db.prepare('INSERT INTO manual_entries').run.mockReturnValue({ lastInsertRowid: 1 });
      db.prepare('SELECT * FROM manual_entries WHERE id = ?').get.mockReturnValue({
        id: 1, diary_id: 1, content: '补充内容', entry_type: 'text', position: 1
      });

      const response = await request(require('../app'))
        .post('/api/manual-entries')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          diary_id: 1,
          content: '补充内容'
        });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
    });
  });

  // ==================== 6. Markdown渲染测试 ====================
  
  describe('Markdown服务 (Markdown Service)', () => {
    test('14. 应该正确渲染Markdown为HTML', () => {
      const markdownService = require('../services/markdownService');
      const markdown = '# 标题\n\n这是一个**测试**段落。';
      const html = markdownService.render(markdown);

      expect(html).toContain('<h1>');
      expect(html).toContain('<strong>');
      expect(html).toContain('标题');
      expect(html).toContain('测试');
    });

    test('15. 应该正确导出日记为Markdown格式', () => {
      const markdownService = require('../services/markdownService');
      const diary = {
        date: '2024-01-15',
        title: '测试日记',
        content_md: '# 今天的活动\n\n写了很多代码。',
        mood_score: 4,
        weather: '晴天'
      };

      const result = markdownService.exportToMarkdown(diary, [], []);
      expect(result).toContain('2024-01-15');
      expect(result).toContain('测试日记');
      expect(result).toContain('写了很多代码');
    });
  });

  // ==================== 7. 健康检查测试 ====================
  
  describe('系统健康检查', () => {
    test('16. 健康检查端点应该返回正常状态', async () => {
      const response = await request(require('../app'))
        .get('/health');

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('服务运行正常');
    });

    test('17. 不存在的路由应该返回404', async () => {
      const response = await request(require('../app'))
        .get('/api/nonexistent');

      expect(response.status).toBe(404);
    });
  });

  // ==================== 8. 安全测试 ====================
  
  describe('安全测试', () => {
    test('18. 未认证请求应该被拒绝', async () => {
      const response = await request(require('../app'))
        .get('/api/diaries');

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('未提供认证令牌');
    });

    test('19. 无效token应该被拒绝', async () => {
      const response = await request(require('../app'))
        .get('/api/diaries')
        .set('Authorization', 'Bearer invalid-token');

      expect(response.status).toBe(401);
    });
  });

  // ==================== 9. 数据验证测试 ====================
  
  describe('数据验证', () => {
    test('20. 应该验证邮箱格式', async () => {
      const response = await request(require('../app'))
        .post('/api/auth/register')
        .send({
          username: 'testuser',
          email: 'invalid-email',
          password: 'TestPass123!',
          confirmPassword: 'TestPass123!'
        });

      expect(response.status).toBe(400);
    });

    test('21. 应该验证密码强度', async () => {
      const response = await request(require('../app'))
        .post('/api/auth/register')
        .send({
          username: 'testuser',
          email: 'test@example.com',
          password: 'weak',
          confirmPassword: 'weak'
        });

      expect(response.status).toBe(400);
    });
  });
});