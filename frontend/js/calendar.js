// calendar.js - Calendar view module for Time Machine

const Calendar = {
  currentYear: new Date().getFullYear(),
  currentMonth: new Date().getMonth() + 1,
  diaryMap: {},

  init() {
    this.bindEvents();
  },

  bindEvents() {
    const prevBtn = document.getElementById('cal-prev');
    const nextBtn = document.getElementById('cal-next');

    if (prevBtn) {
      prevBtn.addEventListener('click', () => this.prevMonth());
    }
    if (nextBtn) {
      nextBtn.addEventListener('click', () => this.nextMonth());
    }
  },

  async loadCalendar() {
    await this.loadMonth(this.currentYear, this.currentMonth);
  },

  async loadMonth(year, month) {
    this.currentYear = year;
    this.currentMonth = month;

    // Update header
    const header = document.getElementById('cal-month-year');
    if (header) {
      header.textContent = `${year}年${month}月`;
    }

    // Load diary data for this month
    try {
      const result = await API.getDiaryCalendar(year, month);
      if (result.success) {
        this.diaryMap = {};
        result.data.calendar.forEach(d => {
          this.diaryMap[d.date] = d;
        });
      }
    } catch (error) {
      console.error('Load calendar failed:', error);
    }

    this.renderGrid(year, month);
  },

  renderGrid(year, month) {
    const grid = document.getElementById('calendar-grid');
    if (!grid) return;

    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    const startWeekday = firstDay.getDay();
    const daysInMonth = lastDay.getDate();
    const today = Utils.getToday();

    let html = '';

    // Day headers
    const dayNames = ['日', '一', '二', '三', '四', '五', '六'];
    dayNames.forEach(name => {
      html += `<div class="cal-day-header">${name}</div>`;
    });

    // Empty cells before first day
    for (let i = 0; i < startWeekday; i++) {
      html += '<div class="cal-day" style="opacity:0.3"></div>';
    }

    // Day cells
    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const isToday = dateStr === today;
      const diary = this.diaryMap[dateStr];
      const hasDiary = !!diary;

      let classes = 'cal-day';
      if (isToday) classes += ' today';
      if (hasDiary) classes += ' has-diary';

      html += `<div class="${classes}" onclick="Calendar.selectDay('${dateStr}')">
        <span class="cal-day-number">${day}</span>
        ${diary && diary.mood_score ? `<span class="cal-day-mood">${Utils.getMoodEmoji(diary.mood_score)}</span>` : ''}
      </div>`;
    }

    grid.innerHTML = html;
  },

  prevMonth() {
    this.currentMonth--;
    if (this.currentMonth < 1) {
      this.currentMonth = 12;
      this.currentYear--;
    }
    this.loadMonth(this.currentYear, this.currentMonth);
  },

  nextMonth() {
    this.currentMonth++;
    if (this.currentMonth > 12) {
      this.currentMonth = 1;
      this.currentYear++;
    }
    this.loadMonth(this.currentYear, this.currentMonth);
  },

  async selectDay(dateStr) {
    const detail = document.getElementById('cal-day-detail');
    if (!detail) return;

    const diary = this.diaryMap[dateStr];

    if (diary) {
      detail.innerHTML = `
        <h4>${diary.title || dateStr}</h4>
        <p>${Utils.getPreview(diary.content_md, 200)}</p>
        <button class="btn-secondary" onclick="Diary.viewDiary(${diary.id})">查看详情</button>
        <button class="btn-secondary" onclick="Editor.openEditDate('${dateStr}')">编辑</button>
      `;
    } else {
      detail.innerHTML = `
        <p>${dateStr} 暂无日记</p>
        <button class="btn-primary" onclick="Editor.openNewDate('${dateStr}')">写日记</button>
      `;
    }
  }
};
