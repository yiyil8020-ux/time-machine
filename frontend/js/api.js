// api.js - API Client for Time Machine

const API = {
  baseUrl: 'http://localhost:3000/api',

  // Get auth token from localStorage
  getToken() {
    return localStorage.getItem('token');
  },

  // Set auth token
  setToken(token) {
    localStorage.setItem('token', token);
  },

  // Remove auth token
  removeToken() {
    localStorage.removeItem('token');
  },

  // Generic request method
  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    const token = this.getToken();
    
    const config = {
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
        ...options.headers
      },
      ...options
    };

    try {
      const response = await fetch(url, config);
      
      // Check if response is JSON
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        throw new Error('服务器返回了非JSON响应');
      }
      
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || `HTTP ${response.status}`);
      }

      return data;
    } catch (error) {
      if (error.message === 'Failed to fetch') {
        throw new Error('无法连接到服务器');
      }
      throw error;
    }
  },

  // GET request
  async get(endpoint) {
    return this.request(endpoint, { method: 'GET' });
  },

  // POST request
  async post(endpoint, body) {
    return this.request(endpoint, {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },

  // PUT request
  async put(endpoint, body) {
    return this.request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body)
    });
  },

  // DELETE request
  async delete(endpoint) {
    return this.request(endpoint, { method: 'DELETE' });
  },

  // ==================== Auth API ====================
  async login(email, password) {
    return this.post('/auth/login', { email, password });
  },

  async register(username, email, password, confirmPassword) {
    return this.post('/auth/register', { username, email, password, confirmPassword });
  },

  async getCurrentUser() {
    return this.get('/auth/me');
  },

  async changePassword(currentPassword, newPassword, confirmNewPassword) {
    return this.put('/auth/change-password', { currentPassword, newPassword, confirmNewPassword });
  },

  // ==================== Diary API ====================
  async getDiaries(params = {}) {
    const query = new URLSearchParams(params).toString();
    return this.get(`/diaries${query ? '?' + query : ''}`);
  },

  async getTodayDiary() {
    return this.get('/diaries/today');
  },

  async getDiaryByDate(date) {
    return this.get(`/diaries/date/${date}`);
  },

  async getDiary(id) {
    return this.get(`/diaries/${id}`);
  },

  async createDiary(data) {
    return this.post('/diaries', data);
  },

  async updateDiary(id, data) {
    return this.put(`/diaries/${id}`, data);
  },

  async deleteDiary(id) {
    return this.delete(`/diaries/${id}`);
  },

  async generateDiary(date) {
    return this.post('/diaries/generate', { date });
  },

  async searchDiaries(q, params = {}) {
    return this.get(`/diaries/search?q=${encodeURIComponent(q)}`);
  },

  async getDiaryStats() {
    return this.get('/diaries/stats/overview');
  },

  async getDiaryCalendar(year, month) {
    return this.get(`/diaries/calendar/${year}/${month}`);
  },

  // ==================== Manual Entry API ====================
  async getEntriesByDiary(diaryId) {
    return this.get(`/manual-entries/diary/${diaryId}`);
  },

  async createEntry(data) {
    return this.post('/manual-entries', data);
  },

  async updateEntry(id, data) {
    return this.put(`/manual-entries/${id}`, data);
  },

  async deleteEntry(id) {
    return this.delete(`/manual-entries/${id}`);
  },

  // ==================== Data Source API ====================
  async getDataSources() {
    return this.get('/data-sources');
  },

  async getDataSource(id) {
    return this.get(`/data-sources/${id}`);
  },

  async createDataSource(data) {
    return this.post('/data-sources', data);
  },

  async updateDataSource(id, data) {
    return this.put(`/data-sources/${id}`, data);
  },

  async deleteDataSource(id) {
    return this.delete(`/data-sources/${id}`);
  },

  async syncDataSource(id) {
    return this.post(`/data-sources/${id}/sync`);
  },

  async testDataSource(id) {
    return this.post(`/data-sources/${id}/test`);
  },

  async getSupportedTypes() {
    return this.get('/data-sources/types/list');
  },

  // ==================== Tag API ====================
  async getTags() {
    return this.get('/tags');
  },

  async createTag(data) {
    return this.post('/tags', data);
  },

  async updateTag(id, data) {
    return this.put(`/tags/${id}`, data);
  },

  async deleteTag(id) {
    return this.delete(`/tags/${id}`);
  },

  // ==================== Stats API ====================
  async getOverview() {
    return this.get('/stats/overview');
  },

  async getTrends(days = 30) {
    return this.get(`/stats/trends?days=${days}`);
  },

  async getMoodStats() {
    return this.get('/stats/mood');
  },

  async getWordCloud(days = 30) {
    return this.get(`/stats/word-cloud?days=${days}`);
  },

  // ==================== Voice API ====================
  async uploadVoice(formData) {
    const token = this.getToken();
    const response = await fetch(`${this.baseUrl}/voices/upload`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`
      },
      body: formData
    });
    return response.json();
  },

  async getVoiceRecords(params = {}) {
    const query = new URLSearchParams(params).toString();
    return this.get(`/voices${query ? '?' + query : ''}`);
  }
};
