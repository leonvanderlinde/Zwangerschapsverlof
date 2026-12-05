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
    const minimumAfter = 70;
    const prenatalEnd = dueDate && birthDate && birthDate > dueDate ? dueDate : birthDate;
    const prenatalDays = plannedStart && prenatalEnd
      ? Math.max(0, Math.round((prenatalEnd - plannedStart) / 86400000))
      : 0;
    const maternityDays = Math.max(minimumAfter, minimumTotal - prenatalDays);
    const statutoryLastDay = birthDate ? addDays(birthDate, maternityDays) : null;
    const plannedLast = document.querySelector('#result-end')?.textContent.trim() || '—';
    const nextWorkday = document.querySelector('#result-work')?.textContent.trim() || '—';
    const entitlement = Number((document.querySelector('#entitlement-hours-total')?.textContent || '0').replace(/[^\d,.-]/g, '').replace(',', '.')) || 0;
    const plannedTotal = Number((document.querySelector('#planned-hours-total')?.textContent || '0').replace(/[^\d,.-]/g, '').replace(',', '.')) || 0;
    const roster = {};
    document.querySelectorAll('#roster-grid input').forEach((input) => {
      roster[Number(input.name.split('-')[1])] = Number(input.value.trim().replace(',', '.')) || 0;
    });

    const planning = [];
    const weekRows = [...(document.querySelectorAll('#plan-rows tr'))];
    if (effectiveStart && weekRows.length) {
      let firstWorkday = new Date(effectiveStart);
      while (firstWorkday <= addDays(birthDate || effectiveStart, 210) && !(roster[firstWorkday.getUTCDay()] > 0)) {
        firstWorkday = addDays(firstWorkday, 1);
      }
      let weekStart = addDays(firstWorkday, -((firstWorkday.getUTCDay() + 6) % 7));
      weekRows.forEach((tr, weekIndex) => {
        const monday = addDays(weekStart, weekIndex * 7);
        [...tr.querySelectorAll('td.day-cell')].forEach((cell, dayIndex) => {
          const date = addDays(monday, dayIndex);
          const shiftHours = roster[date.getUTCDay()] || 0;
          if (shiftHours <= 0) return;
          const input = cell.querySelector('.plan-hours');
          const raw = input?.value.trim().replace(',', '.') || '';
          const leaveHours = raw === '' ? 0 : Number(raw) || 0;
          planning.push({ date, shiftHours, leaveHours });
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
    return { summary, planning };
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
  }

  function exportDocument() {
    const { summary, planning } = getExportData();
    const summaryRows = summary.map(([label, value]) => `<tr><th>${escapeHtml(label)}</th><td>${escapeHtml(value)}</td></tr>`).join('');
    const planRows = planning.map(({ date, shiftHours, leaveHours }) =>
      `<tr><td>${escapeHtml(formatDate(date))}</td><td>${escapeHtml(formatHours(shiftHours))}</td><td>${escapeHtml(formatHours(leaveHours))}</td></tr>`
    ).join('');
    return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><title>Zwangerschapsverlofplanning</title><style>
      body{font:14px Arial,sans-serif;color:#193b3a;margin:28px}h1{font-size:22px}h2{font-size:17px;margin-top:24px}table{border-collapse:collapse;width:100%;margin:12px 0 20px}th,td{border:1px solid #cbd9d5;padding:7px;text-align:left}th{background:#edf5f1}.summary th{width:42%}@media print{body{margin:12mm}tr{break-inside:avoid}}
      </style></head><body><h1>Zwangerschapsverlofplanning</h1><h2>Datums en uren</h2><table class="summary"><tbody>${summaryRows}</tbody></table><h2>Dagplanning</h2><table><thead><tr><th>Datum</th><th>Roosteruren</th><th>Geplande verlofuren</th></tr></thead><tbody>${planRows || '<tr><td colspan="3">Geen werkdagen in de planning.</td></tr>'}</tbody></table></body></html>`;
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
