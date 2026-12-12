
import {
    CircleCheck,
    TriangleAlert,
    CircleAlert,
} from "lucide-react";

type BadgeStatus =
    | "idle"
    | "normal"
    | "heavy"
    | "ok"
    | "warning"
    | "critical"
    | "unknown";

interface StatusBadgeProps {
    status: string;
    label?: string;
}

export default function StatusBadge({
    status,
    label,
}: StatusBadgeProps) {
    const normalizedStatus = status.toLowerCase();

    const supportedStatus: BadgeStatus =
        normalizedStatus === "idle" ||
            normalizedStatus === "normal" ||
            normalizedStatus === "heavy" ||
            normalizedStatus === "ok" ||
            normalizedStatus === "warning" ||
            normalizedStatus === "critical"
            ? normalizedStatus
            : "unknown";

    const Icon =
        supportedStatus === "normal" || supportedStatus === "ok"
            ? CircleCheck
            : supportedStatus === "warning"
                ? TriangleAlert
                : supportedStatus === "critical"
                    ? CircleAlert
                    : null;

    return (
        <span className={`status-badge status-badge--${supportedStatus}`}>
            {Icon && <Icon size={18} strokeWidth={2.2} />}
            {label ?? supportedStatus.toUpperCase()}
        </span>
    );
}