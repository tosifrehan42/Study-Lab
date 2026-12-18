interface ProgressDonutProps {
  percent: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  label: string;
  showCenterValue?: boolean;
  className?: string;
}

/**
 * Lightweight, accessible SVG progress donut synced to theme CSS tokens.
 */
export function ProgressDonut({
  percent,
  size = 64,
  strokeWidth = 7,
  color = 'var(--primary)',
  label,
  showCenterValue = true,
  className = '',
}: ProgressDonutProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div
      className={`relative inline-flex shrink-0 items-center justify-center ${className}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}: ${clamped}% completed, ${100 - clamped}% remaining`}
      data-testid="progress-donut"
      data-percent={clamped}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--primary-soft)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap={clamped > 0 && clamped < 100 ? 'round' : 'butt'}
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-300 ease-out"
        />
      </svg>
      {showCenterValue && (
        <span
          className="font-mono pointer-events-none absolute inset-0 flex items-center justify-center font-bold text-[var(--text-main)]"
          style={{ fontSize: size >= 72 ? 15 : size >= 60 ? 13 : 11 }}
          aria-hidden="true"
        >
          {clamped}%
        </span>
      )}
    </div>
  );
}
