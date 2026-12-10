import type { ReactNode } from "react";
import {
    Area,
    CartesianGrid,
    ComposedChart,
    Line,
    ResponsiveContainer,
    XAxis,
    YAxis,
} from "recharts";
import IndicatorBubble from "./IndicatorBubble";

type JointDiagnosticPoint = {
    timestampMs: number;
    value: number | null;
};

type JointDiagnosticMetric = {
    label: string;
    max: number;
    ticks: number[];
    decimals: number;
    unit: string;
    color: string;
};

type JointDiagnosticChartProps = {
    jointName: string;
    metric: JointDiagnosticMetric;
    series: JointDiagnosticPoint[];
    compact?: boolean;
    chartTicks: number[];
    chartWidth: number;
    onResize: (width: number) => void;
    controls?: ReactNode;

    loadStrip?: ReactNode;
};

export default function JointDiagnosticChart({
    jointName,
    metric,
    series,
    compact,
    chartTicks,
    chartWidth,
    onResize,
    controls,
    loadStrip,
}: JointDiagnosticChartProps) {
    const fillId = `joint-diagnostic-fill-${jointName}-${metric.label}`
        .replace(/[^a-zA-Z0-9_-]/g, "-");

    return (
        <article className="joint-history-chart">
            {compact && controls && (
                <div className="joint-history-chart__controls">
                    {controls}
                </div>
            )}
            {series.length === 0 ? (
                <p className="joint-history-chart__empty">
                    Waiting for joint telemetry…
                </p>
            ) : (
                <div className="telemetry-chart joint-history-chart__plot">
                    <ResponsiveContainer
                        width="100%"
                        height={340}
                        onResize={onResize}
                    >
                        <ComposedChart
                            data={series}
                            margin={{ top: 16, right: 2, bottom: 0 }}
                        >
                            <CartesianGrid
                                stroke="#465a6d"
                                strokeDasharray="3 3"
                                vertical
                            />

                            <XAxis
                                dataKey="timestampMs"
                                type="number"
                                scale="time"
                                domain={["dataMin", "dataMax"]}
                                ticks={chartTicks}
                                interval={0}
                                tick={({ x, y, payload, index }) => {
                                    if (index !== 0 && index !== 2 && index !== 4) {
                                        return null;
                                    }

                                    return (
                                        <text
                                            x={x}
                                            y={y}
                                            dy={16}
                                            textAnchor={
                                                index === 0
                                                    ? "start"
                                                    : index === 4
                                                        ? "end"
                                                        : "middle"
                                            }
                                            fill="#f1f5f9"
                                            fontSize={13}
                                            fontWeight={600}
                                        >
                                            {new Date(Number(payload.value)).toLocaleTimeString()}
                                        </text>
                                    );
                                }}
                                axisLine={{ stroke: "#526477" }}
                                tickLine={{ stroke: "#526477" }}
                            />

                            <YAxis
                                type="number"
                                domain={[0, metric.max]}
                                ticks={metric.ticks}
                                width={60}
                                tickFormatter={(value) =>
                                    `${Number(value).toFixed(0)} ${metric.unit}`
                                }
                                tick={{
                                    fill: "#f1f5f9",
                                    fontSize: 14,
                                    fontWeight: 600,
                                }}
                                axisLine={{ stroke: "#526477" }}
                                tickLine={{ stroke: "#526477" }}
                            />

                            <defs>
                                <linearGradient
                                    id={fillId}
                                    x1="0"
                                    y1="0"
                                    x2="0"
                                    y2="1"
                                >
                                    <stop
                                        offset="0%"
                                        stopColor={metric.color}
                                        stopOpacity={0.32}
                                    />
                                    <stop
                                        offset="100%"
                                        stopColor={metric.color}
                                        stopOpacity={0.04}
                                    />
                                </linearGradient>
                            </defs>

                            <Area
                                type="monotone"
                                dataKey="value"
                                name={metric.label}
                                stroke="none"
                                fill={`url(#${fillId})`}
                                isAnimationActive={false}
                            />

                            <Line
                                type="monotone"
                                dataKey="value"
                                name={metric.label}
                                stroke={metric.color}
                                strokeWidth={3}
                                dot={false}
                                isAnimationActive={false}
                                activeDot={({ cx, cy, payload }) => (
                                    <IndicatorBubble
                                        cx={cx}
                                        cy={cy}
                                        chartWidth={chartWidth}
                                        plotLeft={54}
                                        value={payload.value}
                                        unit={metric.unit}
                                        bubbleColor={metric.color}
                                        pointColor={metric.color}
                                        decimals={metric.decimals}
                                    />
                                )}
                            />
                        </ComposedChart>
                    </ResponsiveContainer>
                </div>
            )}

            {loadStrip && (
                <div className="joint-history-chart__load-strip">
                    {loadStrip}
                </div>
            )}
        </article>
    );
}