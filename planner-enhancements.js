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

  function addCalendarMonths(date, months) {
    const originalDay = date.getUTCDate();
    const target = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1));
    const lastDay = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(originalDay, lastDay));
    return target;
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
    if (!planRows) return;
    const removeRosterHours = () => planRows.querySelectorAll('.roster-hours').forEach((label) => label.remove());
    removeRosterHours();
    new MutationObserver(removeRosterHours).observe(planRows, { childList: true, subtree: true });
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
