// auth.js - Authentication module for Time Machine

const Auth = {
  init() {
    this.bindEvents();
    this.checkAuth();
  },

  bindEvents() {
    // Login form
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
      loginForm.addEventListener('submit', (e) => this.handleLogin(e));
    }

    // Register form
    const registerForm = document.getElementById('register-form');
    if (registerForm) {
      registerForm.addEventListener('submit', (e) => this.handleRegister(e));
    }

    // Toggle forms
    const showRegister = document.getElementById('show-register');
    if (showRegister) {
      showRegister.addEventListener('click', (e) => {
        e.preventDefault();
        this.showForm('register');
      });
    }

    const showLogin = document.getElementById('show-login');
    if (showLogin) {
      showLogin.addEventListener('click', (e) => {
        e.preventDefault();
        this.showForm('login');
      });
    }

    // Logout
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
      logoutBtn.addEventListener('click', () => this.handleLogout());
    }
  },

  showForm(formName) {
    document.querySelectorAll('.auth-form').forEach(form => form.classList.remove('active'));
    const form = document.getElementById(`${formName}-form`);
    if (form) form.classList.add('active');
  },

  checkAuth() {
    const token = API.getToken();
    if (token) {
      this.showApp();
      this.loadUserInfo();
    } else {
      this.showAuth();
    }
  },

  showAuth() {
    document.getElementById('auth-page').classList.add('active');
    document.getElementById('app-page').classList.remove('active');
  },

  showApp() {
    document.getElementById('auth-page').classList.remove('active');
    document.getElementById('app-page').classList.add('active');
  },

  async handleLogin(e) {
    e.preventDefault();
    const email = document.getElementById('login-email').value;
    const password = document.getElementById('login-password').value;

    try {
      const result = await API.login(email, password);
      if (result.success) {
        API.setToken(result.data.token);
        this.showApp();
        this.loadUserInfo();
        Utils.showToast('登录成功', 'success');
        // Load initial data
        if (typeof App !== 'undefined') {
          App.loadDashboard();
        }
      }
    } catch (error) {
      Utils.showToast(error.message || '登录失败', 'error');
    }
  },

  async handleRegister(e) {
    e.preventDefault();
    const username = document.getElementById('reg-username').value;
    const email = document.getElementById('reg-email').value;
    const password = document.getElementById('reg-password').value;
    const confirmPassword = document.getElementById('reg-confirm').value;

    if (password !== confirmPassword) {
      Utils.showToast('两次输入的密码不一致', 'error');
      return;
    }

    try {
      const result = await API.register(username, email, password, confirmPassword);
      if (result.success) {
        API.setToken(result.data.token);
        this.showApp();
        this.loadUserInfo();
        Utils.showToast('注册成功', 'success');
      }
    } catch (error) {
      Utils.showToast(error.message || '注册失败', 'error');
    }
  },

  async loadUserInfo() {
    try {
      const result = await API.getCurrentUser();
      if (result.success) {
        const user = result.data.user;
        const avatar = document.getElementById('user-avatar');
        const name = document.getElementById('user-name');
        if (avatar) avatar.textContent = user.username.charAt(0).toUpperCase();
        if (name) name.textContent = user.username;
      }
    } catch (error) {
      // Token might be expired
      API.removeToken();
      this.showAuth();
    }
  },

  handleLogout() {
    API.removeToken();
    this.showAuth();
    Utils.showToast('已退出登录', 'info');
  },

  isLoggedIn() {
    return !!API.getToken();
  }
};
