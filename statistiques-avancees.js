// Module : Statistiques avancées (Graphiques de progression, temps par sport, évolution de l'intensité)
const RoundUpAdvancedStats = {
  compute(sessions) {
    const bySport = {};
    const byWeek = {};

    sessions.forEach(s => {
      // Temps par sport
      if (!bySport[s.sport]) bySport[s.sport] = { minutes: 0, count: 0, intensitySum: 0 };
      bySport[s.sport].minutes += Number(s.duration) || 0;
      bySport[s.sport].count += 1;
      bySport[s.sport].intensitySum += Number(s.intensity) || 0;

      // Évolution hebdomadaire (temps & intensité)
      const d = new Date(s.date + 'T00:00:00');
      const day = d.getDay();
      const diff = d.getDate() - day + (day === 0 ? -6 : 1);
      const monday = new Date(d.setDate(diff)).toISOString().slice(0, 10);

      if (!byWeek[monday]) byWeek[monday] = { minutes: 0, intensitySum: 0, count: 0 };
      byWeek[monday].minutes += Number(s.duration) || 0;
      byWeek[monday].intensitySum += Number(s.intensity) || 0;
      byWeek[monday].count += 1;
    });

    const weeklySeries = Object.entries(byWeek)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-8)
      .map(([week, data]) => ({
        week,
        minutes: data.minutes,
        avgIntensity: +(data.intensitySum / data.count).toFixed(1)
      }));

    return { bySport, weeklySeries };
  },

  renderChartSVG(weeklySeries) {
    if (!weeklySeries.length) return '<p style="color:#8e93a4;font-size:0.84rem;">Pas encore assez de données pour le graphique.</p>';
    const maxMin = Math.max(...weeklySeries.map(w => w.minutes), 60);
    const bars = weeklySeries.map((w, idx) => {
      const h = Math.round((w.minutes / maxMin) * 80);
      const label = w.week.slice(5);
      return `
        <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;">
          <span style="font-size:0.68rem;color:#e2ff32;font-weight:700;">${w.avgIntensity}/10</span>
          <div style="width:100%;max-width:28px;height:85px;display:flex;align-items:flex-end;background:#191b22;border-radius:6px;padding:2px;">
            <div style="width:100%;height:${h}px;background:#e2ff32;border-radius:4px;"></div>
          </div>
          <span style="font-size:0.65rem;color:#8e93a4;">${label}</span>
        </div>
      `;
    }).join('');
    return `<div style="display:flex;gap:8px;align-items:flex-end;padding-top:8px;">${bars}</div>`;
  }
};

window.RoundUpAdvancedStats = RoundUpAdvancedStats;
