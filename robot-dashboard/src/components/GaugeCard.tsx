import { useId } from 'react'

interface GaugeCardProps {
    title: string
    description: string
    metricLabel?: string
    value: number | null
    unit: string
    max: number
    decimals: number
    warningAt: number
    criticalAt: number
}

export default function GaugeCard({
    title,
    description,
    metricLabel,
    value,
    unit,
    max,
    decimals,
    warningAt,
    criticalAt,
}: GaugeCardProps) {
    const status = value === null
        ? 'unavailable'
        : value >= criticalAt
            ? 'critical'
            : value >= warningAt
                ? 'warning'
                : 'normal'

    const statusLabel = status.toUpperCase()

    const safeValue = value !== null && Number.isFinite(value)
        ? Math.max(0, Math.min(value, max))
        : 0

    const progress = value !== null && max > 0
        ? (safeValue / max) * 100
        : 0

    const markerRotation = progress * 1.8

    const gradientId = `gauge-gradient-${useId().replace(/:/g, '')}`

    return (
        <article className={`metric-gauge-card metric-gauge-card--${status}`}>
            <div
                className={`metric-card-heading${metricLabel ? ' metric-card-heading--joint' : ''
                    }`}
            >
                <h3>{title}</h3>

                {!metricLabel && (
                    <span className={`metric-${status}`}>{statusLabel}</span>
                )}
            </div>

            {metricLabel && (
                <div className="metric-gauge-subheading">
                    <span>{metricLabel}</span>
                    <span className={`metric-${status}`}>{statusLabel}</span>
                </div>
            )}

            <p className="metric-gauge-description">{description}</p>

            <svg
                className="metric-gauge"
                viewBox="0 0 200 160"
                role="img"
                aria-label={
                    value === null
                        ? `${title}: data unavailable`
                        : `${title}: ${value === null ? '—' : value.toFixed(decimals)} ${unit}, scale from 0 to ${max} ${unit}`
                }
            >
                <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#56c878" />
                        <stop offset="55%" stopColor="#d4d85a" />
                        <stop offset="78%" stopColor="#f3a43b" />
                        <stop offset="100%" stopColor="#ef6868" />
                    </linearGradient>
                </defs>

                <path
                    className="metric-gauge-track"
                    d="M 20 118 A 80 80 0 0 1 180 118"
                />

                <path
                    className="metric-gauge-progress"
                    d="M 20 118 A 80 80 0 0 1 180 118"
                    pathLength="100"
                    stroke={`url(#${gradientId})`}
                    style={{ strokeDasharray: `${progress} 100` }}
                />

                <g
                    className="metric-gauge-marker-group"
                    style={{ transform: `rotate(${markerRotation}deg)` }}
                >
                    <line
                        className="metric-gauge-marker-outline"
                        x1="30"
                        y1="118"
                        x2="10"
                        y2="118"
                    />
                    <line
                        className="metric-gauge-marker"
                        x1="30"
                        y1="118"
                        x2="10"
                        y2="118"
                    />
                </g>

                <text
                    className="metric-gauge-value"
                    x="100"
                    y="100"
                    textAnchor="middle"
                >
                    {value === null ? '—' : value.toFixed(decimals)}
                </text>

                <text
                    className="metric-gauge-unit"
                    x="100"
                    y="123"
                    textAnchor="middle"
                >
                    {unit}
                </text>

                <text
                    className="metric-gauge-limit"
                    x="20"
                    y="151"
                    textAnchor="start"
                >
                    0
                </text>

                <text
                    className="metric-gauge-limit"
                    x="180"
                    y="151"
                    textAnchor="end"
                >
                    {max}
                </text>
            </svg>
        </article>
    )
}