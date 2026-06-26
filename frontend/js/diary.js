// diary.js - Diary module for Time Machine

const Diary = {
  currentPage: 1,
  currentDiary: null,

  init() {
    this.bindEvents();
  },

  bindEvents() {
    // Search
    const searchInput = document.getElementById('diary-search');
    if (searchInput) {
      searchInput.addEventListener('input', Utils.debounce(() => {
        this.searchDiaries(searchInput.value);
      }, 300));
    }

    // Sort
    const sortSelect = document.getElementById('diary-sort');
    if (sortSelect) {
      sortSelect.addEventListener('change', () => {
        this.loadDiaries();
      });
    }

    // New diary button
    const newDiaryBtn = document.getElementById('new-diary-btn');
    if (newDiaryBtn) {
      newDiaryBtn.addEventListener('click', () => {
        Editor.openNew();
      });
    }
  },

  async loadDiaries(page = 1) {
    const container = document.getElementById('diaries-list');
    if (!container) return;

    try {
      const sort = document.getElementById('diary-sort')?.value || 'date-desc';
      const [sortField, sortOrder] = sort.split('-');

      const result = await API.getDiaries({
        page,
        limit: 20,
        sort: sortField,
        order: sortOrder
      });

      if (result.success) {
        this.renderDiaryList(result.data.diaries, container);
        this.renderPagination(result.data.pagination);
        this.currentPage = page;
      }
    } catch (error) {
      container.innerHTML = '<p class="empty-state">加载失败</p>';
    }
  },

  renderDiaryList(diaries, container) {
    if (!diaries || diaries.length === 0) {
      container.innerHTML = '<p class="empty-state">暂无日记，点击"写日记"开始记录</p>';
      return;
    }

    container.innerHTML = diaries.map(diary => `
      <div class="diary-card" data-id="${diary.id}" onclick="Diary.viewDiary(${diary.id})">
        <div class="diary-card-header">
          <span class="diary-date">${diary.date}</span>
          <span class="diary-mood">${diary.mood_score ? Utils.getMoodEmoji(diary.mood_score) : ''}</span>
        </div>
        <div class="diary-title">${diary.title || diary.date}</div>
        <div class="diary-preview">${Utils.getPreview(diary.content_md)}</div>
        <div class="diary-tags">
          ${(diary.tags || []).map(tag => `<span class="tag" style="background:${tag.color}">${tag.name}</span>`).join('')}
        </div>
      </div>
    `).join('');
  },

  renderPagination(pagination) {
    const container = document.getElementById('diaries-pagination');
    if (!container || !pagination) return;

    const { page, pages } = pagination;
    if (pages <= 1) {
      container.innerHTML = '';
      return;
    }

    let html = '';
    if (page > 1) {
      html += `<button onclick="Diary.loadDiaries(${page - 1})">上一页</button>`;
    }
    for (let i = 1; i <= pages; i++) {
      html += `<button class="${i === page ? 'active' : ''}" onclick="Diary.loadDiaries(${i})">${i}</button>`;
    }
    if (page < pages) {
      html += `<button onclick="Diary.loadDiaries(${page + 1})">下一页</button>`;
    }
    container.innerHTML = html;
  },

  async searchDiaries(query) {
    const container = document.getElementById('diaries-list');
    if (!container) return;

    if (!query.trim()) {
      this.loadDiaries();
      return;
    }

    try {
      const result = await API.searchDiaries(query);
      if (result.success) {
        this.renderDiaryList(result.data.diaries, container);
      }
    } catch (error) {
      container.innerHTML = '<p class="empty-state">搜索失败</p>';
    }
  },

  async viewDiary(id) {
    try {
      const result = await API.getDiary(id);
      if (result.success) {
        this.currentDiary = result.data.diary;
        Editor.openEdit(result.data.diary);
      }
    } catch (error) {
      Utils.showToast('加载日记失败', 'error');
    }
  },

  async loadTodayDiary() {
    try {
      const result = await API.getTodayDiary();
      const todayContent = document.getElementById('today-content');
      const todayStatus = document.getElementById('today-status');

      if (result.success && result.data.diary) {
        const diary = result.data.diary;
        todayStatus.textContent = '已有日记';
        todayStatus.classList.add('active');
        todayContent.innerHTML = `
          <h4>${diary.title || diary.date}</h4>
          <p>${Utils.getPreview(diary.content_md, 200)}</p>
          <button class="btn-secondary" onclick="Diary.viewDiary(${diary.id})">查看详情</button>
        `;
      } else {
        todayStatus.textContent = '暂无日记';
        todayStatus.classList.remove('active');
        todayContent.innerHTML = `
          <p class="empty-state">今天还没有日记</p>
          <button class="btn-primary" onclick="Editor.openNew()">写日记</button>
          <button class="btn-secondary" style="margin-top:0.5rem" onclick="Diary.generateToday()">生成今日日记</button>
        `;
      }
    } catch (error) {
      console.error('Load today diary failed:', error);
    }
  },

  async generateToday() {
    try {
      Utils.showToast('正在生成日记...', 'info');
      const result = await API.generateDiary(Utils.getToday());
      if (result.success) {
        Utils.showToast('日记生成成功', 'success');
        this.loadTodayDiary();
      }
    } catch (error) {
      Utils.showToast(error.message || '生成失败', 'error');
    }
  }
};
