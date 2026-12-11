type BadgeStatus = 'idle' | 'normal' | 'heavy' | 'ok' | 'warning' | 'critical' | 'unknown'

interface StatusBadgeProps {
    status: string
}

export default function StatusBadge({ status }: StatusBadgeProps) {
    const normalizedStatus = status.toLowerCase()

    const supportedStatus: BadgeStatus =
        normalizedStatus === 'idle' ||
            normalizedStatus === 'normal' ||
            normalizedStatus === 'heavy' ||
            normalizedStatus === 'ok' ||
            normalizedStatus === 'warning' ||
            normalizedStatus === 'critical'
            ? normalizedStatus
            : 'unknown'

    return (
        <span className={`status-badge status-badge--${supportedStatus}`}>
            {supportedStatus.toUpperCase()}
        </span>
    )
}