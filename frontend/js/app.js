// app.js - Main application controller for Time Machine

const App = {
  currentPage: 'dashboard',

  init() {
    // Initialize all modules
    Auth.init();
    Diary.init();
    Calendar.init();
    Editor.init();
    Voice.init();
    Stats.init();

    // Bind navigation
    this.bindNavigation();

    // Set current date
    this.setCurrentDate();

    // Load data if authenticated
    if (Auth.isLoggedIn()) {
      this.loadDashboard();
    }
  },

  bindNavigation() {
    document.querySelectorAll('.nav-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const page = item.dataset.page;
        if (page) {
          this.navigateTo(page);
        }
      });
    });
  },

  navigateTo(page) {
    this.currentPage = page;

    // Update active nav
    document.querySelectorAll('.nav-item').forEach(item => {
      item.classList.toggle('active', item.dataset.page === page);
    });

    // Show corresponding page
    document.querySelectorAll('.content-page').forEach(p => p.classList.remove('active'));
    const pageEl = document.getElementById(`page-${page}`);
    if (pageEl) {
      pageEl.classList.add('active');
    }

    // Update title
    const titles = {
      dashboard: '仪表盘',
      diaries: '日记列表',
      calendar: '日历视图',
      sources: '数据源',
      stats: '统计',
      settings: '设置'
    };
    document.getElementById('current-page-title').textContent = titles[page] || page;

    // Load page data
    this.loadPageData(page);
  },

  async loadPageData(page) {
    switch (page) {
      case 'dashboard':
        await this.loadDashboard();
        break;
      case 'diaries':
        await Diary.loadDiaries();
        break;
      case 'calendar':
        await Calendar.loadCalendar();
        break;
      case 'sources':
        await this.loadSources();
        break;
      case 'stats':
        await Stats.loadStats();
        break;
      case 'settings':
        await this.loadSettings();
        break;
    }
  },

  async loadDashboard() {
    await Promise.all([
      Diary.loadTodayDiary(),
      Stats.loadOverview(),
      this.loadRecentDiaries()
    ]);
  },

  async loadRecentDiaries() {
    const container = document.getElementById('recent-diaries');
    if (!container) return;

    try {
      const result = await API.getDiaries({ limit: 5 });
      if (result.success && result.data.diaries.length > 0) {
        container.innerHTML = result.data.diaries.map(diary => `
          <div class="diary-card" onclick="Diary.viewDiary(${diary.id})" style="padding:1rem;margin-bottom:0.5rem">
            <div style="display:flex;justify-content:space-between;align-items:center">
              <span class="diary-date">${diary.date}</span>
              <span class="diary-mood">${diary.mood_score ? Utils.getMoodEmoji(diary.mood_score) : ''}</span>
            </div>
            <div style="font-weight:600;margin:0.25rem 0">${diary.title || diary.date}</div>
            <div style="font-size:0.85rem;color:var(--text-muted)">${Utils.getPreview(diary.content_md, 80)}</div>
          </div>
        `).join('');
      } else {
        container.innerHTML = '<p class="empty-state">暂无日记</p>';
      }
    } catch (error) {
      container.innerHTML = '<p class="empty-state">加载失败</p>';
    }
  },

  async loadSources() {
    const container = document.getElementById('sources-list');
    if (!container) return;

    try {
      const result = await API.getDataSources();
      if (result.success && result.data.dataSources.length > 0) {
        container.innerHTML = result.data.dataSources.map(source => `
          <div class="source-card">
            <div class="source-info">
              <h4>${source.name}</h4>
              <p>类型: ${source.type} | 状态: ${source.is_active ? '启用' : '禁用'}</p>
              ${source.last_sync_at ? `<p>上次同步: ${new Date(source.last_sync_at).toLocaleString()}</p>` : ''}
            </div>
            <div class="source-actions">
              <button class="btn-secondary btn-sm" onclick="App.syncSource(${source.id})">同步</button>
              <button class="btn-secondary btn-sm" onclick="App.editSource(${source.id})">编辑</button>
              <button class="btn-secondary btn-sm" onclick="App.deleteSource(${source.id})">删除</button>
            </div>
          </div>
        `).join('');
      } else {
        container.innerHTML = '<p class="empty-state">暂无数据源，点击上方按钮添加</p>';
      }
    } catch (error) {
      container.innerHTML = '<p class="empty-state">加载失败</p>';
    }
  },

  async syncSource(id) {
    try {
      Utils.showToast('正在同步...', 'info');
      const result = await API.syncDataSource(id);
      if (result.success) {
        Utils.showToast('同步成功', 'success');
        this.loadSources();
      }
    } catch (error) {
      Utils.showToast(error.message || '同步失败', 'error');
    }
  },

  async deleteSource(id) {
    if (!confirm('确定要删除这个数据源吗？')) return;

    try {
      const result = await API.deleteDataSource(id);
      if (result.success) {
        Utils.showToast('删除成功', 'success');
        this.loadSources();
      }
    } catch (error) {
      Utils.showToast(error.message || '删除失败', 'error');
    }
  },

  editSource(id) {
    // TODO: Open edit modal
    Utils.showToast('编辑功能开发中', 'info');
  },

  async loadSettings() {
    try {
      const result = await API.getCurrentUser();
      if (result.success) {
        const user = result.data.user;
        document.getElementById('settings-username').value = user.username || '';
        document.getElementById('settings-email').value = user.email || '';
        document.getElementById('settings-timezone').value = user.timezone || 'Asia/Shanghai';
      }
    } catch (error) {
      console.error('Load settings failed:', error);
    }
  },

  setCurrentDate() {
    const dateEl = document.getElementById('current-date');
    if (dateEl) {
      dateEl.textContent = Utils.formatDateDisplay(Utils.getToday());
    }
  }
};

// Initialize app when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
