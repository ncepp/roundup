// Module : Espace coach dédié (Bascule mode coach + suivi uniquement des profils élèves/amis)
const COACH_FRIENDS_KEY = 'roundup_coach_friends_v2';

const RoundUpCoach = {
  getFriends() {
    return JSON.parse(localStorage.getItem(COACH_FRIENDS_KEY) || '[]');
  },

  saveFriends(list) {
    localStorage.setItem(COACH_FRIENDS_KEY, JSON.stringify(list));
  },

  importFriend(friendName, points, sessions) {
    const list = this.getFriends();
    const totalMinutes = sessions.reduce((a, s) => a + (Number(s.duration) || 0), 0);
    const avgIntensity = sessions.length
      ? +(sessions.reduce((a, s) => a + (Number(s.intensity) || 0), 0) / sessions.length).toFixed(1)
      : 0;

    const entry = {
      id: 'friend_' + Date.now().toString(36),
      name: (friendName || 'Élève').trim(),
      points: Number(points) || 0,
      sessionsCount: sessions.length,
      totalMinutes,
      avgIntensity,
      lastSession: sessions[0] || null,
      sessions,
      updatedAt: new Date().toLocaleDateString('fr-FR')
    };

    const idx = list.findIndex(f => f.name.toLowerCase() === entry.name.toLowerCase());
    if (idx >= 0) list[idx] = entry;
    else list.push(entry);

    this.saveFriends(list);
    return entry;
  },

  removeFriend(id) {
    this.saveFriends(this.getFriends().filter(f => f.id !== id));
  }
};

window.RoundUpCoach = RoundUpCoach;