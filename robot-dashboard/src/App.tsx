import { Fragment } from 'react'
import { useEffect, useRef, useState } from 'react'
import * as ROSLIB from 'roslib'
import { ros, robotEnableService, servoEnableService } from './ros'
import { Area, ComposedChart, Line, XAxis, YAxis, CartesianGrid, ResponsiveContainer, ReferenceLine, Tooltip } from 'recharts'
import { CircleAlert, TriangleAlert, CircleCheck } from "lucide-react"
import './App.css'

interface JointTelemetry {
  name: string
  state: string
  load: number
  temperature: number
  current: number
  torque: number
  vibration: number
}

interface Telemetry {
  temperature: number
  robotPowerW: number
  vibration: number
  state: string
  servoState: 'ON' | 'OFF'
  loadMode: string
  joints: JointTelemetry[]
}

interface TelemetryHistoryEntry {
  timestamp: string
  temperature: number
  robotPowerW: number
  vibration: number
  loadMode: string
  joints: JointTelemetry[]
}


type JointHistoryMetric = 'temperature' | 'current' | 'torque'

interface JointHistorySelection {
  jointIndex: number
  metric: JointHistoryMetric
}

type JointHistoryMetricConfig = {
  label: string
  unit: string
  color: string
  max: number
  ticks: number[]
  decimals: number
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

interface AlertThresholds {
  temperature: number
  robotPowerW: number
  vibration: number
}

interface DemoThresholdStatus {
  demo_only: boolean
  active: boolean
  thresholds: AlertThresholds
  baseline: AlertThresholds
  seconds_remaining: number
}

const DEFAULT_ALERT_THRESHOLDS: AlertThresholds = {
  temperature: 70,
  robotPowerW: 400,
  vibration: 0.3,
}

interface GaugeCardProps {
  title: string
  description: string
  metricLabel?: string
  value: number
  unit: string
  max: number
  decimals: number
  warningAt: number
  criticalAt: number
}

function GaugeCard({
  title,
  description,
  metricLabel,
  value,
  unit,
  max,
  decimals,
  warningAt,
  criticalAt
}: GaugeCardProps) {
  const status =
    value >= criticalAt ? 'critical' :
      value >= warningAt ? 'warning' :
        'normal'

  const statusLabel = status.toUpperCase()
  const safeValue = Number.isFinite(value)
    ? Math.max(0, Math.min(value, max))
    : 0

  const progress = (safeValue / max) * 100
  const markerRotation = progress * 1.8
  const gradientId = `gauge-gradient-${title
    .toLowerCase()
    .replace(/\s+/g, '-')}`

  return (
    <article className={`metric-gauge-card metric-gauge-card--${status}`}>
      <div className={`metric-card-heading${metricLabel ? ' metric-card-heading--joint' : ''}`}>
        <h3>{title}</h3>
        {!metricLabel && (
          <span className={`metric-${status}`}>{statusLabel}</span>
        )}
      </div>

      {metricLabel && (
        <div className="metric-gauge-subheading">
          <span>{metricLabel}</span>
          <span className={`metric-${status}`}>{statusLabel}</span>
        </div>
      )}
      <p className="metric-gauge-description">{description}</p>

      <svg
        className="metric-gauge"
        viewBox="0 0 200 160"
        role="img"
        aria-label={`${title}: ${value.toFixed(decimals)} ${unit}, scale from 0 to ${max} ${unit}`}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#56c878" />
            <stop offset="55%" stopColor="#d4d85a" />
            <stop offset="78%" stopColor="#f3a43b" />
            <stop offset="100%" stopColor="#ef6868" />
          </linearGradient>
        </defs>

        <path
          className="metric-gauge-track"
          d="M 20 118 A 80 80 0 0 1 180 118"
        />

        <path
          className="metric-gauge-progress"
          d="M 20 118 A 80 80 0 0 1 180 118"
          pathLength="100"
          stroke={`url(#${gradientId})`}
          style={{ strokeDasharray: `${progress} 100` }}
        />

        <g
          className="metric-gauge-marker-group"
          style={{ transform: `rotate(${markerRotation}deg)` }}
        >
          <line
            className="metric-gauge-marker-outline"
            x1="30"
            y1="118"
            x2="10"
            y2="118"
          />
          <line
            className="metric-gauge-marker"
            x1="30"
            y1="118"
            x2="10"
            y2="118"
          />
        </g>

        <text
          className="metric-gauge-value"
          x="100"
          y="100"
          textAnchor="middle"
        >
          {value.toFixed(decimals)}
        </text>

        <text
          className="metric-gauge-unit"
          x="100"
          y="123"
          textAnchor="middle"
        >
          {unit}
        </text>

        <text
          className="metric-gauge-limit"
          x="20"
          y="151"
          textAnchor="start"
        >
          0
        </text>

        <text
          className="metric-gauge-limit"
          x="180"
          y="151"
          textAnchor="end"
        >
          {max}
        </text>
      </svg>
    </article>
  )
}

function App() {
  const [telemetry, setTelemetry] = useState<Telemetry>({
    temperature: 42.0,
    robotPowerW: 290,
    vibration: 0.15,
    state: 'RUNNING',
    servoState: 'ON',
    loadMode: "IDLE",
    joints: []
  })

  const [lastTelemetryUpdate, setLastTelemetryUpdate] = useState<Date | null>(null)

  const [telemetryIsStale, setTelemetryIsStale] = useState(false)

  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryHistoryEntry[]>([])

  const [telemetryRangeMinutes, setTelemetryRangeMinutes] = useState(5)

  const [diagnostics, setDiagnostics] = useState<Diagnostics>({
    status: 'WAITING',
    faults: [],
  })
  const [demoThresholdStatus, setDemoThresholdStatus] = useState<DemoThresholdStatus | null>(null)
  const [demoSecondsRemaining, setDemoSecondsRemaining] = useState(0)
  const demoThresholdCommandTopic = useRef<ROSLIB.Topic | null>(null)

  const [selectedJointIndex, setSelectedJointIndex] = useState(0)
  const [isJointHistorySplit, setIsJointHistorySplit] = useState(false)
  const [jointHistoryChartWidth, setJointHistoryChartWidth] = useState(0)
  const [primaryJointHistory, setPrimaryJointHistory] = useState<JointHistorySelection>({ jointIndex: 0, metric: 'temperature' })
  const [secondaryJointHistory, setSecondaryJointHistory] = useState<JointHistorySelection>({ jointIndex: 1, metric: 'current' })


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

  const chartTicks = chartData.length > 1
    ? Array.from({ length: 5 }, (_, i) => {
      const first = chartData[0].timestampMs
      const last = chartData[chartData.length - 1].timestampMs
      return first + ((last - first) * i) / 4
    })
    : chartData.map((entry) => entry.timestampMs)

  const telemetryRangeEnd = telemetryHistory.length > 0
    ? chartWindowEnd
    : Date.now()

  const telemetryRangeStart =
    telemetryRangeEnd - telemetryRangeMinutes * 60 * 1000

  const telemetryRangeData = telemetryHistory
    .filter((entry) => {
      const timestamp = new Date(entry.timestamp).getTime()
      return timestamp >= telemetryRangeStart && timestamp <= telemetryRangeEnd
    })
    .map((entry) => ({
      ...entry,
      timestampMs: new Date(entry.timestamp).getTime(),
    }))

  const latestLoadMode = telemetryHistory.length > 0
    ? telemetryHistory[telemetryHistory.length - 1].loadMode
    : 'WAITING'

  const jointTorqueGaugeMaxNm = [433, 433, 204, 54, 54, 54][selectedJointIndex] ?? 433
  const jointTorqueWarningNm = jointTorqueGaugeMaxNm * 0.7
  const jointTorqueCriticalNm = jointTorqueGaugeMaxNm * 0.85
  const robotPowerGaugeMaxW = 600
  const jointCurrentGaugeMaxA = 2

  const [temperatureChartWidth, setTemperatureChartWidth] = useState(0)
  const [currentChartWidth, setCurrentChartWidth] = useState(0)
  const [vibrationChartWidth, setVibrationChartWidth] = useState(0)
  const [alertThresholds, setAlertThresholds] = useState<AlertThresholds>(() => {
    try {
      const savedSettings = localStorage.getItem('robot-dashboard-alert-thresholds')

      if (savedSettings) {
        return {
          ...DEFAULT_ALERT_THRESHOLDS,
          ...JSON.parse(savedSettings),
        }
      }
    } catch {
      // If saved data is unreadable, use the defaults below.
    }

    return DEFAULT_ALERT_THRESHOLDS
  })

  const telemetryMetrics = [
    {
      title: 'Temperature',
      value: telemetry.temperature,
      unit: '°C',
      decimals: 1,
      axisDecimals: 0,
      warningAt: alertThresholds.temperature,
      dataKey: 'temperature',
      max: 100,
      color: '#ff765e',
    },
    {
      title: 'Robot power',
      value: telemetry.robotPowerW,
      unit: 'W',
      decimals: 0,
      axisDecimals: 0,
      warningAt: alertThresholds.robotPowerW,
      dataKey: 'robotPowerW',
      max: 600,
      color: '#457b9d',
    },
    {
      title: 'Vibration',
      value: telemetry.vibration,
      unit: 'mm/s',
      decimals: 3,
      axisDecimals: 1,
      warningAt: alertThresholds.vibration,
      dataKey: 'vibration',
      max: 5,
      color: '#6a994e',
    },
  ]

  const jointHistoryMetricOptions: { value: JointHistoryMetric; label: string }[] = [
    { value: 'temperature', label: 'Temperature' },
    { value: 'current', label: 'Current' },
    { value: 'torque', label: 'Torque' },
  ]

  const getJointHistoryMetric = (
    metric: JointHistoryMetric,
    jointIndex: number
  ): JointHistoryMetricConfig => {
    if (metric === 'temperature') {
      return {
        label: 'Temperature',
        unit: '°C',
        color: '#ff765e',
        max: 100,
        ticks: [0, 20, 40, 60, 80, 100],
        decimals: 1,
      }
    }

    if (metric === 'current') {
      return {
        label: 'Current',
        unit: 'A',
        color: '#457b9d',
        max: jointCurrentGaugeMaxA,
        ticks: [0, 0.5, 1, 1.5, 2],
        decimals: 2,
      }
    }

    const max = [433, 433, 204, 54, 54, 54][jointIndex] ?? 433

    return {
      label: 'Torque',
      unit: 'Nm',
      color: '#9b5de5',
      max,
      ticks: Array.from({ length: 6 }, (_, index) =>
        Math.round((max * index) / 5)
      ),
      decimals: 1,
    }
  }

  const renderJointHistoryControls = (selection: JointHistorySelection, updateSelection: (selection: JointHistorySelection) => void) => (
    <div className="joint-history-chart__controls">
      <label>
        <span className="sr-only">Joint</span>
        <select aria-label="Choose joint for history chart" value={selection.jointIndex}
          onChange={(event) => updateSelection({ ...selection, jointIndex: Number(event.target.value) })}>
          {Array.from({ length: 6 }, (_, index) => <option key={index} value={index}>{telemetry.joints[index]?.name ?? ('Joint ' + (index + 1))}</option>)}
        </select>
      </label>
      <label>
        <span className="sr-only">Value</span>
        <select aria-label="Choose value for history chart" value={selection.metric}
          onChange={(event) => updateSelection({ ...selection, metric: event.target.value as JointHistoryMetric })}>
          {jointHistoryMetricOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
    </div>
  )

  const renderJointHistoryChart = (selection: JointHistorySelection, updateSelection: (selection: JointHistorySelection) => void, compact = false) => {
    const metric = getJointHistoryMetric(selection.metric, selection.jointIndex)
    const jointName = telemetry.joints[selection.jointIndex]?.name ?? ('Joint ' + (selection.jointIndex + 1))
    const fillId = `joint-history-fill-${selection.jointIndex}-${selection.metric}`
    const series = chartData.map((entry) => {
      const joint = entry.joints?.[selection.jointIndex]
      const rawValue = joint ? joint[selection.metric] : null
      const value = rawValue === null ? null : selection.metric === 'torque' ? Math.abs(rawValue) : rawValue
      return { timestampMs: entry.timestampMs, value }
    })

    return (
      <article className={'joint-history-chart' + (compact ? ' joint-history-chart--compact' : '')}>
        {compact && <div className="joint-history-chart__heading"><h3>{jointName + ' · ' + metric.label}</h3>{renderJointHistoryControls(selection, updateSelection)}</div>}
        {chartData.length === 0 ? (
          <p className="joint-history-chart__empty">Waiting for joint telemetry…</p>
        ) : (
          <div className="telemetry-chart joint-history-chart__plot">
            <ResponsiveContainer
              width="100%"
              height={compact ? 260 : 340}
              onResize={(width) => setJointHistoryChartWidth(width)}
            >
              <ComposedChart data={series} margin={{ top: 12, right: 2, bottom: 18, left: -20 }}>
                <CartesianGrid stroke="#344452" strokeDasharray="3 3" vertical />
                <XAxis
                  dataKey="timestampMs"
                  type="number"
                  scale="time"
                  domain={['dataMin', 'dataMax']}
                  ticks={chartTicks}
                  tick={({ x, y, payload, index }) => {
                    if (index !== 0 && index !== 2 && index !== 4) return null

                    return (
                      <text
                        x={x}
                        y={y}
                        dy={16}
                        textAnchor={index === 0 ? 'start' : index === 4 ? 'end' : 'middle'}
                        fill="#f1f5f9"
                        fontSize={13}
                        fontWeight={600}
                      >
                        {new Date(Number(payload.value)).toLocaleTimeString()}
                      </text>
                    )
                  }}
                  interval={0}
                  axisLine={{ stroke: '#526477' }}
                  tickLine={{ stroke: '#526477' }}
                />
                <YAxis
                  type="number"
                  domain={[0, metric.max]}
                  ticks={metric.ticks}
                  width={74}
                  tickFormatter={(value) =>
                    `${Number(value).toFixed(metric.decimals)} ${metric.unit}`
                  }
                  tick={{ fill: '#91a0ae', fontSize: 12 }}
                  stroke="#526271"
                />
                <defs>
                  <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={metric.color} stopOpacity={0.32} />
                    <stop offset="100%" stopColor={metric.color} stopOpacity={0.04} />
                  </linearGradient>
                </defs>

                <Area
                  type="monotone"
                  dataKey="value"
                  name={metric.label}
                  stroke={metric.color}
                  strokeWidth={2}
                  fill={`url(#${fillId})`}
                  fillOpacity={1}
                  connectNulls={false}
                  isAnimationActive={false}
                  activeDot={({ cx, cy, payload }) => {
                    if (cx == null || cy == null || payload.value == null) return null

                    const value = Number(payload.value).toFixed(metric.decimals)
                    const label = `${value} ${metric.unit}`
                    const width = 78
                    const height = 34
                    const plotLeft = 74 - 20
                    const plotRight = jointHistoryChartWidth - 2

                    const x = Math.max(
                      plotLeft,
                      Math.min(cx - width / 2, plotRight - width)
                    )
                    const y = cy - height - 16

                    const pointerBaseX = Math.max(
                      x + 18,
                      Math.min(cx, x + width - 18)
                    )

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
                          stroke={metric.color}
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

                        <circle
                          cx={cx}
                          cy={cy}
                          r={6}
                          fill="#f8fafc"
                          stroke={metric.color}
                          strokeWidth={3}
                        />
                      </g>
                    )
                  }}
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
        )}
      </article>
    )
  }

  const activeFaults = useRef<Map<string, string>>(new Map())

  const sendDemoThresholdCommand = (command: Record<string, unknown>) => {
    demoThresholdCommandTopic.current?.publish({
      data: JSON.stringify(command),
    })
  }

  useEffect(() => {
    if (!demoThresholdStatus?.active) return
    const countdown = window.setInterval(() => {
      setDemoSecondsRemaining((remaining) => Math.max(0, remaining - 1))
    }, 1000)
    return () => window.clearInterval(countdown)
  }, [demoThresholdStatus?.active])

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
        robotPowerW: data.robot_power_w,
        vibration: data.vibration,
        state: data.state,
        servoState: data.servo_state,
        loadMode: String(data.load_mode ?? 'IDLE').toUpperCase(),
        joints: Array.isArray(data.joints) ? data.joints as JointTelemetry[] : [],
      })

      setLastTelemetryUpdate(new Date())

      const now = new Date()

      setTelemetryHistory((history) => [
        ...history.filter(
          (entry) => now.getTime() - new Date(entry.timestamp).getTime() < 20 * 60 * 1000),
        {
          timestamp: now.toISOString(),
          temperature: data.temperature,
          robotPowerW: data.robot_power_w,
          vibration: data.vibration,
          loadMode: data.load_mode,
          joints: Array.isArray(data.joints) ? data.joints as JointTelemetry[] : [],
        },
      ])
    })

    const diagnosticsTopic = new ROSLIB.Topic({
      ros,
      name: '/robot/diagnostics',
      messageType: 'std_msgs/msg/String',
    })

    const demoThresholdStatusTopic = new ROSLIB.Topic({
      ros,
      name: '/robot/demo_threshold_status',
      messageType: 'std_msgs/msg/String',
    })
    const thresholdCommandTopic = new ROSLIB.Topic({
      ros,
      name: '/robot/demo_thresholds',
      messageType: 'std_msgs/msg/String',
    })
    demoThresholdCommandTopic.current = thresholdCommandTopic
    demoThresholdStatusTopic.subscribe((message) => {
      const rosMessage = message as { data: string }
      const data = JSON.parse(rosMessage.data) as DemoThresholdStatus
      setDemoThresholdStatus(data)
      setDemoSecondsRemaining(data.seconds_remaining)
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
      demoThresholdStatusTopic.unsubscribe()
      demoThresholdCommandTopic.current = null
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

  useEffect(() => {
    localStorage.setItem(
      'robot-dashboard-alert-thresholds',
      JSON.stringify(alertThresholds)
    )
  }, [alertThresholds])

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

  const selectedJoint = telemetry.joints[selectedJointIndex]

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

            <div className="overview-load-row">
              <span className="overview-load-label">Load</span>
              <span
                className={`overview-load-tag overview-load-tag--${(telemetry.loadMode || 'IDLE').toLowerCase()}`}
              >
                {telemetry.loadMode || 'IDLE'}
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

            <div className="overview-gauge-grid">
              <GaugeCard
                title="Temperature"
                description="Motor temperature"
                value={telemetry.temperature}
                unit="°C"
                max={100}
                decimals={1}
                warningAt={70}
                criticalAt={85}
              />

              <GaugeCard
                title="Robot Power"
                description="Simulated robot electrical power"
                value={telemetry.robotPowerW}
                unit="W"
                max={robotPowerGaugeMaxW}
                decimals={0}
                warningAt={400}
                criticalAt={550}
              />

              <GaugeCard
                title="Vibration"
                description="Motor vibration"
                value={telemetry.vibration}
                unit="mm/s"
                max={4}
                decimals={2}
                warningAt={1.12}
                criticalAt={2.8}
              />
            </div>

            <div className="joint-gauge-selector">
              <label htmlFor="joint-gauge-select">Joint for lower gauges</label>

              <select
                id="joint-gauge-select"
                value={selectedJointIndex}
                onChange={(event) => setSelectedJointIndex(Number(event.target.value))}
              >
                {[1, 2, 3, 4, 5, 6].map((jointNumber, index) => (
                  <option key={jointNumber} value={index}>
                    Joint {jointNumber}
                  </option>
                ))}
              </select>
            </div>

            <div className="overview-gauge-grid">
              <GaugeCard
                title={`Joint ${selectedJointIndex + 1}`}
                metricLabel="Temperature"
                description="Selected joint motor temperature"
                value={selectedJoint?.temperature ?? 0}
                unit="°C"
                max={100}
                decimals={1}
                warningAt={70}
                criticalAt={85}
              />

              <GaugeCard
                title={`Joint ${selectedJointIndex + 1}`}
                metricLabel="Current"
                description="Selected joint motor current"
                value={selectedJoint?.current ?? 0}
                unit="A"
                max={jointCurrentGaugeMaxA}
                decimals={1}
                warningAt={4.5}
                criticalAt={6}
              />

              <GaugeCard
                title={`Joint ${selectedJointIndex + 1}`}
                metricLabel="Torque"
                description="Selected joint torque"
                value={Math.abs(selectedJoint?.torque ?? 0)}
                unit="Nm"
                max={jointTorqueGaugeMaxNm}
                decimals={1}
                warningAt={jointTorqueWarningNm}
                criticalAt={jointTorqueCriticalNm}
              />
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
              onClick={() =>
                setTelemetry((current) => ({
                  ...current,
                  temperature: 52.0,
                  robotPowerW: 450,
                  vibration: 0.22,
                }))
              }
            >
              Simulate warning
            </button>


            <button
              onClick={() =>
                setTelemetry((current) => ({
                  ...current,
                  temperature: 58.0,
                  robotPowerW: 560,
                  vibration: 0.38,
                }))
              }
            >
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
                <h3>Motor power</h3>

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
                        domain={[0, 600]}
                        ticks={[0, 100, 200, 300, 400, 500, 600]}
                        unit=" W"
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
                        dataKey="robotPowerW"
                        name="Motor power"
                        stroke="none"
                        fill="url(#currentFill)"
                        isAnimationActive={false}
                      />

                      <Line
                        type="monotone"
                        dataKey="robotPowerW"
                        name="Motor current"
                        stroke="#457b9d"
                        strokeWidth={3}
                        dot={false}
                        activeDot={({ cx, cy, payload }) => {
                          if (cx == null || cy == null) return null

                          const value = Number(payload.robotPowerW).toFixed(0)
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

                          const y = Math.max(8, cy - height - 16)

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
                                stroke="#457b9d"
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
                                {value} W
                              </text>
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

            <section className="joint-history-panel" aria-labelledby="joint-history-title">
              <div className="joint-history-panel__toolbar">
                <button className="joint-history-panel__layout-toggle" type="button"
                  aria-label={isJointHistorySplit ? 'Show one joint history chart' : 'Split into two joint history charts'}
                  aria-pressed={isJointHistorySplit} onClick={() => setIsJointHistorySplit((current) => !current)}
                  title={isJointHistorySplit ? 'Show one chart' : 'Split into two charts'}>
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    {isJointHistorySplit ? <><rect x="4" y="5" width="16" height="14" rx="2" /><path d="M8 5v14" /></> : <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M12 5v14" /></>}
                  </svg>
                </button>
                <h2 id="joint-history-title">Joint history</h2>
                {!isJointHistorySplit && renderJointHistoryControls(primaryJointHistory, setPrimaryJointHistory)}
              </div>
              {isJointHistorySplit ? (
                <div className="joint-history-panel__split-grid">
                  {renderJointHistoryChart(primaryJointHistory, setPrimaryJointHistory, true)}
                  {renderJointHistoryChart(secondaryJointHistory, setSecondaryJointHistory, true)}
                </div>
              ) : (
                <div className="joint-history-panel__single-chart">
                  {renderJointHistoryChart(primaryJointHistory, setPrimaryJointHistory)}
                </div>
              )}
            </section>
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
          <section className="page-panel telemetry-page">
            <h2>Telemetry</h2>

            <div className="telemetry-page-status">
              <div>
                <span
                  className={`telemetry-live-dot ${lastTelemetryUpdate && !telemetryIsStale
                    ? 'is-live'
                    : 'is-stale'
                    }`}
                />
                <strong>
                  {lastTelemetryUpdate === null
                    ? 'WAITING'
                    : telemetryIsStale
                      ? 'STALE'
                      : 'LIVE'}
                </strong>
                <span className="telemetry-last-update">
                  {lastTelemetryUpdate
                    ? `Last update ${lastTelemetryUpdate.toLocaleTimeString()}`
                    : 'Waiting for telemetry from ROS'}
                </span>
              </div>

              <div className="telemetry-range-control" aria-label="Chart time range">
                {[1, 5, 20].map((minutes) => (
                  <button
                    key={minutes}
                    className={
                      telemetryRangeMinutes === minutes ? 'active' : ''
                    }
                    onClick={() => setTelemetryRangeMinutes(minutes)}
                  >
                    {minutes} min
                  </button>
                ))}
              </div>
            </div>

            <div className="telemetry-metric-grid">
              {telemetryMetrics.map((metric) => {
                const isWarning = metric.value >= metric.warningAt

                return (
                  <article
                    className={`telemetry-metric-card ${isWarning ? 'is-warning' : ''
                      }`}
                    key={metric.title}
                  >
                    <div className="metric-card-heading">
                      <h3>{metric.title}</h3>
                      <span className={isWarning ? 'metric-warning' : 'metric-normal'}>
                        {isWarning ? 'WARNING' : 'NORMAL'}
                      </span>
                    </div>

                    <p className="telemetry-metric-value">
                      {metric.value.toFixed(metric.decimals)}
                      <span>{metric.unit}</span>
                    </p>

                    <p className="telemetry-threshold">
                      Warning at {metric.warningAt} {metric.unit}
                    </p>

                    <div className="telemetry-chart">
                      <ResponsiveContainer width="100%" height={190}>
                        <ComposedChart
                          data={telemetryRangeData}
                          margin={{ top: 12, right: 12, bottom: 4, left: 4 }}
                        >
                          <CartesianGrid
                            stroke="#344452"
                            strokeDasharray="3 3"
                            vertical={false}
                          />

                          <XAxis
                            dataKey="timestampMs"
                            type="number"
                            domain={[telemetryRangeStart, telemetryRangeEnd]}
                            scale="time"
                            tickCount={4}
                            minTickGap={24}
                            tickFormatter={(value) =>
                              new Date(Number(value)).toLocaleTimeString([], {
                                minute: '2-digit',
                                second: '2-digit',
                              })
                            }
                          />

                          <YAxis
                            type="number"
                            domain={[0, metric.max]}
                            tickCount={5}
                            width={58}
                            unit={metric.unit}
                            tickFormatter={(value) =>
                              Number(value).toFixed(metric.axisDecimals)
                            }
                          />

                          <Tooltip
                            labelFormatter={(value) =>
                              new Date(Number(value)).toLocaleTimeString()
                            }
                            formatter={(value) => [
                              `${Number(value).toFixed(metric.decimals)} ${metric.unit}`,
                              metric.title,
                            ]}
                            contentStyle={{
                              background: '#111820',
                              border: '1px solid #526271',
                              borderRadius: '6px',
                              color: '#e8edf2',
                            }}
                          />

                          <ReferenceLine
                            y={metric.warningAt}
                            stroke="#f0bd55"
                            strokeDasharray="5 4"
                            strokeWidth={2}
                          />

                          <Area
                            type="monotone"
                            dataKey={metric.dataKey}
                            stroke={metric.color}
                            fill={metric.color}
                            fillOpacity={0.14}
                            strokeWidth={2}
                            isAnimationActive={false}
                          />
                        </ComposedChart>
                      </ResponsiveContainer>
                    </div>
                  </article>
                )
              })}
            </div>

            <div className="telemetry-state-grid">
              <article className="telemetry-state-card">
                <span>Robot state</span>
                <strong>{telemetry.state}</strong>
              </article>

              <article className="telemetry-state-card">
                <span>Servo state</span>
                <strong>{telemetry.servoState}</strong>
              </article>

              <article className="telemetry-state-card">
                <span>Load mode</span>
                <strong>{latestLoadMode}</strong>
              </article>
            </div>

          </section>
        )}

        {activePage === 'Settings' && (
          <section className="page-panel">
            <h2>Settings</h2>
            <p>Set the warning levels shown in this dashboard.</p>

            <div className="settings-list">
              <label className="setting-row">
                <span>
                  <strong>Temperature warning</strong>
                  <small>Temperature in degrees Celsius</small>
                </span>
                <span className="setting-input">
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={alertThresholds.temperature}
                    onChange={(event) =>
                      setAlertThresholds({
                        ...alertThresholds,
                        temperature: Number(event.target.value),
                      })
                    }
                  />
                  °C
                </span>
              </label>

              <label className="setting-row">
                <span>
                  <strong>Robot power warning</strong>
                  <small>Robot electrical power in watts</small>
                </span>
                <span className="setting-input">
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    step="1"
                    value={alertThresholds.robotPowerW}
                    onChange={(event) =>
                      setAlertThresholds({
                        ...alertThresholds,
                        robotPowerW: Number(event.target.value),
                      })
                    }
                  />
                  W
                </span>
              </label>

              <label className="setting-row">
                <span>
                  <strong>Vibration warning</strong>
                  <small>Vibration level in mm/s</small>
                </span>
                <span className="setting-input">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={alertThresholds.vibration}
                    onChange={(event) =>
                      setAlertThresholds({
                        ...alertThresholds,
                        vibration: Number(event.target.value),
                      })
                    }
                  />
                  mm/s
                </span>
              </label>
            </div>

            <p className="settings-saved" role="status">
              Settings are saved automatically in this browser. They only affect ROS demo diagnostics after you apply them.
            </p>
            <section className="demo-threshold-controls" aria-labelledby="demo-threshold-title">
              <div className="demo-threshold-copy">
                <span className="demo-feature-tag">DEMO FEATURE</span>
                <h3 id="demo-threshold-title">Temporary ROS warning thresholds</h3>
                <p>These thresholds change warning diagnostics only. They do not change robot motion, controller behavior, or safety limits. ROS restores its baseline automatically after 15 minutes.</p>
              </div>
              <p className="demo-threshold-status" role="status">
                {demoThresholdStatus?.active
                  ? 'Temporary thresholds active · backend restore in ' + Math.floor(demoSecondsRemaining / 60) + 'm ' + (demoSecondsRemaining % 60) + 's'
                  : demoThresholdStatus
                    ? 'Baseline thresholds active in ROS.'
                    : 'Waiting for ROS monitor status.'}
              </p>
              <div className="demo-threshold-actions">
                <button type="button" onClick={() => sendDemoThresholdCommand({ action: 'apply', thresholds: alertThresholds, timeout_seconds: 900 })}>
                  Apply to ROS for 15 minutes
                </button>
                <button type="button" className="secondary-action" onClick={() => sendDemoThresholdCommand({ action: 'restore' })}>
                  Restore ROS baseline now
                </button>
              </div>
            </section>
          </section>
        )}
      </main >
    </div >
  )
}

export default App
