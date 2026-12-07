// Module : Espace coach (Suivi des progrès des sportifs via import de bilans)
const COACH_ATHLETES_KEY = 'roundup_coach_athletes_v1';

const RoundUpCoach = {
  getAthletes() {
    return JSON.parse(localStorage.getItem(COACH_ATHLETES_KEY) || '[]');
  },
  importAthleteReport(athleteName, sessions) {
    const athletes = this.getAthletes();
    const totalMinutes = sessions.reduce((a, s) => a + (Number(s.duration) || 0), 0);
    const avgIntensity = sessions.length
      ? +(sessions.reduce((a, s) => a + (Number(s.intensity) || 0), 0) / sessions.length).toFixed(1)
      : 0;

    const record = {
      id: 'ath_' + Date.now().toString(36),
      name: athleteName || 'Sportif',
      updatedAt: new Date().toISOString(),
      sessionsCount: sessions.length,
      totalMinutes,
      avgIntensity,
      sessions
    };

    const existingIdx = athletes.findIndex(a => a.name.toLowerCase() === record.name.toLowerCase());
    if (existingIdx >= 0) athletes[existingIdx] = record;
    else athletes.push(record);

    localStorage.setItem(COACH_ATHLETES_KEY, JSON.stringify(athletes));
    return record;
  }
};

window.RoundUpCoach = RoundUpCoach;
