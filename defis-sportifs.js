// Module : Défis sportifs hebdomadaires avec difficulté, points et récompenses
const CHALLENGE_TIERS = [
  { id: 'easy', label: 'Facile', minutes: 120, points: 50 },
  { id: 'medium', label: 'Intermédiaire', minutes: 240, points: 120 },
  { id: 'hard', label: 'Difficile', minutes: 360, points: 250 },
  { id: 'extreme', label: 'Élite', minutes: 480, points: 400 }
];

const RoundUpChallenges = {
  getTiers() {
    return CHALLENGE_TIERS;
  },

  getSelectedTier() {
    const id = localStorage.getItem('roundup_challenge_tier') || 'medium';
    return CHALLENGE_TIERS.find(t => t.id === id) || CHALLENGE_TIERS[1];
  },

  setSelectedTier(tierId) {
    const exists = CHALLENGE_TIERS.some(tier => tier.id === tierId);
    if (!exists) return false;
    localStorage.setItem('roundup_challenge_tier', tierId);
    return true;
  },

  // Formate une date locale sans conversion UTC (qui peut décaler le lundi au dimanche).
  toLocalISO(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  },

  getCurrentWeekKey() {
    const d = new Date();
    const day = d.getDay();
    d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
    return this.toLocalISO(d);
  },

  evaluateWeeklyChallenge(sessions) {
    const tier = this.getSelectedTier();
    const weekKey = this.getCurrentWeekKey();
    const todayKey = this.toLocalISO(new Date());
    const weekMins = (Array.isArray(sessions) ? sessions : [])
      .filter(s => typeof s.date === 'string' && s.date >= weekKey && s.date <= todayKey)
      .reduce((acc, s) => acc + Math.max(0, Number(s.duration) || 0), 0);

    const completed = weekMins >= tier.minutes;
    let totalPoints = null;
    if (completed && window.RoundUpAuth) {
      totalPoints = RoundUpAuth.addPoints(tier.points, `${weekKey}_${tier.id}`);
    }

    return {
      tier,
      weekKey,
      weekMins,
      percent: Math.min(100, Math.round((weekMins / tier.minutes) * 100)),
      completed,
      totalPoints
    };
  },

  getStreak(sessions) {
    if (!Array.isArray(sessions) || !sessions.length) return 0;
    const weeks = new Set(sessions.filter(s => /^\\d{4}-\\d{2}-\\d{2}$/.test(s.date || '')).map(s => {
      const d = new Date(s.date + 'T12:00:00');
      const day = d.getDay();
      d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
      return this.toLocalISO(d);
    }));

    let streak = 0;
    const cursor = new Date();
    const day = cursor.getDay();
    cursor.setDate(cursor.getDate() - day + (day === 0 ? -6 : 1));

    while (weeks.has(this.toLocalISO(cursor))) {
      streak++;
      cursor.setDate(cursor.getDate() - 7);
    }
    return streak;
  },

  getBadges(sessions) {
    const totalMins = sessions.reduce((a, s) => a + (Number(s.duration) || 0), 0);
    const streak = this.getStreak(sessions);
    return [
      { title: 'Premier pas', desc: '1 séance enregistrée', unlocked: sessions.length >= 1 },
      { title: 'Régularité', desc: '3 semaines consécutives', unlocked: streak >= 3 },
      { title: 'Endurance (10h)', desc: '600 min cumulées', unlocked: totalMins >= 600 },
      { title: 'Haute intensité', desc: 'Séance à 9/10 ou 10/10', unlocked: sessions.some(s => Number(s.intensity) >= 9) }
    ];
  }
};

window.RoundUpChallenges = RoundUpChallenges;
