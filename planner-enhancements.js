(() => {
  const DAY_MS = 86400000;

  function parseDate(value) {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day));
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
