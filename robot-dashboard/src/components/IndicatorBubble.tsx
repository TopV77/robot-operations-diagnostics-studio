type IndicatorBubbleProps = {
    cx?: number
    cy?: number
    minY?: number
    chartWidth: number
    plotLeft?: number
    value: unknown
    unit: string
    bubbleColor: string
    pointColor: string
    decimals?: number
}

export default function IndicatorBubble({
    cx,
    cy,
    minY,
    chartWidth,
    plotLeft = 65,
    value,
    unit,
    bubbleColor,
    pointColor,
    decimals = 1,
}: IndicatorBubbleProps) {
    if (cx == null || cy == null) return null

    const formattedValue = Number(value).toFixed(decimals)
    const label = `${formattedValue} ${unit}`
    const width = Math.max(68, label.length * 8 + 24)
    const height = 34
    const plotRight = chartWidth - 5

    const x = Math.max(
        plotLeft,
        Math.min(cx - width / 2, plotRight - width)
    )

    const pointerBaseX = Math.max(
        x + 18,
        Math.min(cx, x + width - 18)
    )

    const bubbleY = cy - height - 16
    const y = minY == null ? bubbleY : Math.max(minY, bubbleY)

    const pointerBaseY = y + height
    const dx = cx - pointerBaseX
    const dy = cy - pointerBaseY
    const distance = Math.hypot(dx, dy)
    const pointerGap = 10

    const pointerTipX =
        distance > 0 ? cx - (dx / distance) * pointerGap : cx
    const pointerTipY =
        distance > 0 ? cy - (dy / distance) * pointerGap : cy

    return (
        <g pointerEvents="none">
            <circle
                cx={cx}
                cy={cy}
                r={6}
                fill="#f8fafc"
                stroke={pointColor}
                strokeWidth={3}
            />
            <path
                d={`
          M ${x + 10} ${y}
          H ${x + width - 10}
          Q ${x + width} ${y} ${x + width} ${y + 10}
          V ${y + height - 10}
          Q ${x + width} ${y + height} ${x + width - 10} ${y + height}
          H ${pointerBaseX + 6}
          L ${pointerTipX} ${pointerTipY}
          L ${pointerBaseX - 6} ${y + height}
          H ${x + 10}
          Q ${x} ${y + height} ${x} ${y + height - 10}
          V ${y + 10}
          Q ${x} ${y} ${x + 10} ${y}
          Z
        `}
                fill="#182633"
                stroke={bubbleColor}
                strokeWidth={2}
                strokeLinejoin="round"
            />

            <text
                x={x + width / 2}
                y={y + 23}
                textAnchor="middle"
                fill="#f8fafc"
                fontSize={16}
                fontWeight={600}
            >
                {label}
            </text>
        </g>
    )
}