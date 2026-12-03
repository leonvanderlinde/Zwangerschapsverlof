(() => {
  const DAY_MS = 86400000;

  function parseDate(value) {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }

  function formatDate(date) {
    return new Intl.DateTimeFormat('nl-NL', {
      day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
    }).format(date);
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
    const dueDate = parseDate(document.querySelector('#due-date').value);
    if (!warning || !dueDate) {
      if (warning) warning.hidden = true;
      return;
    }

    const today = todayUtc();
    const oldest = addCalendarMonths(today, -12);
    const latest = addCalendarMonths(today, 9);

    if (dueDate < oldest) {
      warning.textContent = 'De ingevoerde datum ligt ver in het verleden. Controleer je invoer.';
      warning.hidden = false;
    } else if (dueDate > latest) {
      warning.textContent = 'De ingevoerde datum ligt ver in de toekomst. Controleer je invoer.';
      warning.hidden = false;
    } else {
      warning.textContent = '';
      warning.hidden = true;
    }
  }

  let targetHours = null;

  function sumPlanInputs() {
    let total = 0;
    document.querySelectorAll('#plan-rows .plan-hours').forEach((input) => {
      const value = Number(input.value.trim().replace(',', '.'));
      if (Number.isFinite(value) && value > 0) total += value;
    });
    return total;
  }

  function updateUnplannedStatus() {
    const status = document.querySelector('#unplanned-hours');
    if (!status) return;

    const planned = sumPlanInputs();
    if (targetHours === null) {
      status.hidden = true;
      return;
    }

    const difference = targetHours - planned;
    status.hidden = false;

    if (difference > 0.0001) {
      status.className = 'unplanned-hours warning';
      status.textContent = `Let op: nog ${formatHours(difference)} uur niet gepland. Controleer eventueel uitgesloten dagen.`;
    } else if (difference < -0.0001) {
      status.className = 'unplanned-hours warning';
      status.textContent = `Let op: je hebt ${formatHours(-difference)} uur meer gepland dan in de oorspronkelijke planning.`;
    } else {
      status.className = 'unplanned-hours complete';
      status.textContent = 'Alle uren uit de oorspronkelijke planning zijn gepland.';
    }
  }

  function resetTargetFromRenderedPlan() {
    const inputs = document.querySelectorAll('#plan-rows .plan-hours');
    if (!inputs.length) {
      targetHours = null;
      updateUnplannedStatus();
      return;
    }

    targetHours = 0;
    inputs.forEach((input) => {
      const value = Number(input.value.trim().replace(',', '.'));
      if (Number.isFinite(value) && value > 0) targetHours += value;
    });
    updateUnplannedStatus();
  }

  function initialise() {
    const style = document.createElement('style');
    style.textContent = `
      .date-warning { margin: 8px 0 0; padding: 9px 12px; border-left: 4px solid #d76758; border-radius: 5px; background: #fff0ed; color: #963c31; font-size: .87rem; }
      .unplanned-hours { margin: 0 0 11px; padding: 9px 12px; border-radius: 7px; font-size: .85rem; }
      .unplanned-hours.warning { border: 1px solid #e2c16d; background: #fff9e8; color: #76560b; }
      .unplanned-hours.complete { border: 1px solid #bcdcca; background: #edf6ec; color: #1d6226; }
    `;
    document.head.append(style);

    const dueInput = document.querySelector('#due-date');
    const dueHelp = document.querySelector('#due-help');
    if (dueInput && dueHelp && !document.querySelector('#due-date-warning')) {
      const warning = document.createElement('p');
      warning.id = 'due-date-warning';
      warning.className = 'date-warning';
      warning.setAttribute('role', 'status');
      warning.setAttribute('aria-live', 'polite');
      warning.hidden = true;
      dueHelp.insertAdjacentElement('afterend', warning);
      dueInput.setAttribute('aria-describedby', 'due-help due-date-warning');
      dueInput.addEventListener('change', updateDueDateWarning);
      dueInput.addEventListener('input', updateDueDateWarning);
      updateDueDateWarning();
    }

    const plannerHelp = document.querySelector('.planner-help');
    if (plannerHelp && !document.querySelector('#unplanned-hours')) {
      const status = document.createElement('p');
      status.id = 'unplanned-hours';
      status.className = 'unplanned-hours';
      status.setAttribute('role', 'status');
      status.setAttribute('aria-live', 'polite');
      status.hidden = true;
      plannerHelp.insertAdjacentElement('afterend', status);
    }

    document.addEventListener('change', () => setTimeout(updateUnplannedStatus, 0), true);

    const planRows = document.querySelector('#plan-rows');
    if (planRows) {
      const observer = new MutationObserver(() => setTimeout(resetTargetFromRenderedPlan, 0));
      observer.observe(planRows, { childList: true, subtree: true });
      resetTargetFromRenderedPlan();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initialise);
  } else {
    initialise();
  }
})();
