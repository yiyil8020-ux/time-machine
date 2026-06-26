const database = require('../config/database');
const logger = require('../config/logger');
const markdownService = require('./markdownService');

class DiaryService {
  // 生成日记（从原始数据自动生成）
  async generateDiary(userId, date) {
    const db = database.getDb();

    // 1. 获取该日期的所有原始数据
    const rawDataList = db.prepare(
      'SELECT rd.*, ds.type as source_type, ds.name as source_name FROM raw_data rd INNER JOIN data_sources ds ON rd.source_id = ds.id WHERE rd.user_id = ? AND rd.captured_at LIKE ?'
    ).all(userId, `${date}%`);

    if (rawDataList.length === 0) {
      throw new Error('该日期没有可用的原始数据，请先同步数据源');
    }

    // 2. 分析原始数据，生成日记内容
    const sections = [];

    // 按数据源类型分组
    const groupedData = {};
    for (const raw of rawDataList) {
      if (!groupedData[raw.source_type]) {
        groupedData[raw.source_type] = [];
      }
      groupedData[raw.source_type].push(raw);
    }

    // 生成各部分的Markdown内容
    for (const [type, dataList] of Object.entries(groupedData)) {
      const content = this._generateSectionContent(type, dataList);
      if (content) {
        sections.push(content);
      }
    }

    // 3. 组装完整日记
    const dateObj = new Date(date);
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];
    const title = `${date} 星期${weekdays[dateObj.getDay()]} 自动日记`;

    const content_md = this._assembleDiary(title, date, sections);

    // 4. 渲染HTML
    const content_html = markdownService.render(content_md);

    // 5. 生成摘要
    const summary = this._generateSummary(groupedData);

    // 6. 保存日记
    const result = db.prepare(
      `INSERT INTO diaries (user_id, date, title, content_md, content_html, summary, is_auto_generated)
       VALUES (?, ?, ?, ?, ?, ?, 1)`
    ).run(userId, date, title, content_md, content_html, summary);

    const diary = db.prepare('SELECT * FROM diaries WHERE id = ?').get(result.lastInsertRowid);

    logger.info(`自动日记生成: ${date}`);

    return {
      diary: { ...diary, is_auto_generated: true },
      sections: sections.length,
      dataSources: Object.keys(groupedData)
    };
  }

  // 重新生成日记
  async regenerateDiary(diaryId, userId) {
    const db = database.getDb();
    const diary = db.prepare('SELECT * FROM diaries WHERE id = ? AND user_id = ?').get(diaryId, userId);

    if (!diary) {
      throw new Error('日记不存在');
    }

    // 生成新内容
    const result = await this.generateDiary(userId, diary.date);

    // 删除旧日记
    db.prepare('DELETE FROM diaries WHERE id = ?').run(diaryId);

    return result;
  }

  // 生成各部分的Markdown内容
  _generateSectionContent(sourceType, dataList) {
    switch (sourceType) {
      case 'wechat_sport':
        return this._generateWechatSportSection(dataList);
      case 'github':
        return this._generateGithubSection(dataList);
      case 'photos':
        return this._generatePhotosSection(dataList);
      case 'custom':
        return this._generateCustomSection(dataList);
      default:
        return null;
    }
  }

  // 生成微信运动部分
  _generateWechatSportSection(dataList) {
    let totalSteps = 0;
    for (const data of dataList) {
      const content = JSON.parse(data.content);
      if (content.steps && content.steps.length > 0) {
        totalSteps = Math.max(totalSteps, ...content.steps.map(s => s.step));
      }
    }

    if (totalSteps === 0) return null;

    let activityLevel = '轻松';
    if (totalSteps > 10000) activityLevel = '非常活跃';
    else if (totalSteps > 7000) activityLevel = '活跃';
    else if (totalSteps > 4000) activityLevel = '适度';

    return {
      title: '🏃 运动记录',
      content: `### 🏃 运动记录\n\n今天的步数为 **${totalSteps.toLocaleString()}** 步，活动水平：${activityLevel}。\n\n${totalSteps >= 10000 ? '🎉 恭喜完成万步目标！' : totalSteps >= 7000 ? '👍 保持良好的运动习惯！' : '💪 明天可以多走一些哦！'}`
    };
  }

  // 生成GitHub部分
  _generateGithubSection(dataList) {
    let totalCommits = 0;
    let pushEvents = 0;
    let pullRequests = 0;
    let issues = 0;
    const repos = new Set();
    const eventDetails = [];

    for (const data of dataList) {
      const content = JSON.parse(data.content);
      if (content.stats) {
        totalCommits += content.stats.totalCommits || 0;
        pushEvents += content.stats.pushEvents || 0;
        pullRequests += content.stats.pullRequests || 0;
        issues += content.stats.issues || 0;
      }
      if (content.repos) {
        content.repos.forEach(r => repos.add(r));
      }
    }

    if (totalCommits === 0 && pushEvents === 0 && pullRequests === 0) return null;

    let content = `### 💻 开发活动\n\n`;

    if (totalCommits > 0) {
      content += `- 提交了 **${totalCommits}** 个代码提交\n`;
    }
    if (pushEvents > 0) {
      content += `- 推送了 **${pushEvents}** 次\n`;
    }
    if (pullRequests > 0) {
      content += `- 创建/处理了 **${pullRequests}** 个Pull Request\n`;
    }
    if (issues > 0) {
      content += `- 处理了 **${issues}** 个Issue\n`;
    }
    if (repos.size > 0) {
      content += `- 涉及的项目：${Array.from(repos).join('、')}\n`;
    }

    return {
      title: '💻 开发活动',
      content
    };
  }

  // 生成照片部分
  _generatePhotosSection(dataList) {
    let totalPhotos = 0;
    const photoList = [];

    for (const data of dataList) {
      const content = JSON.parse(data.content);
      if (content.photos) {
        totalPhotos += content.photos.length;
        photoList.push(...content.photos);
      }
    }

    if (totalPhotos === 0) return null;

    let content = `### 📷 影像记录\n\n今天拍摄了 **${totalPhotos}** 张照片。\n\n`;

    // 如果有照片列表，显示部分
    if (photoList.length > 0) {
      content += '#### 精选照片\n\n';
      for (const photo of photoList.slice(0, 3)) {
        content += `- ${photo.description || '照片'} (${photo.time || '时间未知'})\n`;
      }
      if (photoList.length > 3) {
        content += `- ...还有 ${photoList.length - 3} 张照片\n`;
      }
    }

    return {
      title: '📷 影像记录',
      content
    };
  }

  // 生成自定义数据部分
  _generateCustomSection(dataList) {
    if (dataList.length === 0) return null;

    let content = `### 📊 自定义数据\n\n`;

    for (const data of dataList) {
      const parsed = JSON.parse(data.content);
      const dataContent = parsed.data;

      if (typeof dataContent === 'object' && dataContent !== null) {
        // 如果是对象，显示关键字段
        const keys = Object.keys(dataContent).slice(0, 5);
        for (const key of keys) {
          const value = typeof dataContent[key] === 'object' ? JSON.stringify(dataContent[key]) : dataContent[key];
          content += `- **${key}**: ${value}\n`;
        }
      } else {
        content += `- ${dataContent}\n`;
      }
    }

    return {
      title: '📊 自定义数据',
      content
    };
  }

  // 组装完整日记
  _assembleDiary(title, date, sections) {
    let md = `# ${title}\n\n`;
    md += `> 📅 ${date} | 🤖 自动生成\n\n`;

    if (sections.length === 0) {
      md += '今天暂无数据记录。\n\n';
      md += '*你可以手动添加今天的记录。*';
      return md;
    }

    // 添加各部分
    for (const section of sections) {
      md += section.content + '\n\n';
    }

    // 添加分隔线和说明
    md += '---\n\n';
    md += '*以上内容由"个人时光机"自动生成，你可以手动编辑或补充。*';

    return md;
  }

  // 生成摘要
  _generateSummary(groupedData) {
    const parts = [];

    if (groupedData.wechat_sport) {
      parts.push('运动');
    }
    if (groupedData.github) {
      parts.push('编程');
    }
    if (groupedData.photos) {
      parts.push('拍照');
    }

    if (parts.length === 0) return '今天有数据记录';

    return `今天的活动包括：${parts.join('、')}`;
  }
}

module.exports = new DiaryService();