const DAY_MS = 86400000;
const DAY_NAMES = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag'];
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
function formatDate(date) {
  return new Intl.DateTimeFormat('nl-NL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
}
function formatHours(hours) {
  return new Intl.NumberFormat('nl-NL', { maximumFractionDigits: 2 }).format(hours);
}
function getRules() {
  const multiple = document.querySelector('input[name="birthType"]:checked').value === 'multiple';
  return multiple
    ? { multiple: true, minBefore: 56, maxBefore: 70, minimumTotal: 140, minimumAfter: 70 }
    : { multiple: false, minBefore: 28, maxBefore: 42, minimumTotal: 112, minimumAfter: 70 };
}
function updateStartWindow() {
  const dueDate = parseDate(dueDateInput.value);
  if (!dueDate) {
    startHelp.textContent = 'Vul eerst je uitgerekende datum in.';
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
    const hours = Number(input.value);
    if (!Number.isFinite(hours) || hours < 0 || hours > 24) throw new Error('Vul voor elke weekdag een geldig aantal uren tussen 0 en 24 in.');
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
  const rows = [];
  for (let date = new Date(dates.effectiveStart); date <= dates.lastLeaveDay; date = addDays(date, 1)) {
    const shiftHours = roster[date.getUTCDay()] || 0;
    if (shiftHours > 0) rows.push({ date: new Date(date), shiftHours, leaveHours: shiftHours, excluded: false, period: 'standard' });
  }

  if (!spread) return rows;

  // In the statutory model, the final four weeks may be spread by agreement after the first six weeks.
  // Preserve the first six weeks following birth, then offer a roster-based allocation of 4 contract weeks.
  const firstSixWeeksEnd = addDays(dates.maternityStart, 42);
  const spreadWindowEnd = addDays(firstSixWeeksEnd, 210);
  const spreadRows = [];
  for (let date = new Date(addDays(firstSixWeeksEnd, 1)); date <= spreadWindowEnd; date = addDays(date, 1)) {
    const shiftHours = roster[date.getUTCDay()] || 0;
    if (shiftHours > 0) spreadRows.push({ date: new Date(date), shiftHours, leaveHours: 0, excluded: false, period: 'spread' });
  }

  // Replace the default allocation for the final four weeks with a proposal spread across the available roster days.
  const weeklyHours = Object.values(roster).reduce((sum, hours) => sum + hours, 0);
  let hoursToAllocate = weeklyHours * 4;
  for (const row of rows) {
    if (row.date >= dates.maternityStart && row.date <= dates.lastLeaveDay) row.leaveHours = 0;
  }
  for (const row of spreadRows) {
    if (hoursToAllocate <= 0) break;
    row.leaveHours = Math.min(row.shiftHours, hoursToAllocate);
    hoursToAllocate -= row.leaveHours;
  }
  return [...rows, ...spreadRows].sort((a, b) => a.date - b.date);
}

function refreshTotal() {
  const total = currentPlanRows.reduce((sum, row) => sum + (row.excluded ? 0 : row.leaveHours), 0);
  document.querySelector('#planned-hours-total').textContent = `${formatHours(total)} uur`;
}
function renderPlan(rows) {
  currentPlanRows = rows;
  const body = document.querySelector('#plan-rows');
  body.replaceChildren();
  document.querySelector('#planner-empty').hidden = rows.length > 0;
  for (const [index, row] of rows.entries()) {
    const tr = document.createElement('tr');
    if (row.period === 'spread') tr.classList.add('spread-row');
    const dateCell = document.createElement('td'); dateCell.textContent = formatDate(row.date);
    const dayCell = document.createElement('td'); dayCell.textContent = DAY_NAMES[row.date.getUTCDay()];
    const rosterCell = document.createElement('td'); rosterCell.textContent = `${formatHours(row.shiftHours)} uur`;
    const hoursCell = document.createElement('td');
    const hoursInput = document.createElement('input');
    hoursInput.type = 'number'; hoursInput.min = '0'; hoursInput.max = String(row.shiftHours); hoursInput.step = '0.25';
    hoursInput.value = String(row.leaveHours); hoursInput.className = 'plan-hours';
    hoursInput.setAttribute('aria-label', `Geplande verlofuren ${DAY_NAMES[row.date.getUTCDay()]} ${formatDate(row.date)}`);
    hoursInput.addEventListener('input', () => {
      const value = Number(hoursInput.value);
      if (Number.isFinite(value) && value >= 0 && value <= row.shiftHours) {
        row.leaveHours = value;
        excludeInput.checked = value === 0;
        row.excluded = value === 0;
        refreshTotal();
      }
    });
    hoursCell.append(hoursInput);
    const excludeCell = document.createElement('td'); excludeCell.className = 'exclude-cell';
    const excludeInput = document.createElement('input'); excludeInput.type = 'checkbox'; excludeInput.className = 'exclude-day';
    excludeInput.checked = row.excluded; excludeInput.setAttribute('aria-label', `Geen verlof plannen op ${formatDate(row.date)}`);
    excludeInput.addEventListener('change', () => {
      row.excluded = excludeInput.checked;
      if (row.excluded) { row.savedHours = row.leaveHours; row.leaveHours = 0; hoursInput.value = '0'; }
      else { row.leaveHours = Math.min(row.savedHours || row.shiftHours, row.shiftHours); hoursInput.value = String(row.leaveHours); }
      refreshTotal();
    });
    excludeCell.append(excludeInput);
    tr.append(dateCell, dayCell, rosterCell, hoursCell, excludeCell);
    if (row.period === 'spread' && (index === 0 || rows[index - 1].period !== 'spread')) {
      const marker = document.createElement('td');
      marker.colSpan = 5; marker.className = 'period-marker'; marker.textContent = 'Voorstel: gespreid laatste deel bevallingsverlof';
      const markerRow = document.createElement('tr'); markerRow.className = 'period-marker-row'; markerRow.append(marker); body.append(markerRow);
    }
    body.append(tr);
  }
  refreshTotal();
}

function renderResults(data) {
  const { dueDate, plannedStart, actualBirth, rules, roster } = data;
  const dates = getLeaveDates(data);
  const spread = document.querySelector('#spread-leave').checked;
  const firstWorkDay = addDays(dates.lastLeaveDay, 1);
  const totalDays = daysBetween(dates.effectiveStart, dates.lastLeaveDay) + 1;
  const totalWeeks = Math.floor(totalDays / 7);
  const extraDays = totalDays % 7;
  document.querySelector('#scenario-label').textContent = actualBirth ? 'Werkelijke geboortedatum' : 'Op basis van uitgerekende datum';
  document.querySelector('#result-start').textContent = formatDate(dates.effectiveStart);
  document.querySelector('#result-start-note').textContent = dates.effectiveStart.getTime() !== plannedStart.getTime() ? 'De geboorte is vóór je gekozen startdatum; de planning begint op de geboortedatum.' : 'Je gekozen startdatum';
  document.querySelector('#result-maternity-start').textContent = formatDate(dates.maternityStart);
  document.querySelector('#result-end').textContent = spread ? 'Afhankelijk van je spreiding' : formatDate(dates.lastLeaveDay);
  document.querySelector('#result-duration').textContent = `${totalWeeks} weken${extraDays ? ` en ${extraDays} dagen` : ''} wettelijke verlofperiode (indicatie)`;
  document.querySelector('#result-work').textContent = spread ? 'Volgens afgesproken spreiding' : formatDate(firstWorkDay);
  let explanation = rules.multiple ? 'Voor een meerling is gerekend met minimaal 20 weken verlof.' : 'Voor één baby is gerekend met minimaal 16 weken verlof.';
  if (dates.birthDate > dueDate) explanation += ` De geboorte is ${daysBetween(dueDate, dates.birthDate)} dagen na de uitgerekende datum; de periode is overeenkomstig verlengd.`;
  else if (actualBirth && dates.birthDate < dueDate) explanation += ' De berekening houdt rekening met de niet-opgenomen dagen vóór de geboorte.';
  else explanation += ' De berekening gaat uit van geboorte op de uitgerekende datum.';
  if (spread) explanation += ' De tabel toont daarnaast een voorstel om vier contractweken verlof na de eerste zes weken over maximaal 30 weken te verdelen. Pas de uren aan en bespreek dit met je werkgever.';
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
  if (actualBirth && actualBirth < dueDate && actualBirth < plannedStart) {
    // Valid scenario: the leave period begins on the actual birth date.
  }
  try {
    renderResults({ dueDate, plannedStart, actualBirth, rules, roster: getRoster() });
    results.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) { showError(error.message); }
});

dueDateInput.addEventListener('change', updateStartWindow);
document.querySelectorAll('input[name="birthType"]').forEach((input) => input.addEventListener('change', updateStartWindow));
