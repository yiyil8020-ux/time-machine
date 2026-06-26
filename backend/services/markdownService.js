const { marked } = require('marked');
const hljs = require('highlight.js');

// 配置marked
marked.setOptions({
  highlight: function (code, lang) {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return hljs.highlight(code, { language: lang }).value;
      } catch (e) { }
    }
    return hljs.highlightAuto(code).value;
  },
  breaks: true,
  gfm: true
});

class MarkdownService {
  // 渲染Markdown为HTML
  render(markdown) {
    if (!markdown) return '';
    return marked(markdown);
  }

  // 导出为Markdown格式
  exportToMarkdown(diary, tags = [], manualEntries = []) {
    let md = `# ${diary.title || diary.date}\n\n`;
    md += `> 📅 ${diary.date}\n`;

    if (diary.mood_score) {
      const moods = ['', '😞', '😐', '🙂', '😊', '😄'];
      md += `> 心情：${moods[diary.mood_score]}\n`;
    }
    if (diary.weather) {
      md += `> 天气：${diary.weather}\n`;
    }
    if (diary.location) {
      md += `> 地点：${diary.location}\n`;
    }
    if (tags.length > 0) {
      md += `> 标签：${tags.map(t => t.name).join('、')}\n`;
    }

    md += '\n---\n\n';

    // 主要内容
    if (diary.content_md) {
      md += diary.content_md + '\n\n';
    }

    // 手动补充
    if (manualEntries.length > 0) {
      md += '## 📝 补充记录\n\n';
      for (const entry of manualEntries) {
        const time = new Date(entry.created_at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });

        switch (entry.entry_type) {
          case 'voice':
            md += `### 🎤 语音记录 (${time})\n\n`;
            md += `> ${entry.voice_transcript || '(语音内容)'}\n\n`;
            break;
          case 'photo':
            md += `### 📷 照片 (${time})\n\n`;
            md += `![照片](${entry.photo_url})\n\n`;
            if (entry.content) md += `${entry.content}\n\n`;
            break;
          case 'link':
            md += `### 🔗 链接 (${time})\n\n`;
            md += `[${entry.content}](${entry.link_url})\n\n`;
            break;
          default:
            md += `### 💬 记录 (${time})\n\n`;
            md += `${entry.content}\n\n`;
        }
      }
    }

    md += '---\n\n';
    md += `*导出自个人时光机 | ${new Date().toISOString()}*\n`;

    return md;
  }

  // 导出为HTML格式
  exportToHtml(diary, tags = [], manualEntries = []) {
    const md = this.exportToMarkdown(diary, tags, manualEntries);

    const html = this.render(md);

    return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${diary.title || diary.date} - 个人时光机</title>
  <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/highlight.js/11.9.0/styles/github.min.css">
  <style>
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      line-height: 1.6;
      max-width: 800px;
      margin: 0 auto;
      padding: 2rem;
      color: #333;
    }
    blockquote {
      border-left: 4px solid #3B82F6;
      padding: 0.5rem 1rem;
      margin: 1rem 0;
      background: #f8fafc;
      color: #64748b;
    }
    img { max-width: 100%; border-radius: 8px; }
    h1 { color: #1e293b; border-bottom: 2px solid #e2e8f0; padding-bottom: 0.5rem; }
    h2 { color: #334155; margin-top: 2rem; }
    h3 { color: #475569; }
    hr { border: none; border-top: 1px solid #e2e8f0; margin: 2rem 0; }
    code { background: #f1f5f9; padding: 0.2rem 0.4rem; border-radius: 4px; }
    pre code { background: none; padding: 0; }
    pre { background: #f8fafc; padding: 1rem; border-radius: 8px; overflow-x: auto; }
  </style>
</head>
<body>
${html}
</body>
</html>`;
  }

  // 生成Markdown模板
  generateTemplate(date, options = {}) {
    const dateObj = new Date(date);
    const weekdays = ['日', '一', '二', '三', '四', '五', '六'];

    let md = `# ${date} 星期${weekdays[dateObj.getDay()]}\n\n`;
    md += `> 📅 ${date}\n\n`;

    md += `## 今日概要\n\n${options.summary || '（在这里写今日概要）'}\n\n`;

    md += `## 主要活动\n\n`;
    md += `### 🔴 上午\n\n（上午的活动）\n\n`;
    md += `### 🟡 下午\n\n（下午的活动）\n\n`;
    md += `### 🔵 晚上\n\n（晚上的活动）\n\n`;

    md += `## 感想\n\n（在这里写今日感想）\n\n`;

    md += `## 明日计划\n\n（在这里写明日计划）\n`;

    return md;
  }
}

module.exports = new MarkdownService();