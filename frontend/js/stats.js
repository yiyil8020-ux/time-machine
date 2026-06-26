// stats.js - Statistics module for Time Machine

const Stats = {
  init() {},

  async loadStats() {
    await Promise.all([
      this.loadOverview(),
      this.loadMoodChart(),
      this.loadWordCloud()
    ]);
  },

  async loadOverview() {
    try {
      const result = await API.getOverview();
      if (result.success) {
        const data = result.data;
        document.getElementById('stat-diaries').textContent = data.totalDiaries || 0;
        document.getElementById('stat-streak').textContent = data.streak || 0;
        document.getElementById('stat-sources').textContent = data.totalSources || 0;
        document.getElementById('stat-tags').textContent = data.totalTags || 0;
      }
    } catch (error) {
      console.error('Load overview failed:', error);
    }
  },

  async loadMoodChart() {
    const container = document.getElementById('mood-chart');
    if (!container) return;

    try {
      const result = await API.getMoodStats();
      if (result.success && result.data.distribution.length > 0) {
        const distribution = result.data.distribution;
        const maxCount = Math.max(...distribution.map(d => d.count));

        let html = '<div style="display:flex;gap:1rem;align-items:flex-end;height:150px">';
        for (let i = 1; i <= 5; i++) {
          const item = distribution.find(d => d.mood_score === i);
          const count = item ? item.count : 0;
          const height = maxCount > 0 ? (count / maxCount) * 100 : 0;

          html += `
            <div style="flex:1;text-align:center">
              <div style="background:var(--accent);height:${height}px;border-radius:4px 4px 0 0;min-height:4px"></div>
              <div style="margin-top:0.5rem">${Utils.getMoodEmoji(i)}</div>
              <div style="font-size:0.8rem;color:var(--text-muted)">${count}天</div>
            </div>
          `;
        }
        html += '</div>';
        container.innerHTML = html;
      } else {
        container.innerHTML = '<p class="empty-state">暂无心情数据</p>';
      }
    } catch (error) {
      container.innerHTML = '<p class="empty-state">加载失败</p>';
    }
  },

  async loadWordCloud() {
    const container = document.getElementById('word-cloud');
    if (!container) return;

    try {
      const result = await API.getWordCloud(30);
      if (result.success && result.data.words.length > 0) {
        const words = result.data.words.slice(0, 50);
        const maxCount = words[0].count;

        container.innerHTML = words.map(word => {
          const size = 0.8 + (word.count / maxCount) * 1.2;
          return `<span class="word-cloud-item" style="font-size:${size}rem">${word.text}</span>`;
        }).join('');
      } else {
        container.innerHTML = '<p class="empty-state">暂无词云数据</p>';
      }
    } catch (error) {
      container.innerHTML = '<p class="empty-state">加载失败</p>';
    }
  }
};
