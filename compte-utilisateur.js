// Module : Profil utilisateur complet (Création de profil, connexion, sécurité mot de passe & points)
const PROFILES_KEY = 'roundup_profiles_v3';
const CURRENT_USER_KEY = 'roundup_current_user_v3';

const RoundUpAuth = {
  async hashPassword(password) {
    const encoder = new TextEncoder();
    const data = encoder.encode('roundup_v3_salt_' + password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
  },

  getProfiles() {
    try {
      const raw = JSON.parse(localStorage.getItem(PROFILES_KEY) || '[]');
      return Array.isArray(raw) ? raw.filter(p => p && typeof p === 'object' && typeof p.id === 'string') : [];
    } catch (error) {
      console.warn('ROUNDUP: profils locaux illisibles, liste vide utilisée.', error);
      return [];
    }
  },

  saveProfiles(profiles) {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  },

  getCurrentUser() {
    const id = localStorage.getItem(CURRENT_USER_KEY);
    return this.getProfiles().find(p => p.id === id) || null;
  },

  async createProfile({ name, password, sportPrincipal = 'Boxe', weeklyGoal = 240 }) {
    const cleanName = (name || '').trim();
    if (!cleanName) throw new Error('Indique un nom de profil.');
    if (!password || password.length < 4) throw new Error('Choisis un mot de passe (4 caractères minimum).');

    const profiles = this.getProfiles();
    if (profiles.some(p => String(p.name || '').toLowerCase() === cleanName.toLowerCase())) {
      throw new Error('Ce profil existe déjà. Utilise l’onglet Connexion.');
    }

    const passwordHash = await this.hashPassword(password);
    const user = {
      id: 'prof_' + Date.now().toString(36),
      name: cleanName,
      passwordHash,
      sportPrincipal,
      weeklyGoal: Number(weeklyGoal) || 240,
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
    const cleanName = (name || '').trim();
    const profiles = this.getProfiles();
    const user = profiles.find(p => String(p.name || '').toLowerCase() === cleanName.toLowerCase());
    if (!user) throw new Error('Profil introuvable.');
    const hash = await this.hashPassword(password || '');
    if (user.passwordHash !== hash) throw new Error('Mot de passe incorrect.');
    localStorage.setItem(CURRENT_USER_KEY, user.id);
    return user;
  },

  updateProfile({ sportPrincipal, weeklyGoal }) {
    const current = this.getCurrentUser();
    if (!current) return null;
    const profiles = this.getProfiles();
    const idx = profiles.findIndex(p => p.id === current.id);
    if (idx === -1) return null;

    if (sportPrincipal) profiles[idx].sportPrincipal = sportPrincipal;
    if (weeklyGoal && Number(weeklyGoal) > 0) profiles[idx].weeklyGoal = Number(weeklyGoal);
    this.saveProfiles(profiles);
    return profiles[idx];
  },

  logout() {
    localStorage.removeItem(CURRENT_USER_KEY);
  },

  addPoints(pts, weekKey = null) {
    const current = this.getCurrentUser();
    if (!current) return 0;
    const profiles = this.getProfiles();
    const idx = profiles.findIndex(p => p.id === current.id);
    if (idx === -1) return 0;

    if (weekKey) {
      if (!Array.isArray(profiles[idx].claimedWeeks)) profiles[idx].claimedWeeks = [];
      if (profiles[idx].claimedWeeks.includes(weekKey)) return profiles[idx].points || 0;
      profiles[idx].claimedWeeks.push(weekKey);
    }

    profiles[idx].points = (profiles[idx].points || 0) + Number(pts || 0);
    this.saveProfiles(profiles);
    return profiles[idx].points;
  },

  getUserSessionsKey() {
    const user = this.getCurrentUser();
    return user ? `roundup_sessions_${user.id}` : 'roundup_sessions_guest';
  }
};

window.RoundUpAuth = RoundUpAuth;