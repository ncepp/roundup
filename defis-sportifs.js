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
    localStorage.setItem('roundup_challenge_tier', tierId);
  },

  getCurrentWeekKey() {
    const d = new Date();
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    return d.toISOString().slice(0, 10);
  },

  evaluateWeeklyChallenge(sessions) {
    const tier = this.getSelectedTier();
    const weekKey = this.getCurrentWeekKey();
    const weekMins = sessions
      .filter(s => s.date >= weekKey)
      .reduce((acc, s) => acc + (Number(s.duration) || 0), 0);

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
    if (!sessions.length) return 0;
    const weeks = new Set(sessions.map(s => {
      const d = new Date(s.date + 'T12:00:00');
      const day = d.getDay();
      d.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
      return d.toISOString().slice(0, 10);
    }));

    let streak = 0;
    const cursor = new Date();
    const day = cursor.getDay();
    cursor.setDate(cursor.getDate() - day + (day === 0 ? -6 : 1));

    while (weeks.has(cursor.toISOString().slice(0, 10))) {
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
