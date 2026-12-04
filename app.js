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
let entitlementHours = 0;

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
    leaveStartInput.removeAttribute('min');
    leaveStartInput.removeAttribute('max');
    return;
  }
  const rules = getRules();
  const earliest = addDays(dueDate, -rules.maxBefore);
  const latest = addDays(dueDate, -rules.minBefore);
  leaveStartInput.min = inputValue(earliest);
  leaveStartInput.max = inputValue(latest);
  startHelp.textContent = `Je kunt starten tussen ${formatDate(earliest)} en ${formatDate(latest)}.`;
  const chosen = parseDate(leaveStartInput.value);
  if (!chosen || chosen < earliest || chosen > latest) leaveStartInput.value = inputValue(earliest);
}
function showError(message) { errorMessage.textContent = message; errorMessage.hidden = false; results.hidden = true; }
function clearError() { errorMessage.textContent = ''; errorMessage.hidden = true; }
function getRoster() {
  return rosterInputs.reduce((roster, input) => {
    const raw = input.value.trim().replace(',', '.');
    const hours = raw === '' ? 0 : Number(raw);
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
  // If birth is later than expected, extend the leave by the same number of
  // calendar days. The added dates are then counted using the normal roster
  // in createPlanningRows (e.g. a Tuesday due date and Friday birth adds the
  // Wednesday, Thursday and Friday roster hours at the end of the plan).
  const lateBirthDays = actualBirth && actualBirth > dueDate ? daysBetween(dueDate, actualBirth) : 0;
  const lastLeaveDay = addDays(birthDate, maternityDays + lateBirthDays);
  return { birthDate, effectiveStart, prenatalDays, maternityDays: maternityDays + lateBirthDays, maternityStart, lastLeaveDay };
}
function createPlanningRows({ dates, roster }) {
  const partialStart = addDays(dates.birthDate, 49);
  const planningEnd = addDays(dates.birthDate, 210);
  const rows = [];
  entitlementHours = 0;
  for (let date = new Date(dates.effectiveStart); date <= planningEnd; date = addDays(date, 1)) {
    const shiftHours = roster[date.getUTCDay()] || 0;
    if (!shiftHours) continue;
    const withinEntitlement = date <= dates.lastLeaveDay;
    const leaveHours = withinEntitlement ? shiftHours : 0;
    if (withinEntitlement) entitlementHours += shiftHours;
    rows.push({
      date: new Date(date), shiftHours, leaveHours, savedHours: leaveHours,
      excluded: !leaveHours, period: date >= partialStart ? 'partial' : 'standard',
      canPartiallyAdjust: date >= partialStart,
    });
  }
  return rows;
}
function plannedDates() {
  const planned = currentPlanRows.filter((row) => row.leaveHours > 0);
  return planned.length ? planned[planned.length - 1].date : null;
}
function updateSummary() {
  const total = currentPlanRows.reduce((sum, row) => sum + row.leaveHours, 0);
  const totalOutput = document.querySelector('#planned-hours-total');
  if (totalOutput) totalOutput.textContent = `${formatHours(total)} uur`;
  const entitlementOutput = document.querySelector('#entitlement-hours-total');
  if (entitlementOutput) entitlementOutput.textContent = `${formatHours(entitlementHours)} uur`;
  const differenceOutput = document.querySelector('#remaining-hours-total');
  if (differenceOutput) {
    const difference = entitlementHours - total;
    differenceOutput.textContent = difference > 0.0001
      ? `Nog ${formatHours(difference)} uur te plannen`
      : difference < -0.0001 ? `${formatHours(-difference)} uur te veel gepland` : 'Alles ingepland';
    differenceOutput.classList.toggle('warning', difference < -0.0001);
    differenceOutput.classList.toggle('complete', Math.abs(difference) <= 0.0001);
  }
  const last = plannedDates();
  const endOutput = document.querySelector('#result-end');
  const workOutput = document.querySelector('#result-work');
  if (!last) {
    endOutput.textContent = 'Geen verlof ingepland';
    workOutput.textContent = '—';
    return;
  }
  endOutput.textContent = formatDate(last);
  let nextWorkday = addDays(last, 1);
  for (let count = 0; count < 370 && !(getRoster()[nextWorkday.getUTCDay()] > 0); count += 1) nextWorkday = addDays(nextWorkday, 1);
  workOutput.textContent = formatDate(nextWorkday);
}
function renderPlan(rows) {
  currentPlanRows = rows;
  const body = document.querySelector('#plan-rows');
  const head = document.querySelector('#plan-head');
  body.replaceChildren();
  head.replaceChildren();
  const weekHeading = document.createElement('th');
  weekHeading.scope = 'col';
  weekHeading.textContent = 'Week';
  head.append(weekHeading);
  DAY_NAMES.slice(1).concat(DAY_NAMES[0]).forEach((day, index) => {
    const th = document.createElement('th');
    th.scope = 'col';
    const name = document.createElement('span');
    name.className = 'planner-day-name';
    name.textContent = day;
    const hours = document.createElement('strong');
    hours.className = 'planner-roster-hours';
    hours.textContent = `${formatHours(getRoster()[(index + 1) % 7])}u`;
    th.append(name, hours);
    head.append(th);
  });
  document.querySelector('#planner-empty').hidden = rows.length > 0;
  if (!rows.length) { updateSummary(); return; }
  const byDate = new Map(rows.map((row) => [inputValue(row.date), row]));
  let weekStart = addDays(rows[0].date, -((rows[0].date.getUTCDay() + 6) % 7));
  const last = rows[rows.length - 1].date;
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
        const dash = document.createElement('span');
        dash.className = 'off-label';
        dash.textContent = '—';
        cell.append(dateLabel, dash);
      } else {
        cell.className = `day-cell${row.canPartiallyAdjust ? ' partial-window' : ''}`;
        const dateLabel = document.createElement('span');
        dateLabel.className = 'day-date';
        dateLabel.textContent = String(date.getUTCDate());
        const rosterLabel = document.createElement('strong');
        rosterLabel.className = 'roster-hours';
        rosterLabel.textContent = `${formatHours(row.shiftHours)}u`;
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
          const validValue = Number.isFinite(parsed) && parsed >= 0 && parsed <= row.shiftHours;
          const allowedBeforePartialWindow = row.canPartiallyAdjust || parsed === 0 || parsed === row.shiftHours;
          if (!validValue || !allowedBeforePartialWindow) {
            input.setCustomValidity(!validValue
              ? `Vul 0 tot ${formatHours(row.shiftHours)} uur in.`
              : `Tot 7 weken na de bevalling kun je alleen 0 of het standaardrooster (${formatHours(row.shiftHours)} uur) invullen.`);
            input.reportValidity();
            input.value = row.leaveHours > 0 ? formatHours(row.leaveHours) : '';
            return;
          }
          input.setCustomValidity('');
          row.leaveHours = parsed;
          row.savedHours = parsed;
          row.excluded = parsed === 0;
          input.value = parsed === 0 ? '' : formatHours(parsed);
          updateSummary();
        });
        cell.append(dateLabel, rosterLabel, input);
      }
      tr.append(cell);
    }
    body.append(tr);
    weekStart = addDays(weekStart, 7);
  }
  updateSummary();
}
function renderResults(data) {
  const { dueDate, plannedStart, actualBirth, rules } = data;
  const dates = getLeaveDates(data);
  const totalDays = daysBetween(dates.effectiveStart, dates.lastLeaveDay) + 1;
  const totalWeeks = Math.floor(totalDays / 7);
  const extraDays = totalDays % 7;
  document.querySelector('#scenario-label').textContent = actualBirth ? 'Werkelijke geboortedatum' : 'Op basis van uitgerekende datum';
  document.querySelector('#result-start').textContent = formatDate(dates.effectiveStart);
  document.querySelector('#result-start-note').textContent = dates.effectiveStart.getTime() !== plannedStart.getTime()
    ? 'De geboorte is vóór je gekozen startdatum; de planning begint op de geboortedatum.'
    : 'Volgens de gekozen startdatum.';
  document.querySelector('#result-maternity-start').textContent = formatDate(dates.maternityStart);
  document.querySelector('#result-duration').textContent = `${totalWeeks} weken${extraDays ? ` en ${extraDays} dagen` : ''} wettelijke periode (indicatie)`;
  let explanation = rules.multiple ? 'Voor een meerling is gerekend met minimaal 20 weken verlof.' : 'Voor één baby is gerekend met minimaal 16 weken verlof.';
  if (dates.birthDate > dueDate) explanation += ` De geboorte is ${daysBetween(dueDate, dates.birthDate)} dagen na de uitgerekende datum; de periode is overeenkomstig verlengd.`;
  else if (actualBirth && dates.birthDate < dueDate) explanation += ' De berekening houdt rekening met de niet-opgenomen dagen vóór de geboorte.';
  else explanation += ' De berekening gaat uit van geboorte op de uitgerekende datum.';
  explanation += ' Gedeeltelijk opnemen kan in deze indicatieve planning vanaf 7 weken na de bevalling tot en met 30 weken na de bevalling.';
  document.querySelector('#result-explanation').textContent = explanation;
  renderPlan(createPlanningRows({ dates, roster: data.roster }));
  results.hidden = false;
}
form.addEventListener('submit', (event) => {
  event.preventDefault();
  clearError();
  const dueDate = parseDate(dueDateInput.value);
  const plannedStart = parseDate(leaveStartInput.value);
  const actualBirth = parseDate(birthDateInput.value);
  if (!dueDate) return showError('Vul je uitgerekende datum in.');
  if (!plannedStart) return showError('Kies een startdatum voor je zwangerschapsverlof.');
  const rules = getRules();
  const earliest = addDays(dueDate, -rules.maxBefore);
  const latest = addDays(dueDate, -rules.minBefore);
  if (plannedStart < earliest || plannedStart > latest) return showError(`Kies een startdatum tussen ${formatDate(earliest)} en ${formatDate(latest)}.`);
  try {
    renderResults({ dueDate, plannedStart, actualBirth, rules, roster: getRoster() });
    results.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (error) { showError(error.message); }
});
dueDateInput.addEventListener('change', updateStartWindow);
document.querySelectorAll('input[name="birthType"]').forEach((input) => input.addEventListener('change', updateStartWindow));
