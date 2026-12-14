import { useEffect, useState } from 'react'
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

type DiagnosticChartPoint = {
    timestampMs: number;
    [key: string]: unknown;
};

type DiagnosticChartProps = {
    data: DiagnosticChartPoint[];
    dataKey: string;
    name: string;
    color: string;
    gradientId: string;
    height: number;
    yAxisWidth: number;
    yDomain: [number, number];
    yTicks: number[];
    unit?: string;
    yTickFormatter?: (value: number) => string;

    onResize: (width: number) => void;
    xTickMode?: "all" | "ends-and-middle";

    renderActiveDot: (args: {
        cx?: number;
        cy?: number;
        payload: DiagnosticChartPoint;
    }) => ReactNode;
};

export default function DiagnosticChart({
    data,
    dataKey,
    name,
    color,
    gradientId,
    height,
    yAxisWidth,
    yDomain,
    yTicks,
    unit,
    yTickFormatter,
    onResize,
    xTickMode = "ends-and-middle",
    renderActiveDot,
}: DiagnosticChartProps) {
    const [isMobile, setIsMobile] = useState(
        () =>
            typeof window !== "undefined" &&
            window.matchMedia("(max-width: 600px)").matches,
    );

    useEffect(() => {
        const mediaQuery = window.matchMedia("(max-width: 600px)");
        const updateIsMobile = () => setIsMobile(mediaQuery.matches);

        updateIsMobile();
        mediaQuery.addEventListener("change", updateIsMobile);

        return () => {
            mediaQuery.removeEventListener("change", updateIsMobile);
        };
    }, []);

    const chartTicks =
        data.length > 1
            ? Array.from({ length: 5 }, (_, i) => {
                const first = data[0].timestampMs;
                const last = data[data.length - 1].timestampMs;

                return first + ((last - first) * i) / 4;
            })
            : data.map((entry) => entry.timestampMs);

    return (
        <ResponsiveContainer
            width="100%"
            height={height}
            onResize={onResize}
        >
            <ComposedChart data={data} margin={{ top: 16, right: 0, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="#465a6d" strokeDasharray="3 3" />

                <XAxis
                    dataKey="timestampMs"
                    type="number"
                    scale="time"
                    domain={["dataMin", "dataMax"]}
                    ticks={chartTicks}
                    interval={0}
                    tick={({ x, y, payload, index }) => {
                        const lastIndex = chartTicks.length - 1;
                        const middleIndex = Math.floor(lastIndex / 2);

                        const shouldShowThreeTicks =
                            isMobile || xTickMode === "ends-and-middle";

                        if (
                            shouldShowThreeTicks &&
                            index !== 0 &&
                            index !== middleIndex &&
                            index !== lastIndex
                        ) {
                            return null;
                        }

                        const anchor =
                            index === 0
                                ? "start"
                                : index === lastIndex
                                    ? "end"
                                    : "middle";

                        return (
                            <text
                                x={x}
                                y={y}
                                dy={16}
                                textAnchor={anchor}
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
                    width={yAxisWidth}
                    domain={yDomain}
                    ticks={yTicks}
                    unit={unit}
                    tickFormatter={yTickFormatter}
                    tick={{ fill: "#f1f5f9", fontSize: 14, fontWeight: 600 }}
                    axisLine={{ stroke: "#526477" }}
                    tickLine={{ stroke: "#526477" }}
                />

                <defs>
                    <linearGradient
                        id={gradientId}
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                    >
                        <stop offset="0%" stopColor={color} stopOpacity={0.38} />
                        <stop offset="100%" stopColor={color} stopOpacity={0.06} />
                    </linearGradient>
                </defs>

                <Area
                    type="monotone"
                    dataKey={dataKey}
                    name={name}
                    stroke="none"
                    fill={`url(#${gradientId})`}
                    isAnimationActive={false}
                />

                <Line
                    type="monotone"
                    dataKey={dataKey}
                    name={name}
                    stroke={color}
                    strokeWidth={3}
                    dot={false}
                    activeDot={renderActiveDot}
                    isAnimationActive={false}
                />
            </ComposedChart>
        </ResponsiveContainer>
    );
}