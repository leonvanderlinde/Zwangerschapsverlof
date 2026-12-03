(() => {
  const DAY_MS = 86400000;
  let targetHours = null;

  function parseDate(value) {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }

  function formatDate(date, options = { day: 'numeric', month: 'long', year: 'numeric' }) {
    return new Intl.DateTimeFormat('nl-NL', { ...options, timeZone: 'UTC' }).format(date);
  }

  function formatHours(hours) {
    return new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 }).format(hours);
  }

  function todayUtc() {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  }

  function addCalendarMonths(date, months) {
    const originalDay = date.getUTCDate();
    const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(originalDay, lastDay));
    return target;
  }

  function updateDueDateWarning() {
    const warning = document.querySelector('#due-date-warning');
    const dueInput = document.querySelector('#due-date');
    const dueDate = dueInput ? parseDate(dueInput.value) : null;
    if (!warning || !dueDate) {
      if (warning) warning.hidden = true;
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

  function sumPlanInputs() {
    return [...document.querySelectorAll('#plan-rows .plan-hours')].reduce((total, input) => {
      const value = Number(input.value.trim().replace(',', '.'));
      return total + (Number.isFinite(value) && value > 0 ? value : 0);
    }, 0);
  }

  function updateUnplannedStatus() {
    const status = document.querySelector('#unplanned-hours');
    if (!status || targetHours === null) {
      if (status) status.hidden = true;
      return;
    }
    const difference = targetHours - sumPlanInputs();
    status.hidden = false;
    if (difference > 0.0001) {
      status.className = 'unplanned-hours warning';
      status.textContent = `Let op: nog ${formatHours(difference)} uur niet gepland. Controleer eventueel dagen zonder verlofuren.`;
    } else if (difference < -0.0001) {
      status.className = 'unplanned-hours warning';
      status.textContent = `Let op: je hebt ${formatHours(-difference)} uur meer gepland dan in de oorspronkelijke planning.`;
    } else {
      status.className = 'unplanned-hours complete';
      status.textContent = 'Alle uren uit de oorspronkelijke planning zijn gepland.';
    }
  }

  function resetTargetFromRenderedPlan() {
    const inputs = [...document.querySelectorAll('#plan-rows .plan-hours')];
    targetHours = inputs.reduce((total, input) => {
      const value = Number(input.value.trim().replace(',', '.'));
      return total + (Number.isFinite(value) && value > 0 ? value : 0);
    }, 0);
    if (!inputs.length) targetHours = null;
    updateUnplannedStatus();
  }

  function renderCompactPlan(rows) {
    currentPlanRows = rows;
    const body = document.querySelector('#plan-rows');
    const head = document.querySelector('#plan-head');
    body.replaceChildren();
    head.replaceChildren();

    const weekHeading = document.createElement('th');
    weekHeading.scope = 'col';
    weekHeading.textContent = 'Week';
    head.append(weekHeading);

    const roster = getRoster();
    [1, 2, 3, 4, 5, 6, 0].forEach((weekday) => {
      const heading = document.createElement('th');
      heading.scope = 'col';
      const dayName = document.createElement('span');
      dayName.className = 'planner-day-name';
      dayName.textContent = DAY_NAMES[weekday];
      const rosterHours = document.createElement('span');
      rosterHours.className = 'planner-roster-hours';
      rosterHours.textContent = `${formatHours(roster[weekday] || 0)}u`;
      heading.append(dayName, rosterHours);
      head.append(heading);
    });

    document.querySelector('#planner-empty').hidden = rows.length > 0;
    if (!rows.length) {
      updateSummary();
      return;
    }

    const byDate = new Map(rows.map((row) => [inputValue(row.date), row]));
    const first = rows[0].date;
    const last = rows[rows.length - 1].date;
    let weekStart = addDays(first, -((first.getUTCDay() + 6) % 7));

    while (weekStart <= last) {
      const tr = document.createElement('tr');
      const weekCell = document.createElement('th');
      weekCell.scope = 'row';
      weekCell.className = 'week-label';
      weekCell.textContent = formatDate(weekStart, { day: 'numeric', month: 'short' });
      tr.append(weekCell);

      for (let weekday = 1; weekday <= 7; weekday += 1) {
        const date = addDays(weekStart, weekday - 1);
        const row = byDate.get(inputValue(date));
        const cell = document.createElement('td');

        if (!row) {
          cell.className = 'day-cell off-day';
          const dateLabel = document.createElement('span');
          dateLabel.className = 'day-date';
          dateLabel.textContent = String(date.getUTCDate());
          const offLabel = document.createElement('span');
          offLabel.className = 'off-label';
          offLabel.textContent = '—';
          cell.append(dateLabel, offLabel);
        } else {
          cell.className = `day-cell${row.period === 'spread' ? ' spread-row' : ''}`;
          const dateLabel = document.createElement('span');
          dateLabel.className = 'day-date';
          dateLabel.textContent = String(date.getUTCDate());

          const input = document.createElement('input');
          input.type = 'text';
          input.inputMode = 'decimal';
          input.className = 'plan-hours';
          input.value = row.leaveHours > 0 ? formatHours(row.leaveHours) : '';
          input.placeholder = '—';
          input.setAttribute('aria-label', `Verlofuren ${formatDate(date)} (0 tot ${formatHours(row.shiftHours)} uur)`);

          input.addEventListener('change', () => {
            const raw = input.value.trim().replace(',', '.');
            const parsed = raw === '' ? 0 : Number(raw);
            if (!Number.isFinite(parsed) || parsed < 0 || parsed > row.shiftHours) {
              input.setCustomValidity(`Vul 0 tot ${formatHours(row.shiftHours)} uur in.`);
              input.reportValidity();
              input.value = row.leaveHours > 0 ? formatHours(row.leaveHours) : '';
              return;
            }
            input.setCustomValidity('');
            row.leaveHours = parsed;
            row.savedHours = parsed;
            row.excluded = false;
            input.value = parsed === 0 ? '' : formatHours(parsed);
            updateSummary();
            updateUnplannedStatus();
          });

          cell.append(dateLabel, input);
        }
        tr.append(cell);
      }
      body.append(tr);
      weekStart = addDays(weekStart, 7);
    }
    updateSummary();
  }

  function initialise() {
    const style = document.createElement('style');
    style.textContent = `
      .date-warning { margin: 8px 0 0; padding: 9px 12px; border-left: 4px solid #d76758; border-radius: 5px; background: #fff0ed; color: #963c31; font-size: .87rem; }
      .unplanned-hours { margin: 0 0 11px; padding: 9px 12px; border-radius: 7px; font-size: .85rem; }
      .unplanned-hours.warning { border: 1px solid #e2c16d; background: #fff9e8; color: #76560b; }
      .unplanned-hours.complete { border: 1px solid #bcdcca; background: #edf6ec; color: #1d6226; }
      .week-table thead th .planner-day-name, .week-table thead th .planner-roster-hours { display: block; }
      .week-table thead th .planner-roster-hours { margin-top: 2px; color: #647573; font-size: .65rem; font-weight: 500; }
      .week-table .day-cell { height: 54px; vertical-align: middle; }
      .week-table .day-date { margin-bottom: 3px; }
      .week-table .plan-hours { min-height: 27px; padding: 3px 1px; font-size: .8rem; font-variant-numeric: tabular-nums; }
      .week-table .plan-hours::placeholder { color: #a4afac; opacity: 1; }
      .week-table .off-label { margin-top: 2px; }
      @media (max-width: 600px) { .week-table .day-cell { height: 52px; } .week-table .plan-hours { font-size: .75rem; } }
    `;
    document.head.append(style);

    // Treat an empty weekly-roster field as 0 at every submit.
    const rosterInputs = [...document.querySelectorAll('#roster-grid input')];
    const normaliseRosterInput = (input) => {
      if (input.value.trim() === '') input.value = '0';
    };

    rosterInputs.forEach((input) => {
      input.addEventListener('blur', () => normaliseRosterInput(input));
    });

    const form = document.querySelector('#calculator-form');
    form.addEventListener('submit', () => {
      rosterInputs.forEach(normaliseRosterInput);
    }, true);

    createPlanningRows = function ({ dates, roster }) {
      const rows = [];
      for (let date = new Date(dates.effectiveStart); date <= dates.lastLeaveDay; date = addDays(date, 1)) {
        const weekday = date.getUTCDay();
        const shiftHours = roster[weekday] || 0;
        if (!shiftHours) continue;
        rows.push({
          date: new Date(date),
          shiftHours,
          leaveHours: shiftHours,
          savedHours: shiftHours,
          excluded: false,
          period: 'standard'
        });
      }
      return rows;
    };

    const spreadToggle = document.querySelector('#spread-leave');
    if (spreadToggle) {
      spreadToggle.checked = false;
      const spreadSection = spreadToggle.closest('.spread-section');
      if (spreadSection) spreadSection.hidden = true;
      form.addEventListener('submit', () => {
        spreadToggle.checked = false;
      }, true);
    }

    const plannerHelp = document.querySelector('.planner-help');
    if (plannerHelp) plannerHelp.textContent = 'Pas per werkdag de verlofuren aan. Vul 0 in of laat het veld leeg als je die dag geen verlofuren wilt plannen.';

    const plannerExplanation = document.querySelector('.table-wrap + .planner-empty + .result-explanation');
    if (plannerExplanation) plannerExplanation.textContent = 'Je kunt de aangepaste planning afdrukken via de afdrukfunctie van je browser. Een dag zonder verlofuren wijzigt niet automatisch de wettelijke verlofperiode.';

    const dueInput = document.querySelector('#due-date');
    const dueHelp = document.querySelector('#due-help');
    if (dueInput && dueHelp) {
      let warning = document.querySelector('#due-date-warning');
      if (!warning) {
        warning = document.createElement('p');
        warning.id = 'due-date-warning';
        warning.className = 'date-warning';
        warning.setAttribute('role', 'status');
        warning.setAttribute('aria-live', 'polite');
        warning.hidden = true;
        dueHelp.insertAdjacentElement('afterend', warning);
      }
      dueInput.addEventListener('change', updateDueDateWarning);
      dueInput.addEventListener('input', updateDueDateWarning);
      updateDueDateWarning();
    }

    const plannerHelpElement = document.querySelector('.planner-help');
    if (plannerHelpElement && !document.querySelector('#unplanned-hours')) {
      const status = document.createElement('p');
      status.id = 'unplanned-hours';
      status.className = 'unplanned-hours';
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      status.hidden = true;
      plannerHelpElement.insertAdjacentElement('afterend', status);
    }

    window.renderPlan = renderCompactPlan;
    document.addEventListener('change', () => setTimeout(updateUnplannedStatus, 0), true);

    const planRows = document.querySelector('#plan-rows');
    if (planRows) {
      new MutationObserver(() => setTimeout(resetTargetFromRenderedPlan, 0))
        .observe(planRows, { childList: true, subtree: true });
      resetTargetFromRenderedPlan();
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise);
  else initialise();
})();
