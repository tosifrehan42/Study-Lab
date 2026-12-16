import { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import type { ExamScoreEntry } from '../types/study';
import { computeScorePercentage } from '../utils/marksAndStreakLogic';
import { formatExamDayDate, resolveSubjectDisplayColor } from '../utils/studyLogic';

interface ScoreTrendChartProps {
  scores: ExamScoreEntry[];
  subjectColorMap: Map<string, string>;
  selectedSubject: string;
  mode?: 'line' | 'bar';
}

const FALLBACK_PALETTE = [
  'var(--subj-violet)',
  'var(--subj-indigo)',
  'var(--subj-rose)',
  'var(--subj-amber)',
  'var(--subj-orchid)',
  'var(--subj-periwinkle)',
];

export function ScoreTrendChart({
  scores,
  subjectColorMap,
  selectedSubject,
  mode = 'line',
}: ScoreTrendChartProps) {
  const [activePointId, setActivePointId] = useState<string | null>(null);

  const width = 980;
  const height = 240;
  const padLeft = 46;
  const padRight = 24;
  const padTop = 24;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const { points, seriesList, slotWidth, barWidth } = useMemo(() => {
    const count = scores.length;
    const subjectsInOrder = Array.from(new Set(scores.map((s) => s.subjectName)));
    const colorBySubject = new Map<string, string>();
    subjectsInOrder.forEach((subjName, sIdx) => {
      const mapped = subjectColorMap.get(subjName);
      colorBySubject.set(
        subjName,
        mapped
          ? resolveSubjectDisplayColor(mapped)
          : FALLBACK_PALETTE[sIdx % FALLBACK_PALETTE.length]
      );
    });

    const sw = count > 0 ? plotW / count : plotW;
    const bw = Math.min(64, Math.max(20, sw * 0.44));

    const pts = scores.map((entry, idx) => {
      const pct = computeScorePercentage(entry.marksScored, entry.maxMarks);
      const lineX =
        count <= 1 ? padLeft + plotW / 2 : padLeft + (idx / (count - 1)) * plotW;
      const barCenterX = padLeft + sw * idx + sw / 2;
      const y = padTop + plotH - (pct / 100) * plotH;
      const color = colorBySubject.get(entry.subjectName) ?? 'var(--primary-cool)';
      return { entry, pct, lineX, barCenterX, y, color, idx };
    });

    const series = subjectsInOrder.map((subjName) => ({
      subjectName: subjName,
      color: colorBySubject.get(subjName) ?? 'var(--primary-cool)',
      points: pts.filter((p) => p.entry.subjectName === subjName),
    }));

    return { points: pts, seriesList: series, slotWidth: sw, barWidth: bw };
  }, [scores, subjectColorMap, plotW, plotH]);

  if (scores.length === 0) {
    return (
      <div className="flex h-60 flex-col items-center justify-center rounded-[10px] border border-dashed border-[var(--border-strong)] p-6 text-center">
        <TrendingUp className="h-7 w-7 text-[var(--text-muted)]" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-[var(--text-main)]">
          No test scores match this filter
        </p>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          Log a mock test or exam result to visualize your score progression over time.
        </p>
      </div>
    );
  }

  const activePoint =
    points.find((p) => p.entry.id === activePointId) ?? points[points.length - 1];

  const yTicks = [0, 25, 50, 75, 100];
  const singleSeries = seriesList.length === 1 ? seriesList[0] : null;
  const overallPolyline = points
    .map((p) => `${p.lineX.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const needsHorizontalScroll = scores.length > 9;
  const baselineY = padTop + plotH;

  return (
    <div
      className="space-y-3"
      data-testid="score-trend-chart"
      data-chart-mode={mode}
    >
      <div
        className={`w-full min-w-0 ${
          needsHorizontalScroll ? 'overflow-x-auto' : 'overflow-x-auto md:overflow-visible'
        }`}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className={`block h-auto w-full select-none ${
            needsHorizontalScroll ? 'min-w-[720px]' : 'min-w-[600px] md:min-w-0'
          }`}
          role="img"
          aria-label={`${mode === 'bar' ? 'Score bar chart' : 'Score trend line chart'} for ${
            selectedSubject === 'All' ? 'all subjects' : selectedSubject
          }`}
        >
          {/* Horizontal Percentage Gridlines */}
          {yTicks.map((tick) => {
            const y = padTop + plotH - (tick / 100) * plotH;
            return (
              <g key={tick}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="var(--border-light)"
                  strokeDasharray={tick === 0 ? undefined : '4 4'}
                  strokeWidth={1}
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  className="fill-[var(--text-muted)] text-[11px]"
                  style={{ fontFamily: 'var(--font-mono)' }}
                >
                  {tick}%
                </text>
              </g>
            );
          })}

          {mode === 'line' ? (
            <>
              {/* Subtle Overall Baseline Path when viewing All Subjects */}
              {selectedSubject === 'All' && points.length > 1 && (
                <polyline
                  fill="none"
                  stroke="var(--border-strong)"
                  strokeWidth={1.5}
                  strokeDasharray="3 3"
                  points={overallPolyline}
                />
              )}

              {/* Soft Area Fill for Single Subject */}
              {singleSeries && singleSeries.points.length > 1 && (
                <polygon
                  fill={singleSeries.color}
                  fillOpacity={0.12}
                  points={`${singleSeries.points[0].lineX.toFixed(1)},${baselineY.toFixed(
                    1
                  )} ${singleSeries.points
                    .map((p) => `${p.lineX.toFixed(1)},${p.y.toFixed(1)}`)
                    .join(' ')} ${singleSeries.points[
                    singleSeries.points.length - 1
                  ].lineX.toFixed(1)},${baselineY.toFixed(1)}`}
                />
              )}

              {/* Per-Subject Polylines */}
              {seriesList.map((series) =>
                series.points.length > 1 ? (
                  <polyline
                    key={series.subjectName}
                    fill="none"
                    stroke={series.color}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    points={series.points
                      .map((p) => `${p.lineX.toFixed(1)},${p.y.toFixed(1)}`)
                      .join(' ')}
                  />
                ) : null
              )}

              {/* Interactive Data Points */}
              {points.map((pt) => {
                const isSelected = activePoint?.entry.id === pt.entry.id;
                return (
                  <g key={pt.entry.id}>
                    <circle
                      cx={pt.lineX}
                      cy={pt.y}
                      r={isSelected ? 11 : 8}
                      fill={pt.color}
                      fillOpacity={isSelected ? 0.2 : 0}
                    />
                    <circle
                      cx={pt.lineX}
                      cy={pt.y}
                      r={isSelected ? 5.5 : 4.5}
                      fill="var(--bg-surface)"
                      stroke={pt.color}
                      strokeWidth={2.5}
                      className="cursor-pointer"
                      tabIndex={0}
                      role="button"
                      aria-label={`${pt.entry.subjectName} ${pt.entry.examName}: ${pt.pct}% on ${pt.entry.testDate}`}
                      onMouseEnter={() => setActivePointId(pt.entry.id)}
                      onFocus={() => setActivePointId(pt.entry.id)}
                      onClick={() => setActivePointId(pt.entry.id)}
                    />
                  </g>
                );
              })}
            </>
          ) : (
            /* Chronological Bar Chart */
            <>
              {points.map((pt) => {
                const isSelected = activePoint?.entry.id === pt.entry.id;
                const barH = Math.max(2, baselineY - pt.y);
                const x = pt.barCenterX - barWidth / 2;
                const radius = Math.min(6, barWidth / 3, barH);
                const pathD = [
                  `M ${x.toFixed(1)} ${baselineY.toFixed(1)}`,
                  `L ${x.toFixed(1)} ${(pt.y + radius).toFixed(1)}`,
                  `Q ${x.toFixed(1)} ${pt.y.toFixed(1)} ${(x + radius).toFixed(1)} ${pt.y.toFixed(1)}`,
                  `L ${(x + barWidth - radius).toFixed(1)} ${pt.y.toFixed(1)}`,
                  `Q ${(x + barWidth).toFixed(1)} ${pt.y.toFixed(1)} ${(x + barWidth).toFixed(1)} ${(pt.y + radius).toFixed(1)}`,
                  `L ${(x + barWidth).toFixed(1)} ${baselineY.toFixed(1)}`,
                  'Z',
                ].join(' ');

                return (
                  <g key={pt.entry.id}>
                    <path
                      d={pathD}
                      fill={pt.color}
                      fillOpacity={isSelected ? 1 : 0.78}
                      stroke={isSelected ? 'var(--text-main)' : 'none'}
                      strokeWidth={isSelected ? 1.25 : 0}
                      className="cursor-pointer transition-opacity"
                      tabIndex={0}
                      role="button"
                      aria-label={`${pt.entry.subjectName} ${pt.entry.examName}: ${pt.pct}% on ${pt.entry.testDate}`}
                      onMouseEnter={() => setActivePointId(pt.entry.id)}
                      onFocus={() => setActivePointId(pt.entry.id)}
                      onClick={() => setActivePointId(pt.entry.id)}
                    />
                    {slotWidth >= 56 && (
                      <text
                        x={pt.barCenterX}
                        y={Math.max(14, pt.y - 6)}
                        textAnchor="middle"
                        className="fill-[var(--text-secondary)] text-[10px] font-semibold"
                        style={{ fontFamily: 'var(--font-mono)' }}
                      >
                        {pt.pct}%
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          )}

          {/* X-Axis Labels */}
          {points.map((pt, idx) => {
            const showLabel =
              points.length <= 7 ||
              idx === 0 ||
              idx === points.length - 1 ||
              idx % Math.ceil(points.length / 6) === 0;
            if (!showLabel) return null;
            const shortDate = pt.entry.testDate.slice(5); // MM-DD
            return (
              <text
                key={`xlabel-${pt.entry.id}`}
                x={mode === 'bar' ? pt.barCenterX : pt.lineX}
                y={height - 10}
                textAnchor="middle"
                className="fill-[var(--text-muted)] text-[11px]"
                style={{ fontFamily: 'var(--font-mono)' }}
              >
                {shortDate}
              </text>
            );
          })}
        </svg>
      </div>

      {/* Series Legend + Selected Point Readout */}
      <div className="flex flex-col gap-3 border-t border-[var(--border-light)] pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--text-secondary)]">
          {seriesList.map((series) => (
            <span key={series.subjectName} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: series.color }}
                aria-hidden="true"
              />
              <span className="font-medium text-[var(--text-main)]">
                {series.subjectName}
              </span>
              <span className="font-mono text-[var(--text-muted)]">
                ({series.points.length})
              </span>
            </span>
          ))}
        </div>

        {activePoint && (
          <div className="text-xs text-[var(--text-secondary)] sm:shrink-0 sm:text-right">
            <span className="font-semibold text-[var(--text-main)]">
              {activePoint.entry.examName}
            </span>{' '}
            <span aria-hidden="true">·</span>{' '}
            <span className="whitespace-nowrap">
              {formatExamDayDate(activePoint.entry.testDate).formattedDate}
            </span>{' '}
            <span aria-hidden="true">·</span>{' '}
            <span className="font-mono whitespace-nowrap font-bold text-[var(--primary-text)]">
              {activePoint.entry.marksScored}/{activePoint.entry.maxMarks} ({activePoint.pct}%)
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
