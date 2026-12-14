
interface LoadStripEntry {
    timestamp: string
    loadMode: string
}

interface LoadStripProps {
    chartData: LoadStripEntry[]
    yAxisWidth?: number
}

export default function LoadStrip({
    chartData,
    yAxisWidth = 43,
}: LoadStripProps) {
    if (chartData.length === 0) return null

    const timestamps = chartData.map((entry) =>
        new Date(entry.timestamp).getTime()
    )

    const first = timestamps[0]
    const last = timestamps[timestamps.length - 1]

    const boundaries = [
        first,
        ...timestamps.slice(0, -1).map((timestamp, index) =>
            (timestamp + timestamps[index + 1]) / 2
        ),
        last,
    ]

    const widths = chartData.map((_, index) => {
        if (chartData.length === 1 || last === first) {
            return 100 / chartData.length
        }

        return (
            ((boundaries[index + 1] - boundaries[index]) /
                (last - first)) * 100
        )
    })

    const finalWidth =
        100 - widths.slice(0, -1).reduce((sum, width) => sum + width, 0)

    return (
        <div className="load-strip-row">
            <span
                className="load-strip-label"
                style={{ flexBasis: yAxisWidth }}
            >
                Load
            </span>

            <div className="load-strip" aria-label="Load mode over time">
                <div className="load-strip__segments">
                    {chartData.map((entry, index) => {
                        const isFirst = index === 0
                        const isLast = index === chartData.length - 1

                        return (
                            <div
                                key={`${entry.timestamp}-${index}`}
                                className={`load-strip-segment load-${entry.loadMode.toLowerCase()}`}
                                style={{
                                    flex: `0 0 ${isLast ? finalWidth : widths[index]}%`,
                                    minWidth: 0,
                                    borderTopLeftRadius: isFirst ? '2.5px' : 0,
                                    borderBottomLeftRadius: isFirst ? '2.5px' : 0,
                                    borderTopRightRadius: isLast ? '2.5px' : 0,
                                    borderBottomRightRadius: isLast ? '2.5px' : 0,
                                }}
                                title={`${entry.loadMode} · ${new Date(entry.timestamp).toLocaleTimeString()}`}
                            />
                        )
                    })}
                </div>
            </div>
        </div>
    )
}