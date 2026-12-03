import type { JointTelemetry } from "../types/telemetry";

type JointTelemetryTileProps = {
    joint: JointTelemetry;
};

export default function JointTelemetryTile({
    joint,
}: JointTelemetryTileProps) {
    const jointHealthState = String(joint.health_state ?? "NORMAL").toUpperCase();
    const isCritical = jointHealthState === "CRITICAL";
    const isWarning = isCritical || jointHealthState === "WARNING";
    const healthMetric = String(joint.health_metric ?? "");

    const jointMetrics = [
        {
            key: "temperature",
            label: "Temperature",
            value: joint.temperature,
            unit: "°C",
        },
        {
            key: "current",
            label: "Current",
            value: joint.current,
            unit: "A",
        },
        {
            key: "torque",
            label: "Torque",
            value: joint.torque,
            unit: "Nm",
        },
        {
            key: "vibration",
            label: "Vibration",
            value: joint.vibration,
            unit: "mm/s",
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
                <span
                    className={
                        isCritical
                            ? "is-critical"
                            : isWarning
                                ? "is-warning"
                                : "is-normal"
                    }
                >
                    {isCritical ? "CRITICAL" : isWarning ? "WARNING" : "NORMAL"}
                </span>
            </div>

            <div className="telemetry-joint-tile__metrics">
                {jointMetrics.map((metric) => {
                    const hasValue =
                        typeof metric.value === "number" &&
                        Number.isFinite(metric.value);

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
                            <span className="telemetry-joint-metric__label">
                                {metric.label}
                            </span>

                            <strong className="telemetry-joint-metric__value">
                                {hasValue ? metric.value.toFixed(2) : "—"}
                                {hasValue && <span>{` ${metric.unit}`}</span>}
                            </strong>
                        </div>
                    );
                })}
            </div>
        </article>
    );
}