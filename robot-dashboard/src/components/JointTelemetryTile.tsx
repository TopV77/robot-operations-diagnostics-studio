
import {
    Thermometer,
    Zap,
    Settings2,
    Activity,
} from "lucide-react";
import StatusBadge from "./StatusBadge";
import type { JointTelemetry } from "../types/telemetry";

type JointTelemetryTileProps = {
    joint: JointTelemetry;
};

export default function JointTelemetryTile({
    joint,
}: JointTelemetryTileProps) {
    const jointHealthState = String(joint.health_state ?? "NORMAL").toUpperCase();
    const isCritical = jointHealthState === "CRITICAL";
    const isWarning = jointHealthState === "WARNING" || isCritical;
    const healthMetric = String(joint.health_metric ?? "");

    const jointMetrics = [
        {
            key: "temperature",
            label: "Temperature",
            value: joint.temperature,
            unit: "°C",
            Icon: Thermometer,
        },
        {
            key: "current",
            label: "Current",
            value: joint.current,
            unit: "A",
            Icon: Zap,
        },
        {
            key: "torque",
            label: "Torque",
            value: joint.torque,
            unit: "Nm",
            Icon: Settings2,
        },
        {
            key: "vibration",
            label: "Vibration",
            value: joint.vibration,
            unit: "mm/s",
            Icon: Activity,
        },
    ].map((metric) => ({
        ...metric,
        severity:
            healthMetric === metric.key
                ? jointHealthState.toLowerCase()
                : "normal",
    }));

    return (
        <article
            className={`telemetry-joint-tile ${isCritical ? "is-critical" : isWarning ? "is-warning" : ""
                }`}
        >
            <div className="telemetry-joint-tile__heading">
                <h4>{joint.name}</h4>
                <StatusBadge status={jointHealthState} />
            </div>

            <div className="telemetry-joint-tile__metrics">
                {jointMetrics.map((metric) => {
                    const hasValue =
                        typeof metric.value === "number" &&
                        Number.isFinite(metric.value);

                    const Icon = metric.Icon;

                    return (
                        <div
                            className={`telemetry-joint-metric ${metric.severity === "critical"
                                    ? "is-critical"
                                    : metric.severity === "warning"
                                        ? "is-warning"
                                        : ""
                                }`}
                            key={metric.key}
                        >
                            <div className="telemetry-joint-metric__label">
                                <Icon size={18} strokeWidth={1.8} />
                                <span>{metric.label}</span>
                            </div>

                            <strong className="telemetry-joint-metric__value">
                                {hasValue ? metric.value.toFixed(2) : "—"}
                                {hasValue && (
                                    <span>{` ${metric.unit}`}</span>
                                )}
                            </strong>
                        </div>
                    );
                })}
            </div>
        </article>
    );
}