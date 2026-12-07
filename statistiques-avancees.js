// Module : Statistiques avancées (Graphique corrigé sur 6 semaines + temps par sport + intensité)
const RoundUpAdvancedStats = {
  getMondayISO(dateInput) {
    const d = typeof dateInput === 'string' ? new Date(dateInput + 'T12:00:00') : new Date(dateInput);
    const day = d.getDay();
    const diff = d.getDate() - day + (day === 0 ? -6 : 1);
    d.setDate(diff);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const da = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${da}`;
  },

  compute(sessions) {
    const bySport = {};
    const weekMap = {};

    // Génère toujours les 6 dernières semaines (même vides) pour éviter tout décalage/bug d'affichage
    const currentMonday = new Date(this.getMondayISO(new Date()) + 'T12:00:00');
    const last6Weeks = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(currentMonday);
      d.setDate(d.getDate() - i * 7);
      const iso = this.getMondayISO(d);
      last6Weeks.push(iso);
      weekMap[iso] = { week: iso, minutes: 0, intensitySum: 0, count: 0 };
    }

    sessions.forEach(s => {
      const dur = Math.max(0, Number(s.duration) || 0);
      const inten = Math.max(0, Number(s.intensity) || 0);

      if (!bySport[s.sport]) bySport[s.sport] = { minutes: 0, count: 0, intensitySum: 0 };
      bySport[s.sport].minutes += dur;
      bySport[s.sport].count += 1;
      bySport[s.sport].intensitySum += inten;

      if (s.date) {
        const wKey = this.getMondayISO(s.date);
        if (weekMap[wKey]) {
          weekMap[wKey].minutes += dur;
          weekMap[wKey].intensitySum += inten;
          weekMap[wKey].count += 1;
        }
      }
    });

    const weeklySeries = last6Weeks.map(w => {
      const item = weekMap[w];
      return {
        week: w,
        minutes: item.minutes,
        avgIntensity: item.count > 0 ? +(item.intensitySum / item.count).toFixed(1) : 0
      };
    });

    return { bySport, weeklySeries };
  },

  renderChartSVG(weeklySeries) {
    const maxMin = Math.max(...weeklySeries.map(w => w.minutes), 60);
    const bars = weeklySeries.map(w => {
      const barHeight = w.minutes > 0 ? Math.max(8, Math.round((w.minutes / maxMin) * 90)) : 2;
      const parts = w.week.split('-');
      const label = `${parts[2]}/${parts[1]}`;
      const intenLabel = w.avgIntensity > 0 ? `${w.avgIntensity}/10` : '-';
      return `
        <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0;">
          <span style="font-size:0.65rem;color:#e2ff32;font-weight:700;">${intenLabel}</span>
          <div style="width:100%;max-width:32px;height:96px;display:flex;align-items:flex-end;justify-content:center;background:#191b22;border:1px solid #262934;border-radius:8px;padding:3px;">
            <div title="${w.minutes} min" style="width:100%;height:${barHeight}px;background:${w.minutes > 0 ? '#e2ff32' : '#262934'};border-radius:5px;transition:height 0.3s ease;"></div>
          </div>
          <span style="font-size:0.66rem;color:#ffffff;font-weight:700;">${w.minutes}m</span>
          <span style="font-size:0.62rem;color:#8e93a4;">${label}</span>
        </div>
      `;
    }).join('');
    return `<div style="display:flex;gap:8px;align-items:flex-end;padding:6px 0;">${bars}</div>`;
  }
};

window.RoundUpAdvancedStats = RoundUpAdvancedStats;
