import { Fragment } from 'react'
import { useEffect, useRef, useState } from 'react'
import * as ROSLIB from 'roslib'
import { ros, robotEnableService, servoEnableService } from './ros'
import { Area, ComposedChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer } from 'recharts'
import { CircleAlert, TriangleAlert, CircleCheck } from "lucide-react"
import './App.css'

interface Telemetry {
  temperature: number
  motorCurrent: number
  vibration: number
  state: string
  servoState: 'ON' | 'OFF'
}

interface TelemetryHistoryEntry {
  timestamp: string
  temperature: number
  motorCurrent: number
  vibration: number
  loadMode: string
}


interface Diagnostics {
  status: string
  faults: string[]
}

interface DiagnosticHistoryEntry {
  timestamp: string
  event: string
  status: string
  faultDuration: number | null
}

function App() {
  const [telemetry, setTelemetry] = useState<Telemetry>({
    temperature: 42.0,
    motorCurrent: 3.2,
    vibration: 0.15,
    state: 'RUNNING',
    servoState: 'ON'
  })

  const [lastTelemetryUpdate, setLastTelemetryUpdate] = useState<Date | null>(null)

  const [telemetryIsStale, setTelemetryIsStale] = useState(false)

  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryHistoryEntry[]>([])

  const [diagnostics, setDiagnostics] = useState<Diagnostics>({
    status: 'WAITING',
    faults: [],
  })

  const [activePage, setActivePage] = useState('Overview')

  const [diagnosticHistory, setDiagnosticHistory] = useState<DiagnosticHistoryEntry[]>([])

  const chartWindowEnd = telemetryHistory.length
    ? new Date(telemetryHistory[telemetryHistory.length - 1].timestamp).getTime()
    : 0

  const chartData = telemetryHistory
    .filter((entry) => {
      const timestamp = new Date(entry.timestamp).getTime()
      return chartWindowEnd - timestamp <= 100 * 1000
    })
    .map((entry) => ({
      ...entry,
      timestampMs: new Date(entry.timestamp).getTime(),
    }))

  const [temperatureChartWidth, setTemperatureChartWidth] = useState(0)
  const [currentChartWidth, setCurrentChartWidth] = useState(0)
  const [vibrationChartWidth, setVibrationChartWidth] = useState(0)

  const activeFaults = useRef<Map<string, string>>(new Map())

  useEffect(() => {
    const telemetryTopic = new ROSLIB.Topic({
      ros,
      name: '/robot/telemetry',
      messageType: 'std_msgs/msg/String',
    })

    telemetryTopic.subscribe((message) => {
      const rosMessage = message as { data: string }
      const data = JSON.parse(rosMessage.data)

      setTelemetry({
        temperature: data.temperature,
        motorCurrent: data.motor_current,
        vibration: data.vibration,
        state: data.state,
        servoState: data.servo_state,
      })

      setLastTelemetryUpdate(new Date())

      const now = new Date()

      setTelemetryHistory((history) => [
        ...history.filter(
          (entry) => now.getTime() - new Date(entry.timestamp).getTime() < 20 * 60 * 1000),
        {
          timestamp: now.toISOString(),
          temperature: data.temperature,
          motorCurrent: data.motor_current,
          vibration: data.vibration,
          loadMode: data.load_mode,
        },
      ])
    })

    const diagnosticsTopic = new ROSLIB.Topic({
      ros,
      name: '/robot/diagnostics',
      messageType: 'std_msgs/msg/String',
    })

    diagnosticsTopic.subscribe((message) => {
      const rosMessage = message as { data: string }
      const data = JSON.parse(rosMessage.data)

      setDiagnostics({
        status: data.status,
        faults: data.faults,
      })

      const now = new Date()
      const currentFaults = new Set<string>(data.faults)
      const previousFaults = activeFaults.current

      currentFaults.forEach((fault) => {
        if (!previousFaults.has(fault)) {
          previousFaults.set(fault, now.toISOString())

          setDiagnosticHistory((history) => [
            ...history,
            {
              timestamp: now.toISOString(),
              event: `${fault} appeared`,
              status: data.status,
              faultDuration: null,
            },
          ])
        }
      })

      previousFaults.forEach((startedAt, fault) => {
        if (!currentFaults.has(fault)) {
          const durationMs = now.getTime() - new Date(startedAt).getTime()

          setDiagnosticHistory((history) => [
            ...history,
            {
              timestamp: now.toISOString(),
              event: `${fault} cleared`,
              status: data.status,
              faultDuration: durationMs,
            },
          ])

          previousFaults.delete(fault)
        }
      })
    })

    return () => {
      telemetryTopic.unsubscribe()
      diagnosticsTopic.unsubscribe()
    }
  }, [])

  useEffect(() => {
    if (lastTelemetryUpdate === null) {
      setTelemetryIsStale(true)
      return
    }

    setTelemetryIsStale(false)

    const timer = setTimeout(() => {
      setTelemetryIsStale(true)
    }, 5000)

    return () => clearTimeout(timer)
  }, [lastTelemetryUpdate])


  const startRobot = () => {
    robotEnableService.callService(
      { data: true },
      (response) => {
        const result = response as { success: boolean; message: string }

        if (!result.success) {
          console.error('Could not start robot:', result.message)
        }
      },
      (error) => {
        console.error('Start robot service error:', error)
      }
    )
  }

  const stopRobot = () => {
    robotEnableService.callService(
      { data: false },
      (response) => {
        const result = response as { success: boolean; message: string }

        if (!result.success) {
          console.error('Could not stop robot:', result.message)
        }
      },
      (error) => {
        console.error('Stop robot service error:', error)
      }
    )
  }

  const enableServo = () => {
    servoEnableService.callService(
      { data: true },
      (response) => {
        const result = response as { success: boolean; message: string }

        if (!result.success) {
          console.error('Could not enable servo:', result.message)
        }
      },
      (error) => {
        console.error('Enable servo service error:', error)
      }
    )
  }

  const disableServo = () => {
    servoEnableService.callService(
      { data: false },
      (response) => {
        const result = response as { success: boolean; message: string }

        if (!result.success) {
          console.error('Could not disable servo:', result.message)
        }
      },
      (error) => {
        console.error('Disable servo service error:', error)
      }
    )
  }

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <h2>ROBOTICS</h2>
        <nav>
          {['Overview', 'Diagnostics', 'Telemetry', 'Settings'].map((page) => (
            <button
              key={page}
              className={activePage === page ? 'active' : ''}
              onClick={() => setActivePage(page)}
            >
              {page}
            </button>
          ))}
        </nav>
      </aside>

      <main className="main-content">
        <header>
          <div>
            <h1>Robot Operations</h1>
            <p>Monitoring and diagnostics platform</p>
          </div>
          <span>ROBOT 01</span>
        </header>

        {activePage === 'Overview' && (
          <section className="page-panel">
            <h2>System Overview</h2>

            <div className="robot-status">
              <span className="status-indicator"></span>
              Robot status: {telemetry.state}
              <span className={`diagnostic-badge ${diagnostics.status.toLowerCase()}`}>
                {diagnostics.status}
              </span>
            </div>

            <div className="connection-status">
              Telemetry: {telemetryIsStale ? 'Stale' : 'Live'}
            </div>

            <div className="servo-status">
              Servo drives: {telemetry.servoState}
            </div>

            <div className="robot-controls">
              <button
                onClick={startRobot}
                disabled={telemetry.servoState === 'OFF'}
              >
                Start Robot
              </button>

              <button onClick={stopRobot}>
                Stop Robot
              </button>

              <button onClick={enableServo}>
                Servo ON
              </button>

              <button onClick={disableServo}>
                Servo OFF
              </button>
            </div>

            <div className="telemetry-grid">
              <div className="telemetry-card">
                <p>Temperature</p>
                <h3>{telemetry.temperature.toFixed(1)} <span>°C</span></h3>
                <small>Motor temperature</small>
              </div>

              <div className="telemetry-card">
                <p>Motor Current</p>
                <h3>{telemetry.motorCurrent.toFixed(1)} <span>A</span></h3>
                <small>Current consumption</small>
              </div>

              <div className="telemetry-card">
                <p>Vibration</p>
                <h3>{telemetry.vibration.toFixed(2)} <span>mm/s</span></h3>                <small>Motor vibration</small>
              </div>
            </div>

            <div className="telemetry-card diagnostics-card">
              <p>Diagnostics</p>
              <h3>
                <span className={`diagnostic-badge ${diagnostics.status.toLowerCase()}`}>
                  {diagnostics.status}
                </span>
              </h3>
              {diagnostics.faults.length === 0 ? (
                <small>No active faults</small>
              ) : (
                <>
                  <small>Active faults: {diagnostics.faults.length}</small>
                  <ul>
                    {diagnostics.faults.map((fault) => (
                      <li key={fault}>{fault}</li>
                    ))}
                  </ul>
                </>
              )}
            </div>

            <button
              onClick={() => setTelemetry({
                temperature: 52.0,
                motorCurrent: 3.7,
                vibration: 0.22,
                state: 'RUNNING',
                servoState: 'ON'
              })}
            >
              Simulate warning
            </button>

            <button
              onClick={() => setTelemetry({
                temperature: 58.0,
                motorCurrent: 4.7,
                vibration: 0.38,
                state: 'RUNNING',
                servoState: 'ON'
              })}>
              Simulate critical
            </button>
          </section>
        )}

        {activePage === 'Diagnostics' && (
          <section className="page-panel">
            <h2>Diagnostics</h2>

            <div className="load-legend" aria-label="Load mode legend">
              <strong>Load:</strong>
              <span className="load-legend-item">
                <span className="load-legend-swatch load-idle" />
                Idle
              </span>
              <span className="load-legend-item">
                <span className="load-legend-swatch load-normal" />
                Normal
              </span>
              <span className="load-legend-item">
                <span className="load-legend-swatch load-heavy" />
                Heavy
              </span>
            </div>

            <section>
              <h3>Temperature</h3>

              <div className="diagnostic-chart-with-load">
                <ResponsiveContainer
                  width="100%"
                  height={260}
                  onResize={(width) => setTemperatureChartWidth(width)}
                >
                  <ComposedChart data={chartData}>
                    <CartesianGrid stroke="#465a6d" strokeDasharray="3 3" />
                    <XAxis
                      dataKey="timestampMs"
                      type="number"
                      scale="time"
                      domain={['dataMin', 'dataMax']}
                      ticks={
                        chartData.length > 1
                          ? Array.from({ length: 5 }, (_, i) => {
                            const first = chartData[0].timestampMs
                            const last = chartData[chartData.length - 1].timestampMs
                            return first + ((last - first) * i) / 4
                          })
                          : chartData.map((entry) => entry.timestampMs)
                      }
                      tick={({ x, y, payload, index }) => {
                        const lastIndex = 4
                        const anchor =
                          index === 0 ? 'start' : index === lastIndex ? 'end' : 'middle'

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
                        )
                      }} interval={0}
                      axisLine={{ stroke: "#526477" }}
                      tickLine={{ stroke: "#526477" }}
                    />

                    <YAxis
                      width={60}
                      unit=" °C"
                      domain={[0, 100]}
                      ticks={[0, 20, 40, 60, 80, 100]}
                      tick={{ fill: "#f1f5f9", fontSize: 14, fontWeight: 600 }}
                      axisLine={{ stroke: "#526477" }}
                      tickLine={{ stroke: "#526477" }}
                    />

                    <defs>
                      <linearGradient id="temperatureFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#ff765e" stopOpacity={0.38} />
                        <stop offset="100%" stopColor="#ff765e" stopOpacity={0.06} />
                      </linearGradient>
                    </defs>

                    <Area
                      type="monotone"
                      dataKey="temperature"
                      name="Temperature"
                      stroke="none"
                      fill="url(#temperatureFill)"
                      isAnimationActive={false}
                    />

                    <Line
                      type="monotone"
                      dataKey="temperature"
                      name="Temperature"
                      stroke="#ff765e"
                      strokeWidth={3}
                      dot={false}
                      activeDot={({ cx, cy, payload }) => {
                        if (cx == null || cy == null) return null

                        const value = Number(payload.temperature).toFixed(1)
                        const width = 78
                        const height = 34
                        const plotLeft = 65
                        const plotRight = temperatureChartWidth - 5

                        const x = Math.max(
                          plotLeft,
                          Math.min(cx - width / 2, plotRight - width)
                        )

                        const pointerBaseX = Math.max(
                          x + 18,
                          Math.min(cx, x + width - 18)
                        )

                        const y = cy - height - 16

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
                              stroke="#a34f59"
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
                              {value} °C
                            </text>

                            <circle
                              cx={cx}
                              cy={cy}
                              r={6}
                              fill="#f8fafc"
                              stroke="#ff765e"
                              strokeWidth={3}
                            />
                          </g>
                        )
                      }}
                      isAnimationActive={false}
                    />
                  </ComposedChart>
                </ResponsiveContainer>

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
              </div>
            </section>

            <div className="diagnostic-small-charts">
              <section>
                <h3>Motor current</h3>

                <div className="diagnostic-chart-with-load">
                  <ResponsiveContainer
                    width="100%"
                    height={180}
                    onResize={(width) => setCurrentChartWidth(width)}
                  >
                    <ComposedChart data={chartData}>
                      <CartesianGrid stroke="#465a6d" strokeDasharray="3 3" />

                      <XAxis
                        dataKey="timestampMs"
                        type="number"
                        scale="time"
                        domain={["dataMin", "dataMax"]}
                        ticks={
                          chartData.length > 1
                            ? Array.from({ length: 5 }, (_, i) => {
                              const first = chartData[0].timestampMs
                              const last = chartData[chartData.length - 1].timestampMs
                              return first + ((last - first) * i) / 4
                            })
                            : chartData.map((entry) => entry.timestampMs)
                        }
                        tick={({ x, y, payload, index }) => {
                          if (index !== 0 && index !== 2 && index !== 4) return null

                          const anchor = index === 0 ? "start" : index === 4 ? "end" : "middle"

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
                          )
                        }}
                        interval={0}
                        axisLine={{ stroke: "#526477" }}
                        tickLine={{ stroke: "#526477" }}
                      />

                      <YAxis
                        width={60}
                        domain={[0, 14]}
                        ticks={[0, 2, 4, 6, 8, 10, 12, 14]}
                        unit=" A"
                        tick={{ fill: "#f1f5f9", fontSize: 14, fontWeight: 600 }}
                        axisLine={{ stroke: "#526477" }}
                        tickLine={{ stroke: "#526477" }}
                      />

                      <defs>
                        <linearGradient id="currentFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#457b9d" stopOpacity={0.38} />
                          <stop offset="100%" stopColor="#457b9d" stopOpacity={0.06} />
                        </linearGradient>
                      </defs>

                      <Area
                        type="monotone"
                        dataKey="motorCurrent"
                        name="Motor current"
                        stroke="none"
                        fill="url(#currentFill)"
                        isAnimationActive={false}
                      />

                      <Line
                        type="monotone"
                        dataKey="motorCurrent"
                        name="Motor current"
                        stroke="#457b9d"
                        strokeWidth={3}
                        dot={false}
                        activeDot={({ cx, cy, payload }) => {
                          if (cx == null || cy == null) return null

                          const value = Number(payload.motorCurrent).toFixed(1)
                          const width = 78
                          const height = 34
                          const plotLeft = 65
                          const plotRight = currentChartWidth - 5

                          const x = Math.max(
                            plotLeft,
                            Math.min(cx - width / 2, plotRight - width)
                          )

                          const pointerBaseX = Math.max(
                            x + 18,
                            Math.min(cx, x + width - 18)
                          )

                          const y = cy - height - 16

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
                                stroke="#457b9d"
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
                                {value} A
                              </text>

                              <circle
                                cx={cx}
                                cy={cy}
                                r={6}
                                fill="#f8fafc"
                                stroke="#457b9d"
                                strokeWidth={3}
                              />
                            </g>
                          )
                        }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>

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
                </div>
              </section>

              <section>
                <h3>Vibration</h3>

                <div className="diagnostic-chart-with-load">
                  <ResponsiveContainer
                    width="100%"
                    height={180}
                    onResize={(width) => setVibrationChartWidth(width)}
                  >
                    <ComposedChart data={chartData}>
                      <CartesianGrid stroke="#465a6d" strokeDasharray="3 3" />

                      <XAxis
                        dataKey="timestampMs"
                        type="number"
                        scale="time"
                        domain={["dataMin", "dataMax"]}
                        ticks={
                          chartData.length > 1
                            ? Array.from({ length: 5 }, (_, i) => {
                              const first = chartData[0].timestampMs
                              const last = chartData[chartData.length - 1].timestampMs
                              return first + ((last - first) * i) / 4
                            })
                            : chartData.map((entry) => entry.timestampMs)
                        }
                        tick={({ x, y, payload, index }) => {
                          if (index !== 0 && index !== 2 && index !== 4) return null

                          const anchor = index === 0 ? "start" : index === 4 ? "end" : "middle"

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
                          )
                        }}
                        interval={0}
                        axisLine={{ stroke: "#526477" }}
                        tickLine={{ stroke: "#526477" }}
                      />

                      <YAxis
                        width={61}
                        domain={[0, 5]}
                        ticks={[0, 1, 3, 5]}
                        tickFormatter={(value) => `${value} mm/s`}
                        tick={{ fill: "#f1f5f9", fontSize: 14, fontWeight: 600 }}
                        axisLine={{ stroke: "#526477" }}
                        tickLine={{ stroke: "#526477" }}
                      />

                      <defs>
                        <linearGradient id="vibrationFill" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#6a994e" stopOpacity={0.38} />
                          <stop offset="100%" stopColor="#6a994e" stopOpacity={0.06} />
                        </linearGradient>
                      </defs>

                      <Area
                        type="monotone"
                        dataKey="vibration"
                        name="Vibration"
                        stroke="none"
                        fill="url(#vibrationFill)"
                        isAnimationActive={false}
                      />

                      <Line
                        type="monotone"
                        dataKey="vibration"
                        name="Vibration"
                        stroke="#6a994e"
                        strokeWidth={3}
                        dot={false}
                        activeDot={({ cx, cy, payload }) => {
                          if (cx == null || cy == null) return null

                          const value = Number(payload.vibration).toFixed(1)
                          const width = 78
                          const height = 34
                          const plotLeft = 65
                          const plotRight = vibrationChartWidth - 5

                          const x = Math.max(
                            plotLeft,
                            Math.min(cx - width / 2, plotRight - width)
                          )

                          const pointerBaseX = Math.max(
                            x + 18,
                            Math.min(cx, x + width - 18)
                          )

                          const y = cy - height - 16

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
                                stroke="#6a994e"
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
                                {value} mm/s
                              </text>

                              <circle
                                cx={cx}
                                cy={cy}
                                r={6}
                                fill="#f8fafc"
                                stroke="#6a994e"
                                strokeWidth={3}
                              />
                            </g>
                          )
                        }}
                        isAnimationActive={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>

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
                </div>
              </section>
            </div>

            <h3>Fault history</h3>

            {diagnosticHistory.length === 0 ? (
              <p>Waiting for diagnostic updates from ROS...</p>
            ) : (
              <table className="fault-history-table">                <thead>
                <tr>
                  <th>Time</th>
                  <th>Event</th>
                  <th>Status</th>
                  <th>Fault duration</th>
                </tr>
              </thead>

                <tbody>
                  {diagnosticHistory.map((entry, index) => {
                    const entryDate = new Date(entry.timestamp).toLocaleDateString()
                    const previousDate =
                      index > 0
                        ? new Date(
                          diagnosticHistory[index - 1].timestamp
                        ).toLocaleDateString()
                        : null

                    return (
                      <Fragment key={`fault-${index}`}>
                        {entryDate !== previousDate && (
                          <tr>
                            <th colSpan={4}>{entryDate}</th>
                          </tr>
                        )}

                        <tr>
                          <td>{new Date(entry.timestamp).toLocaleTimeString()}</td>
                          <td>{entry.event}</td>
                          <td>
                            <span className={`fault-status ${entry.status.toLowerCase()}`}>
                              {entry.status === 'WARNING' && (
                                <span className="fault-status-icon">
                                  <TriangleAlert size={18} strokeWidth={2.2} />
                                </span>
                              )}
                              {entry.status === 'CRITICAL' && (
                                <span className="fault-status-icon">
                                  <CircleAlert size={18} strokeWidth={2.2} />
                                </span>
                              )}
                              {entry.status === 'OK' && (
                                <span className="fault-status-icon">
                                  <CircleCheck size={18} strokeWidth={2.2} />
                                </span>
                              )}
                              {entry.status}
                            </span>
                          </td>                          <td>
                            {entry.faultDuration === null
                              ? '—'
                              : `${Math.floor(entry.faultDuration / 60000)} min ${Math.floor(
                                (entry.faultDuration % 60000) / 1000
                              )} sec`}
                          </td>
                        </tr>
                      </Fragment>
                    )
                  })}
                </tbody>
              </table>
            )}
          </section>
        )}

        {activePage === 'Telemetry' && (
          <section className="page-panel">
            <h2>Telemetry</h2>

            <p>
              Last update:{' '}
              {lastTelemetryUpdate
                ? lastTelemetryUpdate.toLocaleTimeString()
                : 'Waiting for telemetry'}
            </p>

            {telemetryIsStale && (
              <p role="alert">
                Telemetry is stale - no update received in the last 5 seconds.
              </p>
            )}

            {telemetry ? (
              <div className="telemetry-grid">
                <article>
                  <h3>Temperature</h3>
                  <p>{telemetry.temperature.toFixed(1)} °C</p>
                </article>

                <article>
                  <h3>Motor current</h3>
                  <p>{telemetry.motorCurrent.toFixed(2)} A</p>
                </article>

                <article>
                  <h3>Vibration</h3>
                  <p>{telemetry.vibration.toFixed(3)} mm/s</p>
                </article>

                <article>
                  <h3>Robot state</h3>
                  <p>{telemetry.state}</p>
                </article>

                <article>
                  <h3>Servo state</h3>
                  <p>{telemetry.servoState}</p>
                </article>
              </div>
            ) : (
              <p>Waiting for telemetry from ROS...</p>
            )}
          </section>
        )
        }

        {
          activePage === 'Settings' && (
            <section className="page-panel">
              <h2>Settings</h2>
              <p>Robot and diagnostic settings will go here.</p>
            </section>
          )
        }
      </main >
    </div >
  )
}

export default App