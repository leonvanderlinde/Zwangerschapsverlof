const DAY_MS = 86400000;
const DAY_NAMES = ['zo', 'ma', 'di', 'wo', 'do', 'vr', 'za'];
const form = document.querySelector('#calculator-form');
const dueDateInput = document.querySelector('#due-date');
const leaveStartInput = document.querySelector('#leave-start');
const birthDateInput = document.querySelector('#birth-date');
const startHelp = document.querySelector('#start-help');
const errorMessage = document.querySelector('#form-error');
const results = document.querySelector('#results');
const rosterInputs = [...document.querySelectorAll('#roster-grid input')];
let currentPlanRows = [];

function parseDate(value) {
  if (!value) return null;
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}
function addDays(date, days) { return new Date(date.getTime() + days * DAY_MS); }
function daysBetween(start, end) { return Math.round((end.getTime() - start.getTime()) / DAY_MS); }
function inputValue(date) { return date.toISOString().slice(0, 10); }
function formatDate(date, options = { day: 'numeric', month: 'long', year: 'numeric' }) {
  return new Intl.DateTimeFormat('nl-NL', { ...options, timeZone: 'UTC' }).format(date);
}
function formatHours(hours) { return new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 }).format(hours); }
function getRules() {
  const multiple = document.querySelector('input[name="birthType"]:checked').value === 'multiple';
  return multiple
    ? { multiple: true, minBefore: 56, maxBefore: 70, minimumTotal: 140, minimumAfter: 70 }
    : { multiple: false, minBefore: 28, maxBefore: 42, minimumTotal: 112, minimumAfter: 70 };
}
function updateStartWindow() {
  const dueDate = parseDate(dueDateInput.value);
  if (!dueDate) {
    startHelp.textContent = 'Vul eerst je uitgerekende datum in om de toegestane startperiode te zien.';
    leaveStartInput.removeAttribute('min'); leaveStartInput.removeAttribute('max');
    return;
  }
  const rules = getRules();
  const earliest = addDays(dueDate, -rules.maxBefore);
  const latest = addDays(dueDate, -rules.minBefore);
  leaveStartInput.min = inputValue(earliest); leaveStartInput.max = inputValue(latest);
  startHelp.textContent = `Je kunt starten tussen ${formatDate(earliest)} en ${formatDate(latest)}.`;
  const chosen = parseDate(leaveStartInput.value);
  if (!chosen || chosen < earliest || chosen > latest) leaveStartInput.value = inputValue(latest);
}
function showError(message) { errorMessage.textContent = message; errorMessage.hidden = false; results.hidden = true; }
function clearError() { errorMessage.textContent = ''; errorMessage.hidden = true; }
function getRoster() {
  return rosterInputs.reduce((roster, input) => {
    const raw = input.value.trim().replace(',', '.');
    const hours = raw === '' ? NaN : Number(raw);
    if (!Number.isFinite(hours) || hours < 0 || hours > 24) throw new Error('Vul voor elke weekdag een geldig aantal uren tussen 0 en 24 in, bijvoorbeeld 8,5.');
    roster[Number(input.name.split('-')[1])] = hours;
    return roster;
  }, {});
}
function getLeaveDates({ dueDate, plannedStart, actualBirth, rules }) {
  const birthDate = actualBirth || dueDate;
  const effectiveStart = plannedStart > birthDate ? birthDate : plannedStart;
  const prenatalDays = Math.max(0, daysBetween(plannedStart, birthDate));
  const maternityDays = Math.max(rules.minimumAfter, rules.minimumTotal - prenatalDays);
  const maternityStart = addDays(birthDate, 1);
  const lastLeaveDay = addDays(birthDate, maternityDays);
  return { birthDate, effectiveStart, prenatalDays, maternityDays, maternityStart, lastLeaveDay };
}
function createPlanningRows({ dates, roster, spread }) {
  const finalDate = spread ? addDays(dates.lastLeaveDay, 210) : dates.lastLeaveDay;
  const weeklyHours = Object.values(roster).reduce((sum, hours) => sum + hours, 0);
  let spreadHours = spread ? weeklyHours * 4 : 0;
  const firstSixWeeksEnd = addDays(dates.maternityStart, 41);
  const rows = [];
  for (let date = new Date(dates.effectiveStart); date <= finalDate; date = addDays(date, 1)) {
    const weekday = date.getUTCDay();
    const shiftHours = roster[weekday] || 0;
    if (!shiftHours) continue;
    let leaveHours = shiftHours;
    let period = 'standard';
    if (spread && date >= dates.maternityStart && date <= dates.lastLeaveDay && date > firstSixWeeksEnd) {
      // The final four contract weeks are allocated across the following period.
      leaveHours = 0;
    } else if (spread && date > dates.lastLeaveDay) {
      period = 'spread';
      leaveHours = Math.min(shiftHours, spreadHours);
      spreadHours -= leaveHours;
    }
    rows.push({ date: new Date(date), shiftHours, leaveHours, savedHours: leaveHours, excluded: false, period });
  }
  return rows;
}
function plannedDates() {
  const planned = currentPlanRows.filter((row) => !row.excluded && row.leaveHours > 0);
  if (!planned.length) return null;
  return planned[planned.length - 1].date;
}
function updateSummary() {
  const total = currentPlanRows.reduce((sum, row) => sum + (row.excluded ? 0 : row.leaveHours), 0);
  document.querySelector('#planned-hours-total').textContent = `${formatHours(total)} uur`;
  const last = plannedDates();
  const endOutput = document.querySelector('#result-end');
  const workOutput = document.querySelector('#result-work');
  if (!last) {
    endOutput.textContent = 'Geen verlof ingepland';
    workOutput.textContent = '—';
    return;
  }
  endOutput.textContent = formatDate(last);
  const roster = currentPlanRows.length ? getRoster() : {};
  let nextWorkday = addDays(last, 1);
  for (let count = 0; count < 370 && !(roster[nextWorkday.getUTCDay()] > 0); count += 1) nextWorkday = addDays(nextWorkday, 1);
  workOutput.textContent = formatDate(nextWorkday);
}
function renderPlan(rows) {
  currentPlanRows = rows;
  const body = document.querySelector('#plan-rows');
  const head = document.querySelector('#plan-head');
  body.replaceChildren(); head.replaceChildren();
  const blank = document.createElement('th'); blank.scope = 'col'; blank.textContent = 'Week'; head.append(blank);
  DAY_NAMES.slice(1).concat(DAY_NAMES[0]).forEach((day) => { const th = document.createElement('th'); th.scope = 'col'; th.textContent = day; head.append(th); });
  document.querySelector('#planner-empty').hidden = rows.length > 0;
  if (!rows.length) { updateSummary(); return; }
  const byDate = new Map(rows.map((row) => [inputValue(row.date), row]));
  const first = rows[0].date;
  const last = rows[rows.length - 1].date;
  let weekStart = addDays(first, -((first.getUTCDay() + 6) % 7));
  while (weekStart <= last) {
    const tr = document.createElement('tr');
    const weekCell = document.createElement('th'); weekCell.scope = 'row'; weekCell.className = 'week-label'; weekCell.textContent = `${formatDate(weekStart, { day: 'numeric', month: 'short' })}`; tr.append(weekCell);
    for (let weekday = 1; weekday <= 7; weekday += 1) {
      const date = addDays(weekStart, weekday - 1);
      const row = byDate.get(inputValue(date));
      const td = document.createElement('td');
      if (!row) {
        td.className = 'day-cell off-day'; td.innerHTML = `<span class="day-date">${date.getUTCDate()}</span><span class="off-label">—</span>`;
      } else {
        td.className = `day-cell${row.period === 'spread' ? ' spread-row' : ''}`;
        const dateLabel = document.createElement('span'); dateLabel.className = 'day-date'; dateLabel.textContent = String(date.getUTCDate());
        const rosterLabel = document.createElement('span'); rosterLabel.className = 'roster-hours'; rosterLabel.textContent = `${formatHours(row.shiftHours)}u`;
        const input = document.createElement('input'); input.type = 'text'; input.inputMode = 'decimal'; input.className = 'plan-hours'; input.value = formatHours(row.leaveHours); input.setAttribute('aria-label', `Verlofuren ${DAY_NAMES[date.getUTCDay()]} ${formatDate(date)}`);
        input.addEventListener('change', () => {
          const parsed = Number(input.value.trim().replace(',', '.'));
          if (!Number.isFinite(parsed) || parsed < 0 || parsed > row.shiftHours) { input.setCustomValidity(`Vul 0 tot ${formatHours(row.shiftHours)} uur in.`); input.reportValidity(); input.value = formatHours(row.leaveHours); return; }
          input.setCustomValidity(''); row.leaveHours = parsed; row.savedHours = parsed; row.excluded = parsed === 0;
          checkbox.checked = row.excluded; updateSummary();
        });
        const control = document.createElement('label'); control.className = 'exclude-control';
        const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.checked = row.excluded; checkbox.setAttribute('aria-label', `Geen verlof op ${formatDate(date)}`);
        checkbox.addEventListener('change', () => {
          row.excluded = checkbox.checked;
          if (row.excluded) { row.savedHours = row.leaveHours || row.shiftHours; row.leaveHours = 0; input.value = '0'; }
          else { row.leaveHours = Math.min(row.savedHours || row.shiftHours, row.shiftHours); input.value = formatHours(row.leaveHours); }
          updateSummary();
        });
        control.append(checkbox, document.createTextNode('vrij'));
        td.append(dateLabel, rosterLabel, input, control);
      }
      tr.append(td);
    }
    body.append(tr);
    weekStart = addDays(weekStart, 7);
  }
  updateSummary();
}
function renderResults(data) {
  const { dueDate, plannedStart, actualBirth, rules, roster } = data;
  const dates = getLeaveDates(data);
  const spread = document.querySelector('#spread-leave').checked;
  const totalDays = daysBetween(dates.effectiveStart, dates.lastLeaveDay) + 1;
  const totalWeeks = Math.floor(totalDays / 7);
  const extraDays = totalDays % 7;
  document.querySelector('#scenario-label').textContent = actualBirth ? 'Werkelijke geboortedatum' : 'Op basis van uitgerekende datum';
  document.querySelector('#result-start').textContent = formatDate(dates.effectiveStart);
  document.querySelector('#result-start-note').textContent = dates.effectiveStart.getTime() !== plannedStart.getTime() ? 'De geboorte is vóór je gekozen startdatum; de planning begint op de geboortedatum.' : 'Je gekozen startdatum';
  document.querySelector('#result-maternity-start').textContent = formatDate(dates.maternityStart);
  document.querySelector('#result-duration').textContent = `${totalWeeks} weken${extraDays ? ` en ${extraDays} dagen` : ''} wettelijke periode (indicatie)`;
  let explanation = rules.multiple ? 'Voor een meerling is gerekend met minimaal 20 weken verlof.' : 'Voor één baby is gerekend met minimaal 16 weken verlof.';
  if (dates.birthDate > dueDate) explanation += ` De geboorte is ${daysBetween(dueDate, dates.birthDate)} dagen na de uitgerekende datum; de periode is overeenkomstig verlengd.`;
  else if (actualBirth && dates.birthDate < dueDate) explanation += ' De berekening houdt rekening met de niet-opgenomen dagen vóór de geboorte.';
  else explanation += ' De berekening gaat uit van geboorte op de uitgerekende datum.';
  if (spread) explanation += ' De planning bevat ook een voorstel om de laatste vier contractweken over maximaal 30 weken te verdelen. Pas de uren aan en bespreek dit met je werkgever.';
  document.querySelector('#result-explanation').textContent = explanation;
  renderPlan(createPlanningRows({ dates, roster, spread }));
  results.hidden = false;
}
form.addEventListener('submit', (event) => {
  event.preventDefault(); clearError();
  const dueDate = parseDate(dueDateInput.value);
  const plannedStart = parseDate(leaveStartInput.value);
  const actualBirth = parseDate(birthDateInput.value);
  if (!dueDate) return showError('Vul je uitgerekende datum in.');
  if (!plannedStart) return showError('Kies een startdatum voor je zwangerschapsverlof.');
  const rules = getRules();
  const earliest = addDays(dueDate, -rules.maxBefore);
  const latest = addDays(dueDate, -rules.minBefore);
  if (plannedStart < earliest || plannedStart > latest) return showError(`Kies een startdatum tussen ${formatDate(earliest)} en ${formatDate(latest)}.`);
  try { renderResults({ dueDate, plannedStart, actualBirth, rules, roster: getRoster() }); results.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
  catch (error) { showError(error.message); }
});
dueDateInput.addEventListener('change', updateStartWindow);
document.querySelectorAll('input[name="birthType"]').forEach((input) => input.addEventListener('change', updateStartWindow));
