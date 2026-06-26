// editor.js - Markdown editor module for Time Machine

const Editor = {
  currentDiaryId: null,
  currentMood: null,
  selectedTags: [],

  init() {
    this.bindEvents();
  },

  bindEvents() {
    // Save button
    const saveBtn = document.getElementById('editor-save');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => this.saveDiary());
    }

    // Cancel button
    const cancelBtn = document.getElementById('editor-cancel');
    if (cancelBtn) {
      cancelBtn.addEventListener('click', () => this.close());
    }

    // Mood selector
    document.querySelectorAll('.mood-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.setMood(parseInt(btn.dataset.mood));
      });
    });

    // Toolbar buttons
    document.querySelectorAll('.toolbar-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.handleToolbar(btn.dataset.action);
      });
    });

    // Preview toggle on textarea focus
    const content = document.getElementById('editor-content');
    if (content) {
      content.addEventListener('input', () => this.updatePreview());
    }
  },

  openNew() {
    this.currentDiaryId = null;
    this.currentMood = null;
    this.selectedTags = [];

    document.getElementById('editor-title').value = '';
    document.getElementById('editor-date').value = Utils.getToday();
    document.getElementById('editor-content').value = '';
    document.getElementById('editor-weather').value = '';
    document.getElementById('editor-location').value = '';

    this.clearMood();
    this.loadTags();
    this.showEditor();
  },

  openNewDate(dateStr) {
    this.openNew();
    document.getElementById('editor-date').value = dateStr;
  },

  openEdit(diary) {
    this.currentDiaryId = diary.id;
    this.currentMood = diary.mood_score;
    this.selectedTags = (diary.tags || []).map(t => t.id);

    document.getElementById('editor-title').value = diary.title || '';
    document.getElementById('editor-date').value = diary.date;
    document.getElementById('editor-content').value = diary.content_md || '';
    document.getElementById('editor-weather').value = diary.weather || '';
    document.getElementById('editor-location').value = diary.location || '';

    this.setMood(diary.mood_score);
    this.loadTags();
    this.showEditor();
  },

  openEditDate(dateStr) {
    // Try to load existing diary for this date
    API.getDiaryByDate(dateStr).then(result => {
      if (result.success && result.data.diary) {
        this.openEdit(result.data.diary);
      } else {
        this.openNewDate(dateStr);
      }
    }).catch(() => {
      this.openNewDate(dateStr);
    });
  },

  showEditor() {
    // Navigate to editor page
    document.querySelectorAll('.content-page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-editor').classList.add('active');
    document.getElementById('current-page-title').textContent = this.currentDiaryId ? '编辑日记' : '写日记';

    // Update nav
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  },

  close() {
    // Go back to diaries list
    document.querySelectorAll('.content-page').forEach(p => p.classList.remove('active'));
    document.getElementById('page-diaries').classList.add('active');
    document.getElementById('current-page-title').textContent = '日记列表';

    Diary.loadDiaries();
  },

  setMood(score) {
    this.currentMood = score;
    document.querySelectorAll('.mood-btn').forEach(btn => {
      btn.classList.toggle('active', parseInt(btn.dataset.mood) === score);
    });
  },

  clearMood() {
    this.currentMood = null;
    document.querySelectorAll('.mood-btn').forEach(btn => btn.classList.remove('active'));
  },

  async loadTags() {
    const picker = document.getElementById('tag-picker');
    if (!picker) return;

    try {
      const result = await API.getTags();
      if (result.success) {
        picker.innerHTML = result.data.tags.map(tag => `
          <span class="tag-option ${this.selectedTags.includes(tag.id) ? 'selected' : ''}"
                data-id="${tag.id}"
                onclick="Editor.toggleTag(${tag.id})">
            ${tag.name}
          </span>
        `).join('');
      }
    } catch (error) {
      picker.innerHTML = '';
    }
  },

  toggleTag(tagId) {
    const index = this.selectedTags.indexOf(tagId);
    if (index === -1) {
      this.selectedTags.push(tagId);
    } else {
      this.selectedTags.splice(index, 1);
    }

    document.querySelectorAll('.tag-option').forEach(el => {
      el.classList.toggle('selected', this.selectedTags.includes(parseInt(el.dataset.id)));
    });
  },

  handleToolbar(action) {
    const textarea = document.getElementById('editor-content');
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = textarea.value.substring(start, end);

    let replacement = '';
    switch (action) {
      case 'bold':
        replacement = `**${selected || '粗体文本'}**`;
        break;
      case 'italic':
        replacement = `*${selected || '斜体文本'}*`;
        break;
      case 'heading':
        replacement = `## ${selected || '标题'}`;
        break;
      case 'list':
        replacement = `- ${selected || '列表项'}`;
        break;
      case 'link':
        replacement = `[${selected || '链接文本'}](url)`;
        break;
      case 'voice':
        Voice.startRecording();
        return;
    }

    textarea.value = textarea.value.substring(0, start) + replacement + textarea.value.substring(end);
    textarea.focus();
    textarea.selectionStart = start;
    textarea.selectionEnd = start + replacement.length;
  },

  updatePreview() {
    // Could add live preview here
  },

  async saveDiary() {
    const title = document.getElementById('editor-title').value;
    const date = document.getElementById('editor-date').value;
    const content_md = document.getElementById('editor-content').value;
    const weather = document.getElementById('editor-weather').value;
    const location = document.getElementById('editor-location').value;

    if (!date) {
      Utils.showToast('请选择日期', 'error');
      return;
    }

    const data = {
      title,
      date,
      content_md,
      mood_score: this.currentMood,
      weather,
      location,
      tags: this.selectedTags
    };

    try {
      let result;
      if (this.currentDiaryId) {
        result = await API.updateDiary(this.currentDiaryId, data);
      } else {
        result = await API.createDiary(data);
      }

      if (result.success) {
        Utils.showToast('日记保存成功', 'success');
        this.close();
      }
    } catch (error) {
      Utils.showToast(error.message || '保存失败', 'error');
    }
  }
};
