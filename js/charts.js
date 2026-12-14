/**
 * Native SVG Chart Rendering Module
 *
 * Pure ES6+ SVG visualization helpers using document.createElementNS.
 * Zero external charting libraries.
 */

export const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

export const CHARTS_MODULE = Object.freeze({
  name: 'charts',
  ready: true,
  implemented: true
});

/**
 * Reports module readiness for application startup checks.
 * @returns {{ status: string }}
 */
export function getChartsStatus() {
  return {
    status: 'ready'
  };
}

/**
 * Creates an SVG element in the SVG namespace with optional attributes.
 * @param {string} tag
 * @param {Record<string, string | number>} [attrs]
 * @returns {SVGElement}
 */
export function createSvgElement(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NAMESPACE, tag);
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, String(value));
  }
  return el;
}

/**
 * Formats a metric value concisely for SVG axis ticks and bar data labels.
 * @param {number} value
 * @param {number} decimals
 * @param {string} suffix
 * @returns {string}
 */
function formatChartValue(value, decimals = 2, suffix = '') {
  const formatted = Number.isInteger(value)
    ? String(value)
    : Number(value.toFixed(decimals)).toString();
  return `${formatted}${suffix}`;
}

/**
 * Computes a clean upper bound for Y-axis scaling.
 * @param {number} maxVal
 * @param {number | null} fixedMax
 * @returns {number}
 */
function computeAxisMax(maxVal, fixedMax) {
  if (typeof fixedMax === 'number' && fixedMax > 0) {
    return fixedMax;
  }
  if (maxVal <= 0) {
    return 10;
  }
  const magnitude = Math.pow(10, Math.floor(Math.log10(maxVal)));
  const normalized = maxVal / magnitude;
  let niceNormalized = 10;
  if (normalized <= 1) niceNormalized = 1;
  else if (normalized <= 1.5) niceNormalized = 1.5;
  else if (normalized <= 2) niceNormalized = 2;
  else if (normalized <= 2.5) niceNormalized = 2.5;
  else if (normalized <= 3) niceNormalized = 3;
  else if (normalized <= 4) niceNormalized = 4;
  else if (normalized <= 5) niceNormalized = 5;
  else if (normalized <= 6) niceNormalized = 6;
  else if (normalized <= 8) niceNormalized = 8;
  return niceNormalized * magnitude;
}

/**
 * Renders a responsive native SVG bar chart comparing a metric across
 * Q = 1..6 and FCFS Equivalent with full academic axis labels.
 *
 * @param {HTMLElement} container
 * @param {Array<object>} comparisons
 * @param {{
 *   title: string,
 *   yAxisLabel: string,
 *   xAxisLabel?: string,
 *   unit?: string,
 *   tickSuffix?: string,
 *   decimals?: number,
 *   fixedMax?: number | null,
 *   selectedQuantum?: number | null,
 *   selectedLabel?: string | null,
 *   optimalLabels?: string[],
 *   valueAccessor: (comparison: object) => number,
 *   onSelectComparison?: (comparison: object) => void
 * }} config
 */
export function renderQuantumMetricChart(container, comparisons, config) {
  if (!container) {
    return;
  }

  if (!Array.isArray(comparisons) || comparisons.length === 0) {
    container.replaceChildren();
    return;
  }

  const {
    title,
    yAxisLabel,
    xAxisLabel = 'Time Quantum (Q)',
    unit = '',
    tickSuffix = '',
    decimals = 2,
    fixedMax = null,
    selectedQuantum = null,
    selectedLabel = null,
    optimalLabels = [],
    valueAccessor,
    onSelectComparison
  } = config;

  // Consistent SVG viewport and internal padding across all 5 charts
  const width = 480;
  const height = 265;
  const pad = { top: 24, right: 18, bottom: 52, left: 64 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const values = comparisons.map((c) => valueAccessor(c));
  const rawMax = Math.max(...values, 0);
  const yMax = computeAxisMax(rawMax, fixedMax);
  const optimalSet = new Set(optimalLabels);

  const svg = createSvgElement('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'quantum-svg-chart',
    role: 'img',
    'aria-label': `${title} comparison across time quantums`
  });

  // Horizontal gridlines & Y-axis ticks (4 intervals -> 5 lines)
  const tickCount = 4;
  for (let i = 0; i <= tickCount; i += 1) {
    const ratio = i / tickCount;
    const tickVal = yMax * ratio;
    const y = pad.top + plotH - ratio * plotH;

    svg.appendChild(
      createSvgElement('line', {
        x1: pad.left,
        y1: y.toFixed(1),
        x2: width - pad.right,
        y2: y.toFixed(1),
        stroke: i === 0 ? '#A89499' : '#ECE0DF',
        'stroke-width': i === 0 ? '1.25' : '1'
      })
    );

    const tickText = createSvgElement('text', {
      x: pad.left - 8,
      y: (y + 3.5).toFixed(1),
      'text-anchor': 'end',
      fill: '#66575C',
      'font-size': '10',
      'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace'
    });
    tickText.textContent = formatChartValue(tickVal, decimals, tickSuffix);
    svg.appendChild(tickText);
  }

  // Y-axis line
  svg.appendChild(
    createSvgElement('line', {
      x1: pad.left,
      y1: pad.top,
      x2: pad.left,
      y2: pad.top + plotH,
      stroke: '#A89499',
      'stroke-width': '1.25'
    })
  );

  // Rotated Y-axis label
  const yLabelX = 16;
  const yLabelY = pad.top + plotH / 2;
  const yAxisText = createSvgElement('text', {
    x: yLabelX,
    y: yLabelY,
    'text-anchor': 'middle',
    fill: '#49363C',
    'font-size': '10.5',
    'font-weight': '600',
    'font-family': '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    transform: `rotate(-90 ${yLabelX} ${yLabelY})`
  });
  yAxisText.textContent = yAxisLabel;
  svg.appendChild(yAxisText);

  // X-axis label
  const xAxisText = createSvgElement('text', {
    x: (pad.left + plotW / 2).toFixed(1),
    y: height - 10,
    'text-anchor': 'middle',
    fill: '#49363C',
    'font-size': '10.5',
    'font-weight': '600',
    'font-family': '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
  });
  xAxisText.textContent = xAxisLabel;
  svg.appendChild(xAxisText);

  // Bars & X-axis category labels
  const slotWidth = plotW / comparisons.length;
  const barWidth = Math.min(34, Math.max(18, slotWidth * 0.52));

  comparisons.forEach((comp, idx) => {
    const val = valueAccessor(comp);
    const barHeight = yMax > 0 ? Math.max(val > 0 ? 3 : 0, (val / yMax) * plotH) : 0;
    const xCenter = pad.left + slotWidth * idx + slotWidth / 2;
    const barX = xCenter - barWidth / 2;
    const barY = pad.top + plotH - barHeight;

    const isSelected = selectedLabel
      ? comp.label === selectedLabel
      : !comp.isFcfsEquivalent && comp.quantum === selectedQuantum;
    const isOptimal = optimalSet.has(comp.label);

    let fillColor = '#B8A3A8';
    let strokeColor = 'none';
    if (isSelected && isOptimal) {
      fillColor = '#B66D7B';
      strokeColor = '#15803D';
    } else if (isSelected) {
      fillColor = '#B66D7B';
      strokeColor = '#49363C';
    } else if (isOptimal) {
      fillColor = '#16A34A';
    }

    const group = createSvgElement('g', {
      class: typeof onSelectComparison === 'function' ? 'svg-bar-group is-clickable' : 'svg-bar-group',
      tabindex: typeof onSelectComparison === 'function' ? '0' : '-1',
      role: typeof onSelectComparison === 'function' ? 'button' : 'presentation',
      'aria-label': `${comp.label}: ${formatChartValue(val, decimals, tickSuffix)}${unit ? ` ${unit}` : ''}`
    });

    const tooltip = createSvgElement('title');
    const unitLabel = tickSuffix ? '' : (unit ? ` ${unit}` : '');
    tooltip.textContent = `${comp.label}: ${formatChartValue(val, decimals, tickSuffix)}${unitLabel}${isOptimal ? ' (Optimal)' : ''}${isSelected ? ' (Selected)' : ''}`;
    group.appendChild(tooltip);

    if (isSelected) {
      group.appendChild(
        createSvgElement('rect', {
          x: (xCenter - slotWidth * 0.42).toFixed(1),
          y: pad.top,
          width: (slotWidth * 0.84).toFixed(1),
          height: plotH,
          rx: '4',
          fill: '#F9ECEE'
        })
      );
    }

    const barRect = createSvgElement('rect', {
      x: barX.toFixed(1),
      y: barY.toFixed(1),
      width: barWidth.toFixed(1),
      height: barHeight.toFixed(1),
      rx: '4',
      fill: fillColor,
      stroke: strokeColor,
      'stroke-width': strokeColor === 'none' ? '0' : '1.5'
    });
    group.appendChild(barRect);

    // Value label above bar
    const valText = createSvgElement('text', {
      x: xCenter.toFixed(1),
      y: Math.max(12, barY - 6).toFixed(1),
      'text-anchor': 'middle',
      fill: isSelected ? '#49363C' : isOptimal ? '#15803D' : '#31292C',
      'font-size': '10',
      'font-weight': isSelected || isOptimal ? '700' : '500',
      'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace'
    });
    valText.textContent = formatChartValue(val, decimals, tickSuffix);
    group.appendChild(valText);

    // X-axis category label
    const xLabel = createSvgElement('text', {
      x: xCenter.toFixed(1),
      y: pad.top + plotH + 17,
      'text-anchor': 'middle',
      fill: isSelected ? '#B66D7B' : '#49363C',
      'font-size': '10.5',
      'font-weight': isSelected ? '700' : '500',
      'font-family': 'ui-monospace, SFMono-Regular, Menlo, monospace'
    });
    xLabel.textContent = comp.isFcfsEquivalent ? 'FCFS' : `Q${comp.quantum}`;
    group.appendChild(xLabel);

    if (typeof onSelectComparison === 'function') {
      group.addEventListener('click', () => onSelectComparison(comp));
      group.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelectComparison(comp);
        }
      });
    }

    svg.appendChild(group);
  });

  container.replaceChildren(svg);
}

/**
 * Renders all five Quantum Sensitivity Analyzer SVG charts into their containers.
 *
 * @param {object} containers
 * @param {object} analysisResult
 * @param {{
 *   selectedQuantum?: number | null,
 *   selectedLabel?: string | null,
 *   onSelectComparison?: (comparison: object) => void
 * }} [options]
 */
export function renderAllQuantumCharts(containers, analysisResult, options = {}) {
  if (!analysisResult || !Array.isArray(analysisResult.comparisons)) {
    return;
  }

  const { comparisons } = analysisResult;
  const { selectedQuantum = null, selectedLabel = null, onSelectComparison } = options;

  const chartSpecs = [
    {
      container: containers.waitingTime,
      title: 'Average Waiting Time vs Time Quantum',
      yAxisLabel: 'Average Waiting Time (time units)',
      unit: 'time units',
      decimals: 2,
      optimalLabels: analysisResult.bestAverageWaitingTime?.labels ?? [],
      valueAccessor: (c) => c.metrics.averageWaitingTime
    },
    {
      container: containers.turnaroundTime,
      title: 'Average Turnaround Time vs Time Quantum',
      yAxisLabel: 'Average Turnaround Time (time units)',
      unit: 'time units',
      decimals: 2,
      optimalLabels: analysisResult.bestAverageTurnaroundTime?.labels ?? [],
      valueAccessor: (c) => c.metrics.averageTurnaroundTime
    },
    {
      container: containers.responseTime,
      title: 'Average Response Time vs Time Quantum',
      yAxisLabel: 'Average Response Time (time units)',
      unit: 'time units',
      decimals: 2,
      optimalLabels: analysisResult.bestAverageResponseTime?.labels ?? [],
      valueAccessor: (c) => c.metrics.averageResponseTime
    },
    {
      container: containers.contextSwitches,
      title: 'Context Switches vs Time Quantum',
      yAxisLabel: 'Number of Context Switches',
      unit: 'switches',
      decimals: 0,
      optimalLabels: analysisResult.fewestContextSwitches?.labels ?? [],
      valueAccessor: (c) => c.contextSwitches
    },
    {
      container: containers.cpuUtilization,
      title: 'CPU Utilization vs Time Quantum',
      yAxisLabel: 'CPU Utilization (%)',
      tickSuffix: '%',
      decimals: 1,
      fixedMax: 100,
      optimalLabels: [],
      valueAccessor: (c) => c.metrics.cpuUtilization
    }
  ];

  for (const spec of chartSpecs) {
    if (spec.container) {
      renderQuantumMetricChart(spec.container, comparisons, {
        ...spec,
        selectedQuantum,
        selectedLabel,
        onSelectComparison
      });
    }
  }
}
