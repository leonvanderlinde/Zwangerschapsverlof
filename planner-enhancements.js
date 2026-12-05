(() => {
  function parseDate(value) {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }

  function todayUtc() {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  }

  function addDays(date, days) {
    return new Date(date.getTime() + days * 86400000);
  }

  function addCalendarMonths(date, months) {
    const originalDay = date.getUTCDate();
    const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(originalDay, lastDay));
    return target;
  }

  function formatDate(date) {
    return date
      ? new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date)
      : 'Niet ingevuld';
  }

  function formatHours(value) {
    return new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 }).format(value);
  }

  function updateBranding() {
    let favicon = document.querySelector('link[rel~="icon"]');
    if (!favicon) {
      favicon = document.createElement('link');
      favicon.rel = 'icon';
      document.head.append(favicon);
    }
    favicon.type = 'image/svg+xml';
    favicon.href = 'https://www.tools4hr.nl/favicon.svg';

    const brand = document.querySelector('.site-header .brand');
    if (!brand) return;

    brand.href = 'https://www.tools4hr.nl/';
    brand.setAttribute('aria-label', 'Tools4HR – naar de homepage');
    brand.style.width = 'min(100%, 650px)';
    brand.style.display = 'block';
    brand.style.margin = '0 auto';
    brand.style.gap = '0';
    brand.replaceChildren();

    const logo = document.createElement('img');
    logo.src = 'logo.svg';
    logo.alt = 'Tools4HR — HR- en Payrolltools voor onderwijs en kinderopvang';
    logo.width = 700;
    logo.height = 180;
    logo.style.display = 'block';
    logo.style.width = '100%';
    logo.style.height = 'auto';
    brand.append(logo);

    const header = document.querySelector('.site-header');
    if (header) header.style.justifyContent = 'center';
  }

  function updateDueDateWarning() {
    const warning = document.querySelector('#due-date-warning');
    const dueInput = document.querySelector('#due-date');
    if (!warning || !dueInput) return;
    const dueDate = parseDate(dueInput.value);
    if (!dueDate) {
      warning.hidden = true;
      return;
    }
    const today = todayUtc();
    if (dueDate < addCalendarMonths(today, -12)) {
      warning.textContent = 'De ingevoerde datum ligt ver in het verleden. Controleer je invoer.';
      warning.hidden = false;
    } else if (dueDate > addCalendarMonths(today, 9)) {
      warning.textContent = 'De ingevoerde datum ligt ver in de toekomst. Controleer je invoer.';
      warning.hidden = false;
    } else {
      warning.textContent = '';
      warning.hidden = true;
    }
  }

  function updatePlanner() {
    const help = document.querySelector('.planner-help');
    if (help && !help.dataset.compensationNoteAdded) {
      help.textContent = `${help.textContent.trim()} Het op 0 zetten van een verlofdag mag alleen als je, volgens jouw cao, recht hebt op compensatie van vakantieverlof tijdens je zwangerschapsverlof. Dit geldt bijvoorbeeld voor de schoolvakanties voor onderwijspersoneel.`;
      help.dataset.compensationNoteAdded = 'true';
    }

    const planRows = document.querySelector('#plan-rows');
    if (planRows) {
      const removeRosterHours = () => planRows.querySelectorAll('.roster-hours').forEach((label) => label.remove());
      removeRosterHours();
      new MutationObserver(removeRosterHours).observe(planRows, { childList: true, subtree: true });
    }

    const tableWrap = document.querySelector('.table-wrap');
    if (!tableWrap || document.querySelector('#export-planner')) return;
    const actions = document.createElement('div');
    actions.id = 'export-planner';
    actions.className = 'export-actions';
    actions.setAttribute('aria-label', 'Planning exporteren');
    actions.style.display = 'flex';
    actions.style.flexWrap = 'wrap';
    actions.style.gap = '8px';
    actions.style.margin = '0 0 11px';

    const excelButton = document.createElement('button');
    excelButton.type = 'button';
    excelButton.className = 'export-button';
    excelButton.textContent = 'Download Excel';
    excelButton.addEventListener('click', downloadExcel);

    const pdfButton = document.createElement('button');
    pdfButton.type = 'button';
    pdfButton.className = 'export-button export-button-secondary';
    pdfButton.textContent = 'Download PDF';
    pdfButton.addEventListener('click', printPdf);

    [excelButton, pdfButton].forEach((button) => {
      button.style.padding = '9px 14px';
      button.style.border = '1px solid #16776e';
      button.style.borderRadius = '7px';
      button.style.background = '#16776e';
      button.style.color = '#fff';
      button.style.font = 'inherit';
      button.style.fontWeight = '700';
      button.style.cursor = 'pointer';
    });
    pdfButton.style.background = '#fff';
    pdfButton.style.color = '#105d57';

    actions.append(excelButton, pdfButton);
    tableWrap.before(actions);
  }

  function getExportData() {
    const dueDate = parseDate(document.querySelector('#due-date')?.value);
    const actualBirth = parseDate(document.querySelector('#birth-date')?.value);
    const birthDate = actualBirth || dueDate;
    const plannedStart = parseDate(document.querySelector('#leave-start')?.value);
    const effectiveStart = birthDate && plannedStart && plannedStart > birthDate ? birthDate : plannedStart;
    const multiple = document.querySelector('input[name="birthType"]:checked')?.value === 'multiple';
    const minimumTotal = multiple ? 140 : 112;
    const prenatalEnd = dueDate && birthDate && birthDate > dueDate ? dueDate : birthDate;
    const prenatalDays = plannedStart && prenatalEnd
      ? Math.max(0, Math.round((prenatalEnd - plannedStart) / 86400000))
      : 0;
    const maternityDays = Math.max(70, minimumTotal - prenatalDays);
    const statutoryLastDay = birthDate ? addDays(birthDate, maternityDays) : null;
    const plannedLast = document.querySelector('#result-end')?.textContent.trim() || '—';
    const nextWorkday = document.querySelector('#result-work')?.textContent.trim() || '—';
    const entitlement = Number((document.querySelector('#entitlement-hours-total')?.textContent || '0').replace(/[^\d,.-]/g, '').replace(',', '.')) || 0;
    const plannedTotal = Number((document.querySelector('#planned-hours-total')?.textContent || '0').replace(/[^\d,.-]/g, '').replace(',', '.')) || 0;
    const roster = {};
    document.querySelectorAll('#roster-grid input').forEach((input) => {
      roster[Number(input.name.split('-')[1])] = Number(input.value.trim().replace(',', '.')) || 0;
    });

    // Keep the seven calendar days of each visible planner week side by side.
    const weeklyPlanning = [];
    const weekRows = [...document.querySelectorAll('#plan-rows tr')];
    if (effectiveStart) {
      const firstMonday = addDays(effectiveStart, -((effectiveStart.getUTCDay() + 6) % 7));
      weekRows.forEach((tr, weekIndex) => {
        const monday = addDays(firstMonday, weekIndex * 7);
        const cells = [...tr.querySelectorAll('td')];
        weeklyPlanning.push({
          monday,
          days: cells.map((cell, dayIndex) => {
            const date = addDays(monday, dayIndex);
            const input = cell.querySelector('.plan-hours');
            const shiftHours = roster[date.getUTCDay()] || 0;
            const raw = input?.value.trim().replace(',', '.') || '';
            return {
              date,
              shiftHours: input ? shiftHours : 0,
              leaveHours: input && raw !== '' ? Number(raw) || 0 : 0,
              isWorkday: Boolean(input),
            };
          }),
        });
      });
    }

    const summary = [
      ['Vermoedelijke bevallingsdatum', formatDate(dueDate)],
      ['Werkelijke bevallingsdatum', actualBirth ? formatDate(actualBirth) : 'Niet ingevuld'],
      ['Geboortedatum gebruikt voor de berekening', formatDate(birthDate)],
      ['Start zwangerschapsverlof', formatDate(effectiveStart)],
      ['Start bevallingsverlof', birthDate ? formatDate(addDays(birthDate, 1)) : '—'],
      ['Laatste verlofdag (wettelijke periode)', formatDate(statutoryLastDay)],
      ['Laatste verlofdag in planning', plannedLast],
      ['Eerstvolgende werkdag', nextWorkday],
      ['Uren waar recht op is', `${formatHours(entitlement)} uur`],
      ['Geplande verlofuren', `${formatHours(plannedTotal)} uur`],
    ];
    return { summary, weeklyPlanning };
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
  }

  function exportDocument() {
    const { summary, weeklyPlanning } = getExportData();
    const summaryRows = summary.map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join('');
    const dayNames = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag'];
    const weekRows = weeklyPlanning.map(({ monday, days }) => {
      const dayCells = days.map((day, index) => {
        const hours = day.isWorkday
          ? `<span class="detail">Rooster: ${escapeHtml(formatHours(day.shiftHours))} uur<br>Verlof: ${escapeHtml(formatHours(day.leaveHours))} uur</span>`
          : '<span class="detail">—</span>';
        return `<td><strong>${escapeHtml(dayNames[index])}</strong><br>${escapeHtml(formatDate(day.date))}<br>${hours}</td>`;
      }).join('');
      return `<tr><th class="week-label">Week van<br>${escapeHtml(formatDate(monday))}</th>${dayCells}</tr>`;
    }).join('');
    return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>Zwangerschapsverlofplanning</title><style>
      @page{size:landscape;margin:12mm}body{font:12px Arial,sans-serif;color:#193b3a;margin:24px}h1{font-size:22px}h2{font-size:17px;margin-top:24px}table{border-collapse:collapse;width:100%;margin:12px 0 20px}th,td{border:1px solid #cbd9d5;padding:7px;text-align:left;vertical-align:top}th{background:#edf5f1}.summary th{width:42%}.week-table{table-layout:fixed}.week-table th:first-child{width:92px}.week-table td{width:calc((100% - 92px)/7)}.week-label{min-width:80px}.detail{display:inline-block;margin-top:4px;color:#415955;font-size:10px}@media print{body{margin:0}.week-table tr{break-inside:avoid}}
      </style></head><body><h1>Zwangerschapsverlofplanning</h1><h2>Datums en uren</h2><table class="summary"><tbody>${summaryRows}</tbody></table><h2>Dagplanning per week</h2><table class="week-table"><thead><tr><th>Week</th>${dayNames.map((day) => `<th>${day}</th>`).join('')}</tr></thead><tbody>${weekRows || '<tr><td colspan="8">Geen planning beschikbaar.</td></tr>'}</tbody></table></body></html>`;
  }

  function downloadExcel() {
    const blob = new Blob([`\ufeff${exportDocument()}`], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'zwangerschapsverlofplanning.xls';
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function printPdf() {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      window.alert('Sta pop-ups toe om de planning als PDF op te slaan.');
      return;
    }
    printWindow.document.open();
    printWindow.document.write(`${exportDocument()}<script>window.addEventListener('load',()=>{window.print();});<\/script>`);
    printWindow.document.close();
  }

  function initialise() {
    updateBranding();
    updatePlanner();

    document.querySelectorAll('#roster-grid input').forEach((input) => {
      input.addEventListener('change', () => {
        if (input.value.trim() === '') input.value = '0';
      });
    });

    const dueInput = document.querySelector('#due-date');
    if (dueInput) {
      dueInput.addEventListener('change', updateDueDateWarning);
      dueInput.addEventListener('input', updateDueDateWarning);
      updateDueDateWarning();
    }

    const form = document.querySelector('#calculator-form');
    if (form) {
      form.addEventListener('submit', () => {
        document.querySelectorAll('#roster-grid input').forEach((input) => {
          if (input.value.trim() === '') input.value = '0';
        });
      }, true);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise);
  else initialise();
})();
