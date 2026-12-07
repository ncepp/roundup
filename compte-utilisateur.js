// Module : Compte utilisateur (Gestion multi-profils locaux & préparation Cloud)
const PROFILES_KEY = 'roundup_profiles_v1';
const CURRENT_USER_KEY = 'roundup_current_user_v1';

const RoundUpAuth = {
  getProfiles() {
    return JSON.parse(localStorage.getItem(PROFILES_KEY) || '[]');
  },
  getCurrentUser() {
    const id = localStorage.getItem(CURRENT_USER_KEY);
    return this.getProfiles().find(p => p.id === id) || null;
  },
  createProfile(name, sportPrincipal = 'Boxe') {
    const profiles = this.getProfiles();
    const user = {
      id: 'user_' + Date.now().toString(36),
      name: name.trim(),
      sportPrincipal,
      createdAt: new Date().toISOString()
    };
    profiles.push(user);
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
    localStorage.setItem(CURRENT_USER_KEY, user.id);
    return user;
  },
  switchUser(userId) {
    localStorage.setItem(CURRENT_USER_KEY, userId);
  },
  getUserSessionsKey() {
    const user = this.getCurrentUser();
    return user ? `roundup_sessions_${user.id}` : 'roundup_sessions_v1';
  }
};

window.RoundUpAuth = RoundUpAuth;
