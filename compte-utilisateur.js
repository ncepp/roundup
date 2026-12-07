// Module : Compte utilisateur sécurisé (Connexion première utilisation + mot de passe haché + points)
const PROFILES_KEY = 'roundup_profiles_v2';
const CURRENT_USER_KEY = 'roundup_current_user_v2';

const RoundUpAuth = {
  async hashPassword(password) {
    const encoder = new TextEncoder();
    const data = encoder.encode('roundup_salt_' + password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
  },

  getProfiles() {
    return JSON.parse(localStorage.getItem(PROFILES_KEY) || '[]');
  },

  saveProfiles(profiles) {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  },

  getCurrentUser() {
    const id = sessionStorage.getItem(CURRENT_USER_KEY) || localStorage.getItem(CURRENT_USER_KEY);
    return this.getProfiles().find(p => p.id === id) || null;
  },

  async register(name, password, sportPrincipal = 'Boxe') {
    const cleanName = name.trim();
    if (!cleanName || !password || password.length < 4) {
      throw new Error('Nom requis et mot de passe de 4 caractères minimum.');
    }
    const profiles = this.getProfiles();
    if (profiles.some(p => p.name.toLowerCase() === cleanName.toLowerCase())) {
      throw new Error('Ce nom de compte existe déjà.');
    }
    const passwordHash = await this.hashPassword(password);
    const user = {
      id: 'user_' + Date.now().toString(36),
      name: cleanName,
      passwordHash,
      sportPrincipal,
      points: 0,
      claimedWeeks: [],
      createdAt: new Date().toISOString()
    };
    profiles.push(user);
    this.saveProfiles(profiles);
    localStorage.setItem(CURRENT_USER_KEY, user.id);
    return user;
  },

  async login(name, password) {
    const cleanName = name.trim();
    const profiles = this.getProfiles();
    const user = profiles.find(p => p.name.toLowerCase() === cleanName.toLowerCase());
    if (!user) throw new Error('Compte introuvable.');
    const hash = await this.hashPassword(password);
    if (user.passwordHash !== hash) throw new Error('Mot de passe incorrect.');
    localStorage.setItem(CURRENT_USER_KEY, user.id);
    return user;
  },

  logout() {
    localStorage.removeItem(CURRENT_USER_KEY);
    sessionStorage.removeItem(CURRENT_USER_KEY);
  },

  addPoints(pts, weekKey = null) {
    const user = this.getCurrentUser();
    if (!user) return 0;
    const profiles = this.getProfiles();
    const idx = profiles.findIndex(p => p.id === user.id);
    if (idx === -1) return 0;
    if (weekKey) {
      if (!profiles[idx].claimedWeeks) profiles[idx].claimedWeeks = [];
      if (profiles[idx].claimedWeeks.includes(weekKey)) return profiles[idx].points;
      profiles[idx].claimedWeeks.push(weekKey);
    }
    profiles[idx].points = (profiles[idx].points || 0) + pts;
    this.saveProfiles(profiles);
    return profiles[idx].points;
  },

  getUserSessionsKey() {
    const user = this.getCurrentUser();
    return user ? `roundup_sessions_${user.id}` : 'roundup_sessions_guest';
  }
};

window.RoundUpAuth = RoundUpAuth;
