(() => {
  const DAY_MS = 86400000;

  function parseDate(value) {
    if (!value) return null;
    const [year, month, day] = value.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day));
  }

  function addDays(date, days) {
    return new Date(date.getTime() + days * DAY_MS);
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

  // When the birth is late, extend the otherwise applicable end date by the
  // number of days between the due date and the actual birth date. The planner
  // then counts the standard roster hours on those added leave dates.
  const originalGetLeaveDates = window.getLeaveDates;
  if (typeof originalGetLeaveDates === 'function') {
    window.getLeaveDates = function getLeaveDatesWithLateBirthExtension(data) {
      const dates = originalGetLeaveDates(data);
      if (!data.actualBirth || data.actualBirth <= data.dueDate) return dates;

      const lateDays = Math.round((data.actualBirth.getTime() - data.dueDate.getTime()) / DAY_MS);
      const baselineEndByMinimumAfter = addDays(data.dueDate, data.rules.minimumAfter);
      const baselineEndByTotal = addDays(data.plannedStart, data.rules.minimumTotal);
      const baselineEnd = baselineEndByMinimumAfter > baselineEndByTotal
        ? baselineEndByMinimumAfter
        : baselineEndByTotal;
      const extendedEnd = addDays(baselineEnd, lateDays);
      const minimumAfterBirth = addDays(data.actualBirth, data.rules.minimumAfter);

      dates.lastLeaveDay = extendedEnd > minimumAfterBirth ? extendedEnd : minimumAfterBirth;
      dates.maternityDays = Math.round((dates.lastLeaveDay.getTime() - dates.birthDate.getTime()) / DAY_MS);
      return dates;
    };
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
    brand.style.width = '100%';
    brand.style.justifyContent = 'center';
    brand.style.gap = '0';
    brand.innerHTML = `
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 180" role="img" aria-label="Tools4HR — HR- en Payrolltools voor onderwijs en kinderopvang" style="display:block;width:min(100%,650px);height:auto">
        <defs>
          <linearGradient id="greenGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#2E7D32"/>
            <stop offset="100%" stop-color="#1B5E20"/>
          </linearGradient>
        </defs>
        <circle cx="90" cy="90" r="70" fill="url(#greenGradient)"/>
        <rect x="55" y="95" width="12" height="25" fill="white"/>
        <rect x="78" y="75" width="12" height="45" fill="white"/>
        <rect x="101" y="60" width="12" height="60" fill="white"/>
        <rect x="124" y="45" width="12" height="75" fill="white"/>
        <path d="M52 82 L78 106 L130 54" fill="none" stroke="#A5D6A7" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
        <text x="190" y="88" font-family="Segoe UI, Arial, sans-serif" font-size="56" font-weight="700" fill="#1B5E20">Tools4HR</text>
        <text x="192" y="122" font-family="Segoe UI, Arial, sans-serif" font-size="20" fill="#607D8B">HR- en Payrolltools voor onderwijs en kinderopvang</text>
      </svg>`;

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

  function initialise() {
    updateBranding();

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

        const dueDate = parseDate(document.querySelector('#due-date')?.value);
        const birthDate = parseDate(document.querySelector('#birth-date')?.value);
        const explanation = document.querySelector('#result-explanation');
        if (!explanation) return;
        const note = ' De extra verlofdagen tellen mee volgens je ingevulde weekrooster.';
        explanation.textContent = explanation.textContent.replace(note, '');
        if (dueDate && birthDate && birthDate > dueDate) explanation.textContent += note;
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialise);
  else initialise();
})();
