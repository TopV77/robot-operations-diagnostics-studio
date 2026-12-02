interface LoadStripEntry {
    timestamp: string
    loadMode: string
}

interface LoadStripProps {
    chartData: LoadStripEntry[]
}

export default function LoadStrip({ chartData }: LoadStripProps) {
    return (
        <div className="load-strip-row">
            <span className="load-strip-label">Load</span>

            <div className="load-strip" aria-label="Load mode over time">
                {chartData.map((entry, index) => (
                    <div
                        key={`${entry.timestamp}-${index}`}
                        className={`load-strip-segment load-${entry.loadMode.toLowerCase()}`}
                        title={`${entry.loadMode} · ${new Date(entry.timestamp).toLocaleTimeString()}`}
                    />
                ))}
            </div>
        </div>
    )
}