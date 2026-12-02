import Chart from 'chart.js/auto';

const PARTICIPANT_COLORS = [
  '#c1d691',
  '#7fb7a7',
  '#89aeca',
  '#d2ae78',
  '#c58f92',
  '#a49bc7',
];

function readings(sheet, metric) {
  const points = sheet[metric] ?? [];

  return points
    .filter(point => point.date)
    .map(({ date, value }) => ({
      date,
      value: Number.isFinite(value) ? value : null,
    }));
}

function chartOptions(unit) {
  return {
    maintainAspectRatio: false,
    parsing: {
      xAxisKey: 'date',
      yAxisKey: 'value',
    },
    color: '#a0a99f',
    plugins: {
      legend: {
        labels: {
          color: '#c6cec3',
          usePointStyle: true,
          pointStyle: 'circle',
          boxWidth: 7,
          padding: 16,
          font: { size: 11 },
        },
      },
      tooltip: {
        backgroundColor: '#252c26',
        titleColor: '#edf0e9',
        bodyColor: '#c6cec3',
        borderColor: '#3d493e',
        borderWidth: 1,
        padding: 10,
      },
    },
    scales: {
      x: {
        ticks: {
          color: '#879187',
          maxRotation: 0,
          maxTicksLimit: 8,
        },
        grid: {
          color: 'rgba(175, 190, 166, 0.06)',
          drawBorder: false,
        },
      },
      y: {
        beginAtZero: true,
        title: {
          display: true,
          text: unit,
          color: '#a0a99f',
          font: { size: 11, weight: 'normal' },
        },
        ticks: { color: '#879187' },
        grid: {
          color: 'rgba(175, 190, 166, 0.1)',
          drawBorder: false,
        },
      },
    },
  };
}

function percentChartOptions() {
  const options = chartOptions('% of each series’ peak');

  return {
    ...options,
    scales: {
      ...options.scales,
      y: {
        ...options.scales.y,
        max: 100,
        ticks: {
          ...options.scales.y.ticks,
          callback: value => `${value}%`,
        },
      },
    },
  };
}

function draw(id, type, unit, datasets) {
  new Chart(document.getElementById(id), {
    type,
    data: { datasets },
    options: chartOptions(unit),
  });
}

function drawPercentComparison(datasets) {
  new Chart(document.getElementById('normalized'), {
    type: 'line',
    data: { datasets },
    options: percentChartOptions(),
  });
}

function peakComparison(steps, minutes) {
  const stepsByDate = new Map(
    steps.map(({ date, value }) => [date, value]),
  );
  const minutesByDate = new Map(
    minutes.map(({ date, value }) => [date, value]),
  );
  const sharedDates = [...stepsByDate.keys()]
    .filter(date => (
      stepsByDate.get(date) !== null
      && minutesByDate.has(date)
      && minutesByDate.get(date) !== null
    ))
    .sort();

  if (sharedDates.length === 0) {
    const hasStepReadings = steps.some(point => point.value !== null);
    const hasScreenTimeReadings = minutes.some(point => point.value !== null);
    const note = [
      hasStepReadings
        ? 'Steps were skipped because no dates also had a numeric screen-time reading.'
        : 'Steps were skipped because there are no numeric step readings.',
      hasScreenTimeReadings
        ? 'Screen time was skipped because no dates also had a numeric step reading.'
        : 'Screen time was skipped because there are no numeric screen-time readings.',
    ].join(' ');

    return { datasets: [], note };
  }

  const stepPeak = Math.max(
    ...sharedDates.map(date => stepsByDate.get(date)),
  );
  const screenTimePeak = Math.max(
    ...sharedDates.map(date => minutesByDate.get(date)),
  );
  const datasets = [];
  const skippedSeries = [];

  if (stepPeak === 0) {
    skippedSeries.push('Steps were skipped because their peak is zero.');
  } else {
    datasets.push({
      label: 'Steps',
      data: sharedDates.map(date => ({
        date,
        value: stepsByDate.get(date) / stepPeak * 100,
      })),
      borderColor: '#c1d691',
      backgroundColor: '#c1d691',
      tension: 0.25,
      pointRadius: 2,
    });
  }

  if (screenTimePeak === 0) {
    skippedSeries.push('Screen time was skipped because its peak is zero.');
  } else {
    datasets.push({
      label: 'Screen time',
      data: sharedDates.map(date => ({
        date,
        value: minutesByDate.get(date) / screenTimePeak * 100,
      })),
      borderColor: '#7fb7a7',
      backgroundColor: '#7fb7a7',
      tension: 0.25,
      pointRadius: 2,
    });
  }

  return {
    datasets,
    note: skippedSeries.join(' '),
  };
}

/**
 * @param {{ date: string, value: number | null }[]} steps
 * @returns {{ data: { date: string, value: number | null, days: number }[], note: string }}
 */
function weekdayComparison(steps) {
  const days = steps.flatMap(({ date, value }) => {
    if (value === null) return [];

    const calendarDate = new Date(`${date}T00:00:00Z`);
    if (!Number.isFinite(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== date) {
      throw new RangeError(`Cannot compare weekdays and weekends: invalid reading date "${date}".`);
    }

    return [{ day: calendarDate.getUTCDay(), value }];
  });
  const data = [
    { date: 'Weekdays', readings: days.filter(({ day }) => day !== 0 && day !== 6) },
    { date: 'Weekends', readings: days.filter(({ day }) => day === 0 || day === 6) },
  ].map(({ date, readings }) => ({
    date,
    value: readings.length > 0
      ? readings.reduce((total, { value }) => total + value, 0) / readings.length
      : null,
    days: readings.length,
  }));
  const [weekdays, weekends] = data;
  const coverage = `Based on ${weekdays.days} recorded weekday${weekdays.days === 1 ? '' : 's'} and ${weekends.days} weekend day${weekends.days === 1 ? '' : 's'}. Missing readings are excluded.`;

  if (weekdays.value === null || weekends.value === null) {
    return {
      data,
      note: `Record at least one weekday and one weekend step count to compare the averages. ${coverage}`,
    };
  }

  const format = new Intl.NumberFormat('en-GB', { maximumFractionDigits: 1 });
  if (weekdays.value === weekends.value) {
    return {
      data,
      note: `Weekdays and weekends both averaged ${format.format(weekdays.value)} steps per day. ${coverage}`,
    };
  }

  const [higher, lower] = weekdays.value > weekends.value
    ? [weekdays, weekends]
    : [weekends, weekdays];

  return {
    data,
    note: `${higher.date} averaged ${format.format(higher.value)} steps per day, ${format.format(higher.value - lower.value)} more than ${lower.date.toLowerCase()} (${format.format(lower.value)}). ${coverage}`,
  };
}

function participantDatasets(sheets, metric) {
  const dates = new Set();
  const participants = sheets.map(sheet => {
    const readingsByDate = new Map();

    for (const { date, value } of readings(sheet, metric)) {
      dates.add(date);
      readingsByDate.set(date, value);
    }

    return {
      name: sheet.name,
      readingsByDate,
    };
  });

  const calendar = [...dates].sort();

  return participants.map(({ name, readingsByDate }, index) => {
    const color = PARTICIPANT_COLORS[index % PARTICIPANT_COLORS.length];

    return {
      label: name,
      data: calendar.map(date => ({
        date,
        value: readingsByDate.get(date) ?? null,
      })),
      borderColor: color,
      backgroundColor: color,
      tension: 0.25,
      pointRadius: 2,
    };
  });
}

function classStepSummaries(sheets) {
  const stepsByDate = new Map();

  for (const sheet of sheets) {
    for (const { date, value } of readings(sheet, 'steps_count')) {
      if (!stepsByDate.has(date)) {
        stepsByDate.set(date, []);
      }
      if (value !== null) {
        stepsByDate.get(date).push(value);
      }
    }
  }

  const dates = [...stepsByDate.keys()].sort();
  const totals = [];
  const means = [];
  const medians = [];

  for (const date of dates) {
    const values = stepsByDate.get(date);
    const sum = values.reduce((total, value) => total + value, 0);
    const hasReadings = values.length > 0;

    totals.push({ date, value: hasReadings ? sum : null });
    means.push({ date, value: hasReadings ? sum / values.length : null });

    if (!hasReadings) {
      medians.push({ date, value: null });
      continue;
    }

    const sortedValues = [...values].sort((left, right) => left - right);
    const middle = Math.floor(sortedValues.length / 2);
    const median = sortedValues.length % 2 === 0
      ? (sortedValues[middle - 1] + sortedValues[middle]) / 2
      : sortedValues[middle];

    medians.push({ date, value: median });
  }

  return { totals, means, medians };
}

async function drawCharts() {
  const response = await fetch('/api/data');
  const sheets = await response.json();
  if (!response.ok) throw new Error(sheets.error);

  const erik = sheets.find(sheet => sheet.gid === '1829153946');
  if (!erik) {
    throw new Error('Could not find Erik’s participant tab in the configured sheets.');
  }

  const steps = readings(erik, 'steps_count');
  draw('steps', 'bar', 'Steps', [{
    label: erik.name,
    data: steps,
    backgroundColor: 'rgba(193, 214, 145, 0.72)',
    borderColor: '#c1d691',
    borderRadius: 3,
  }]);

  const minutes = readings(erik, 'screen_total_min');
  draw('minutes', 'line', 'Minutes', [{
    label: erik.name,
    data: minutes,
    borderColor: '#7fb7a7',
    backgroundColor: '#7fb7a7',
    tension: 0.25,
    pointRadius: 2,
  }]);

  const comparison = peakComparison(steps, minutes);
  drawPercentComparison(comparison.datasets);
  document.getElementById('normalized-note').textContent = comparison.note;

  const weekdaySteps = weekdayComparison(steps);
  draw('weekday-steps', 'bar', 'Average daily steps', [{
    label: erik.name,
    data: weekdaySteps.data,
    backgroundColor: ['rgba(193, 214, 145, 0.72)', 'rgba(127, 183, 167, 0.72)'],
    borderColor: ['#c1d691', '#7fb7a7'],
    borderRadius: 3,
  }]);
  document.getElementById('weekday-steps-note').textContent = weekdaySteps.note;

  const stepDatasets = participantDatasets(sheets, 'steps_count');
  const screenTimeDatasets = participantDatasets(sheets, 'screen_total_min');
  draw('all-steps', 'line', 'Steps', stepDatasets);
  draw('all-minutes', 'line', 'Minutes', screenTimeDatasets);

  const { totals, means, medians } = classStepSummaries(sheets);
  draw('total', 'bar', 'Steps', [{
    label: 'Class total',
    data: totals,
    backgroundColor: 'rgba(193, 214, 145, 0.72)',
    borderColor: '#c1d691',
    borderRadius: 3,
  }]);
  draw('mean', 'line', 'Steps', [{
    label: 'Mean per participant',
    data: means,
    borderColor: '#89aeca',
    backgroundColor: '#89aeca',
    tension: 0.25,
    pointRadius: 2,
  }]);
  draw('median', 'line', 'Steps', [{
    label: 'Median per participant',
    data: medians,
    borderColor: '#d2ae78',
    backgroundColor: '#d2ae78',
    tension: 0.25,
    pointRadius: 2,
  }]);
}

drawCharts().catch(error => {
  document.querySelector('#error').textContent = error.message;
});
