// Module : statistiques quotidiennes avec navigation semaine par semaine
const RoundUpAdvancedStats = {
  getMondayISO(dateInput) {
    const d = typeof dateInput === 'string' ? new Date(dateInput + 'T12:00:00') : new Date(dateInput);
    if (Number.isNaN(d.getTime())) return this.toISO(new Date());
    const day = d.getDay();
    d.setDate(d.getDate() - day + (day === 0 ? 6 : day - 1));
    return this.toISO(d);
  },

  toISO(date) {
    return date.getFullYear() + '-' + String(date.getMonth() + 1).padStart(2, '0') + '-' + String(date.getDate()).padStart(2, '0');
  },

  compute(sessions) {
    const bySport = {};
    sessions.forEach(s => {
      const dur = Math.max(0, Number(s.duration) || 0);
      const inten = Math.max(0, Number(s.intensity) || 0);
      if (!bySport[s.sport]) bySport[s.sport] = { minutes: 0, count: 0, intensitySum: 0 };
      bySport[s.sport].minutes += dur;
      bySport[s.sport].count += 1;
      bySport[s.sport].intensitySum += inten;
    });
    return { bySport };
  },

  getDailyWeek(sessions, weekOffset = 0) {
    const monday = new Date(this.getMondayISO(new Date()) + 'T12:00:00');
    monday.setDate(monday.getDate() + weekOffset * 7);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date(monday);
      date.setDate(monday.getDate() + i);
      const iso = this.toISO(date);
      const daily = sessions.filter(s => s.date === iso);
      days.push({
        date: iso,
        label: ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'][i],
        count: daily.length,
        minutes: daily.reduce((sum, s) => sum + (Number(s.duration) || 0), 0),
        intensity: daily.length ? +(daily.reduce((sum, s) => sum + (Number(s.intensity) || 0), 0) / daily.length).toFixed(1) : 0
      });
    }
    return days;
  },

  renderDailyChart(sessions, weekOffset = 0) {
    const days = this.getDailyWeek(sessions, weekOffset);
    const total = days.reduce((sum, d) => sum + d.count, 0);
    const start = days[0].date.split('-').reverse().slice(0, 2).join('/');
    const end = days[6].date.split('-').reverse().slice(0, 2).join('/');
    const max = Math.max(...days.map(d => d.minutes), 60);
    const bars = days.map((d, index) => {
      const height = d.minutes ? Math.max(7, Math.round(d.minutes / max * 100)) : 3;
      const selected = d.count > 0;
      return `
        <div style="flex:1;min-width:0;display:flex;flex-direction:column;align-items:center;gap:5px;">
          <span style="font-size:0.64rem;color:#e2ff32;font-weight:700;">${d.count ? d.count + (d.count > 1 ? ' séances' : ' séance') : '—'}</span>
          <div style="width:100%;height:108px;display:flex;align-items:flex-end;justify-content:center;background:#191b22;border:1px solid #262934;border-radius:8px;padding:4px;">
            <div title="${d.minutes} minutes" style="width:100%;max-width:34px;height:${height}px;background:${selected ? '#e2ff32' : '#343743'};border-radius:5px 5px 3px 3px;"></div>
          </div>
          <strong style="font-size:0.68rem;color:#fff;">${d.minutes}m</strong>
          <span style="font-size:0.68rem;color:#8e93a4;">${d.label}</span>
        </div>`;
    }).join('');
    const nextDisabled = weekOffset >= 0;
    return `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
        <button type="button" class="btn-mini" onclick="changeChartWeek(1)" style="padding:6px 10px;" aria-label="Semaine précédente">‹</button>
        <div style="text-align:center;min-width:0;">
          <div style="font-size:0.82rem;font-weight:800;color:#fff;">${start} – ${end}</div>
          <div style="font-size:0.68rem;color:#8e93a4;">${total} séance(s) cette semaine</div>
        </div>
        <button type="button" class="btn-mini" onclick="changeChartWeek(-1)" style="padding:6px 10px;${nextDisabled ? 'opacity:.35;' : ''}" ${nextDisabled ? 'disabled' : ''} aria-label="Semaine suivante">›</button>
      </div>
      <div class="roundup-daily-chart" style="display:flex;gap:6px;align-items:flex-end;padding:6px 0;touch-action:pan-y;user-select:none;">
        ${bars}
      </div>
      <div style="font-size:0.68rem;color:#8e93a4;text-align:center;margin-top:6px;">Fais glisser vers la droite pour consulter les semaines précédentes</div>`;
  }
};
window.RoundUpAdvancedStats = RoundUpAdvancedStats;
