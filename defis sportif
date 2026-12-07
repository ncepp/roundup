// Module : Défis sportifs (Objectifs hebdomadaires, séries d'entraînements et récompenses)
const RoundUpChallenges = {
  getStreak(sessions) {
    if (!sessions.length) return 0;
    const weeks = new Set(sessions.map(s => {
      const d = new Date(s.date + 'T00:00:00');
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1);
      return new Date(d.setDate(diff)).toISOString().slice(0, 10);
    }));

    let streak = 0;
    let cursor = new Date();
    const day = cursor.getDay();
    cursor.setDate(cursor.getDate() - day + (day === 0 ? -6 : 1));

    while (weeks.has(cursor.toISOString().slice(0, 10))) {
      streak++;
      cursor.setDate(cursor.getDate() - 7);
    }
    return streak;
  },

  getBadges(sessions, weeklyGoal = 240) {
    const totalMins = sessions.reduce((a, s) => a + (Number(s.duration) || 0), 0);
    const streak = this.getStreak(sessions);
    return [
      { id: 'first', title: 'Premier pas', desc: 'Enregistrer 1 séance', unlocked: sessions.length >= 1 },
      { id: 'regular', title: 'Régularité (3 sem.)', desc: 'Série de 3 semaines actives', unlocked: streak >= 3 },
      { id: 'endurance', title: 'Cap des 10 heures', desc: 'Cumuler 600 minutes', unlocked: totalMins >= 600 },
      { id: 'intense', title: 'Haute intensité', desc: 'Séance à 9/10 ou 10/10', unlocked: sessions.some(s => Number(s.intensity) >= 9) }
    ];
  }
};

window.RoundUpChallenges = RoundUpChallenges;
