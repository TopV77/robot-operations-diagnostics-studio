type BadgeStatus = 'idle' | 'normal' | 'heavy' | 'ok' | 'warning' | 'critical'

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
            : 'normal'

    return (
        <span className={`status-badge status-badge--${supportedStatus}`}>
            {supportedStatus.toUpperCase()}
        </span>
    )
}