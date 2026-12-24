import { useEffect, useRef, useState } from 'react'
import { robotEnableService, servoEnableService } from './ros'
import {
  CircleAlert,
  TriangleAlert,
  CircleCheck,
  Play,
  Square,
  Power,
  PowerOff,
  Wifi,
  Database,
  Settings2,
} from "lucide-react"
import GaugeCard from './components/GaugeCard'
import StatusBadge from './components/StatusBadge'
import DiagnosticChart from "./components/DiagnosticChart"
import JointDiagnosticChart from "./components/JointDiagnosticChart"
import IndicatorBubble from './components/IndicatorBubble'
import LoadStrip from './components/LoadStrip'
import type { JointTelemetry } from "./types/telemetry"
import JointSelector from './components/JointSelector'
import JointTelemetryTile from "./components/JointTelemetryTile"
import MetricSelector from './components/MetricSelector'
import NumberStepper from './components/NumberStepper';
import './App.css'

interface Telemetry {
  temperature: number
  robotPowerW: number
  vibration: number
  state: string
  servoState: 'ON' | 'OFF' | 'UNKNOWN'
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

interface IncomingJointTelemetry extends Omit<JointTelemetry, 'torque'> {
  torqueNm?: number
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
  thresholds: {
    temperature: number
    robotPowerW: number
    vibration: number
  }
  baseline: {
    temperature: number
    robotPowerW: number
    vibration: number
  }
  seconds_remaining: number
}

interface MissionStep {
  id: number
  task_id: string
  name: string
  status: 'COMPLETED' | 'ACTIVE' | 'PENDING'
}

interface QueuedMission {
  mission_id: string
  mission_name: string
  destination: string
  status: 'QUEUED'
}

interface MissionState {
  robot_id: string
  mission_id: string
  mission_name: string
  status: 'EXECUTING' | 'COMPLETED'
  destination: string
  started_at: string
  completed_at: string | null
  elapsed_seconds: number
  progress: number
  current_step: number
  total_steps: number
  current_action: string
  steps: MissionStep[]
  queued_missions: QueuedMission[]
}

interface TaskExecution {
  robot_id: string
  mission_id: string
  task_id: string
  task_name: string
  status: 'ACTIVE' | 'COMPLETED'
  started_at: string | null
  completed_at: string | null
}

const DEFAULT_ALERT_THRESHOLDS: AlertThresholds = {
  temperature: 70,
  robotPowerW: 400,
  vibration: 0.3,
}

function App() {
  const [telemetry, setTelemetry] = useState<Telemetry>({
    temperature: 42.0,
    robotPowerW: 290,
    vibration: 0.15,
    state: 'UNKNOWN',
    servoState: 'UNKNOWN',
    loadMode: "UNKNOWN",
    joints: []
  })
  const [isStopConfirmationOpen, setIsStopConfirmationOpen] = useState(false)

  const [lastTelemetryUpdate, setLastTelemetryUpdate] = useState<Date | null>(null)

  const [telemetryIsStale, setTelemetryIsStale] = useState(true)

  const [apiConnectionStatus, setApiConnectionStatus] = useState<'CONNECTING' | 'CONNECTED' | 'DISCONNECTED'>('CONNECTING')

  const [telemetryHistory, setTelemetryHistory] = useState<TelemetryHistoryEntry[]>([])

  const [telemetryRangeMinutes, setTelemetryRangeMinutes] = useState(5)

  const [diagnostics, setDiagnostics] = useState<Diagnostics>({
    status: 'WAITING',
    faults: [],
  })
  const [demoThresholdStatus, setDemoThresholdStatus] =
    useState<DemoThresholdStatus | null>(null)
  const [mission, setMission] = useState<MissionState | null>(null)
  const [completedMissions, setCompletedMissions] = useState<MissionState[]>([])
  const [taskHistory, setTaskHistory] = useState<TaskExecution[]>([])

  const [demoSecondsRemaining, setDemoSecondsRemaining] = useState(0)

  const [selectedJointIndex, setSelectedJointIndex] = useState(0)
  const [isJointHistorySplit, setIsJointHistorySplit] = useState(false)
  const [jointHistoryChartWidth, setJointHistoryChartWidth] = useState(0)
  const [primaryJointHistory, setPrimaryJointHistory] = useState<JointHistorySelection>({ jointIndex: 0, metric: 'temperature' })
  const [secondaryJointHistory, setSecondaryJointHistory] = useState<JointHistorySelection>({ jointIndex: 1, metric: 'current' })

  const [activePage, setActivePage] = useState('Overview')
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)
  const navigationRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (event: PointerEvent) => {
      if (
        navigationRef.current &&
        !navigationRef.current.contains(event.target as Node)
      ) {
        setIsMobileNavOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsMobileNavOpen(false);
      }
    };

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  const [diagnosticHistory, setDiagnosticHistory] = useState<DiagnosticHistoryEntry[]>([])

  const chartWindowEnd = telemetryHistory.length
    ? new Date(telemetryHistory[telemetryHistory.length - 1].timestamp).getTime()
    : 0

  const telemetryRangeEnd = chartWindowEnd

  const telemetryRangeStart =
    telemetryRangeEnd - telemetryRangeMinutes * 60 * 1000

  const chartData = telemetryHistory
    .filter((entry) => {
      const timestamp = new Date(entry.timestamp).getTime()

      return (
        timestamp >= telemetryRangeStart &&
        timestamp <= telemetryRangeEnd
      )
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

  const renderJointHistoryControls = (
    selection: JointHistorySelection,
    updateSelection: (selection: JointHistorySelection) => void,
  ) => (
    <div className="joint-history-chart__controls">
      <div className="joint-history-chart__fields-row">
        <div className="joint-history-chart__control">
          <span>Joint</span>
          <JointSelector
            selectedJointIndex={selection.jointIndex}
            onSelectJoint={(jointIndex) =>
              updateSelection({ ...selection, jointIndex })
            }
          />
        </div>

        <div className="joint-history-chart__control">
          <span>Value</span>
          <MetricSelector
            value={selection.metric}
            onChange={(metric) =>
              updateSelection({
                ...selection,
                metric: metric as JointHistoryMetric,
              })
            }
            options={jointHistoryMetricOptions}
          />
        </div>
      </div>
    </div>
  );

  const renderJointHistoryChart = (
    selection: JointHistorySelection,
    updateSelection: (selection: JointHistorySelection) => void,
    compact = false,
  ) => {
    const metric = getJointHistoryMetric(
      selection.metric,
      selection.jointIndex
    );

    const jointName =
      telemetry.joints[selection.jointIndex]?.name ??
      `Joint ${selection.jointIndex + 1}`;

    const series = chartData.map((entry) => {
      const joint = entry.joints?.[selection.jointIndex];
      const rawValue = joint
        ? selection.metric === 'torque'
          ? joint.torque
          : joint[selection.metric]
        : null;
      const value =
        rawValue == null
          ? null
          : selection.metric === 'torque'
            ? Math.abs(rawValue)
            : rawValue;

      return {
        timestampMs: entry.timestampMs,
        value,
        loadMode: entry.loadMode,
      };
    });

    return (
      <div className="diagnostic-chart-with-load">
        <JointDiagnosticChart
          jointName={jointName}
          metric={metric}
          series={series}
          compact={compact}
          chartTicks={chartTicks}
          chartWidth={jointHistoryChartWidth}
          onResize={setJointHistoryChartWidth}
          controls={
            compact
              ? renderJointHistoryControls(
                selection,
                updateSelection
              )
              : undefined
          }
          loadStrip={<LoadStrip chartData={chartData} yAxisWidth={53} />} />
      </div>
    );
  };

  const activeFaults = useRef<Map<string, string>>(new Map())

  const [faultLimit, setFaultLimit] = useState<"all" | 10 | 20 | 50>(10)

  const visibleFaults =
    faultLimit === "all"
      ? diagnosticHistory
      : diagnosticHistory.slice(-faultLimit)

  const [missionLimit, setMissionLimit] = useState<"all" | 10 | 20 | 50>(10)

  const [taskLimit, setTaskLimit] = useState<"all" | 10 | 20 | 50>(10)

  const visibleTasks =
    taskLimit === "all"
      ? [...taskHistory].reverse()
      : [...taskHistory].reverse().slice(0, taskLimit)

  const sendDemoThresholdCommand = async (
    command: Record<string, unknown>
  ) => {
    try {
      const response = await fetch("/api/demo-thresholds", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(command),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || `HTTP ${response.status}`);
      }

    } catch (error) {
      console.error("Failed to send demo threshold command:", error);
    }
  };

  useEffect(() => {
    if (!demoThresholdStatus?.active) return
    const countdown = window.setInterval(() => {
      setDemoSecondsRemaining((remaining) => Math.max(0, remaining - 1))
    }, 1000)
    return () => window.clearInterval(countdown)
  }, [demoThresholdStatus?.active])

  useEffect(() => {
    const fetchMissionHistory = async () => {
      try {
        const response = await fetch(
          '/api/robots/robot_01/missions/history'
        )

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`)
        }

        const data: MissionState[] = await response.json()
        setCompletedMissions(data)
      } catch (error) {
        console.error('Failed to fetch mission history:', error)
      }
    }

    fetchMissionHistory()

    const interval = window.setInterval(fetchMissionHistory, 10000)

    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    const fetchTaskHistory = async () => {
      try {
        const response = await fetch(
          '/api/robots/robot_01/tasks/history'
        )

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`)
        }

        const data: TaskExecution[] = await response.json()
        setTaskHistory(data)
      } catch (error) {
        console.error('Failed to fetch task history:', error)
      }
    }

    fetchTaskHistory()

    const interval = window.setInterval(fetchTaskHistory, 10000)

    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    console.log('Robot API effect: SETUP')
    const socket = new WebSocket(
      `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/api/stream`
    )

    socket.onopen = () => {
      console.log('Connected to Robot API')
      setApiConnectionStatus('CONNECTED')
    }

    socket.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data)

        if (message.type === 'telemetry') {
          const data = message.data

          const joints: JointTelemetry[] = Array.isArray(data.joints)
            ? data.joints.map((joint: IncomingJointTelemetry) => ({
              ...joint,
              torque: Number(joint.torqueNm ?? 0),
            }))
            : []

          setTelemetry({
            temperature: data.temperature,
            robotPowerW: data.robot_power_w,
            vibration: data.vibration,
            state: data.state,
            servoState: data.servo_state,
            loadMode: data.load_mode,
            joints,
          })

          const now = new Date(data.receivedAt || Date.now())

          setLastTelemetryUpdate(now)

          setTelemetryIsStale(false)

          setTelemetryHistory((history) => [
            ...history.filter(
              (entry) =>
                now.getTime() -
                new Date(entry.timestamp).getTime() < 20 * 60 * 1000
            ),
            {
              timestamp: now.toISOString(),
              temperature: data.temperature,
              robotPowerW: data.robot_power_w,
              vibration: data.vibration,
              loadMode: data.load_mode,
              joints,
            },
          ])
        }

        if (message.type === 'diagnostics') {
          const data = message.data

          setDiagnostics({
            status: data.status,
            faults: data.faults,
          })

          const now = new Date(data.receivedAt || Date.now())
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
              const durationMs =
                now.getTime() - new Date(startedAt).getTime()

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
        }
        if (message.type === "demo_threshold_status") {
          const status = message.data as DemoThresholdStatus;

          setDemoThresholdStatus(status);
          setDemoSecondsRemaining(status.seconds_remaining);

          if (!status.active) {
            setAlertThresholds({
              temperature: status.baseline.temperature,
              robotPowerW: status.baseline.robotPowerW,
              vibration: status.baseline.vibration,
            });
          }
        }

        if (message.type === 'mission_state') {
          setMission(message.data as MissionState)
        }

      } catch (error) {
        console.error('Invalid API message:', error)
      }
    }

    socket.onerror = (error) => {
      console.error('Robot API WebSocket error:', error)
      setApiConnectionStatus('DISCONNECTED')
    }

    socket.onclose = () => {
      console.log('Disconnected from Robot API')
      setApiConnectionStatus('DISCONNECTED')
    }

    return () => {
      console.log('Robot API effect: CLEANUP', socket.readyState)

      socket.onopen = null
      socket.onmessage = null
      socket.onerror = null
      socket.onclose = null

      if (
        socket.readyState === WebSocket.CONNECTING ||
        socket.readyState === WebSocket.OPEN
      ) {
        socket.close()
      }
    }
  }, [])

  useEffect(() => {
    if (lastTelemetryUpdate === null) return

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


  const jointCount = telemetry.joints.length;

  const criticalJointCount = telemetry.joints.filter(
    (joint) => String(joint.health_state ?? "NORMAL").toUpperCase() === "CRITICAL"
  ).length;

  const warningJointCount = telemetry.joints.filter(
    (joint) => String(joint.health_state ?? "NORMAL").toUpperCase() === "WARNING"
  ).length;

  const jointStatus = lastTelemetryUpdate === null || jointCount === 0
    ? "unavailable"
    : criticalJointCount > 0
      ? "critical"
      : warningJointCount > 0
        ? "warning"
        : "normal";

  const affectedJointCount =
    jointStatus === "critical"
      ? criticalJointCount
      : jointStatus === "warning"
        ? warningJointCount
        : jointCount;

  const jointStatusLabel =
    jointStatus === "unavailable"
      ? "TELEMETRY UNAVAILABLE"
      : jointStatus === "normal"
        ? `${jointCount}/${jointCount} JOINTS NORMAL`
        : `${affectedJointCount}/${jointCount} JOINT${affectedJointCount === 1 ? "" : "S"} ${jointStatus.toUpperCase()}`;

  const missionElapsedSeconds = mission?.elapsed_seconds ?? 0

  const formatDuration = (seconds: number) => {
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const remainingSeconds = seconds % 60

    return [
      hours,
      minutes,
      remainingSeconds,
    ]
      .map(value => String(value).padStart(2, '0'))
      .join(':')
  }

  const missionStartedTime = mission
    ? new Date(mission.started_at).toLocaleTimeString('en-GB')
    : '--:--:--'

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <div className="sidebar-nav-anchor" ref={navigationRef}>
          <div
            className="sidebar-header"
            onClick={() => setIsMobileNavOpen(false)}
          >
            <button
              className="sidebar-menu-toggle"
              type="button"
              aria-label={isMobileNavOpen ? "Close navigation" : "Open navigation"}
              aria-expanded={isMobileNavOpen}
              aria-controls="primary-navigation"
              onClick={(event) => {
                event.stopPropagation();
                setIsMobileNavOpen((open) => !open);
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                {isMobileNavOpen ? (
                  <path d="M6 6l12 12M18 6L6 18" />
                ) : (
                  <path d="M4 6h16M4 12h16M4 18h16" />
                )}
              </svg>
            </button>

            <h2>ROBOTICS</h2>
          </div>
          <nav id="primary-navigation"
            className={isMobileNavOpen ? "is-open" : ""}
            aria-label="Main navigation">
            {['Overview', 'Missions', 'Tasks', 'Diagnostics', 'Telemetry', 'Settings'].map((page) => (
              <button
                key={page}
                className={activePage === page ? 'active' : ''}
                onClick={() => {
                  setActivePage(page);
                  setIsMobileNavOpen(false);
                }}              >
                {page}
              </button>
            ))}
          </nav>
        </div>
      </aside>

      <main className="main-content">

        {activePage === 'Overview' && (
          <section className="page-panel">
            <h2>System Overview</h2>

            <div className="overview-status-grid">
              <div className="overview-status-left">
                <div
                  className={`robot-status robot-status--${lastTelemetryUpdate === null
                    ? 'waiting'
                    : telemetryIsStale
                      ? 'stale'
                      : diagnostics.status.toLowerCase()
                    }`}
                >
                  <span className="robot-status-label">
                    Robot state
                  </span>

                  <StatusBadge
                    status={
                      lastTelemetryUpdate === null
                        ? 'UNKNOWN'
                        : telemetryIsStale
                          ? 'STALE'
                          : diagnostics.status
                    }
                  />
                </div>
                <div className="overview-load-row">
                  <span className="overview-load-label">Load</span>
                  <StatusBadge status={telemetry.loadMode || 'IDLE'} />
                </div>
              </div>

              <div className="overview-status-right">
                <div className="overview-status-details">

                  <div className="overview-status-details">
                    <div className="overview-connection-row">
                      <Wifi className="overview-connection-icon" size={20} aria-hidden="true" />
                      <span>Backend:</span>
                      <strong>{apiConnectionStatus}</strong>
                    </div>

                    <div className="overview-connection-row">
                      <Database className="overview-connection-icon" size={20} aria-hidden="true" />
                      <span>Telemetry:</span>
                      <strong>
                        {lastTelemetryUpdate === null
                          ? 'NO DATA'
                          : telemetryIsStale
                            ? 'STALE'
                            : 'LIVE'}
                      </strong>
                    </div>

                    <div className="overview-connection-row">
                      <Settings2 className="overview-connection-icon" size={20} aria-hidden="true" />
                      <span>Servo drives:</span>
                      <strong>{telemetry.servoState}</strong>
                    </div>
                  </div>

                </div>
              </div>
            </div>

            <div className="robot-controls">

              <div className="control-group">
                <h3>Robot operation</h3>
                <div className="control-group-buttons">
                  <button
                    className="control-button control-button--start"
                    onClick={startRobot}
                    disabled={telemetry.servoState === 'OFF'}
                  >
                    <Play size={20} strokeWidth={2.2} aria-hidden="true" />
                    Start Robot
                  </button>

                  <button
                    className="control-button control-button--stop"
                    onClick={() => setIsStopConfirmationOpen(true)}                  >
                    <Square size={20} strokeWidth={2.2} aria-hidden="true" />
                    Stop Robot
                  </button>
                </div>
              </div>

              <div className="control-group">
                <h3>Servo drives</h3>
                <div className="control-group-buttons">
                  <button
                    className="control-button control-button--servo"
                    onClick={enableServo}
                  >
                    <Power size={20} strokeWidth={2.2} aria-hidden="true" />
                    Servo ON
                  </button>

                  <button
                    className="control-button control-button--servo"
                    onClick={disableServo}
                  >
                    <PowerOff size={20} strokeWidth={2.2} aria-hidden="true" />
                    Servo OFF
                  </button>
                </div>
              </div>

            </div>

            <section className="current-task-card" aria-labelledby="current-task-title">
              <div className="current-task-card__header">
                <h2 id="current-task-title">CURRENT TASK</h2>
              </div>

              {mission ? (
                <>
                  <div className="current-task-card__identity">
                    <div className="current-task-card__identity-main">
                      <div className="current-task-card__icon" aria-hidden="true">◇</div>
                      <div>
                        <h3>{mission.mission_name}</h3>
                        <p>Mission ID: {mission.mission_id}</p>
                      </div>
                    </div>

                    <span className={`task-status task-status--${mission.status.toLowerCase()}`}>
                      {mission.status}
                    </span>
                  </div>

                  <div className="current-task-card__details">
                    <div>
                      <span>CURRENT ACTION</span>
                      <strong>{mission.current_action}</strong>
                    </div>
                    <div>
                      <span>DESTINATION</span>
                      <strong>{mission.destination}</strong>
                    </div>
                    <div>
                      <span>STARTED</span>
                      <strong>{missionStartedTime}</strong>
                    </div>
                    <div>
                      <span>ELAPSED</span>
                      <strong>{formatDuration(missionElapsedSeconds)}</strong>
                    </div>
                  </div>

                  <div className="current-task-card__progress">
                    <div className="current-task-card__progress-heading">
                      <strong>Mission progress</strong>
                      <span>
                        Step {mission.current_step} of {mission.total_steps}
                        {' '}
                        <b>{mission.progress}%</b>
                      </span>
                    </div>

                    <div className="task-progress-track">
                      <span style={{ width: `${mission.progress}%` }} />
                    </div>

                    <ol className="task-step-list">
                      {mission.steps.map((step) => (
                        <li
                          key={step.id}
                          className={`is-${step.status === 'COMPLETED'
                            ? 'complete'
                            : step.status.toLowerCase()
                            }`}                        >
                          <span>{step.id}</span>
                          <strong>{step.name}</strong>
                          <em>{step.status}</em>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="current-task-card__footer">
                    <span>Live mission data · ROS 2</span>
                    <button
                      type="button"
                      onClick={() => setActivePage('Missions')}
                    >
                      View mission details →
                    </button>
                  </div>
                </>
              ) : (
                <p>Waiting for mission data from ROS 2...</p>
              )}
            </section>

            <section className="metrics-group-card">
              <h2 className="metrics-section-title">Robot-level metrics</h2>

              <div className="overview-gauge-grid">
                <GaugeCard
                  title="Temperature"
                  value={lastTelemetryUpdate === null ? null : telemetry.temperature}
                  unit="°C"
                  max={100}
                  decimals={1}
                  warningAt={70}
                  criticalAt={85}
                />

                <GaugeCard
                  title="Robot Power"
                  value={lastTelemetryUpdate === null ? null : telemetry.robotPowerW}
                  unit="W"
                  max={robotPowerGaugeMaxW}
                  decimals={0}
                  warningAt={400}
                  criticalAt={550}
                />

                <GaugeCard
                  title="Vibration"
                  value={lastTelemetryUpdate === null ? null : telemetry.vibration}
                  unit="mm/s"
                  max={4}
                  decimals={2}
                  warningAt={1.12}
                  criticalAt={2.8}
                />
              </div>
            </section>

            <section className="metrics-group-card">
              <h2 className="metrics-section-title">Joint-level metrics</h2>

              <div className="joint-gauge-header">
                <JointSelector
                  selectedJointIndex={selectedJointIndex}
                  onSelectJoint={setSelectedJointIndex}
                />
              </div>

              <div className="overview-gauge-grid">
                <GaugeCard
                  title="Temperature"
                  value={lastTelemetryUpdate === null || !selectedJoint ? null : selectedJoint.temperature}
                  unit="°C"
                  max={100}
                  decimals={1}
                  warningAt={70}
                  criticalAt={85}
                />

                <GaugeCard
                  title="Current"
                  value={lastTelemetryUpdate === null || !selectedJoint ? null : selectedJoint.current}
                  unit="A"
                  max={2}
                  decimals={1}
                  warningAt={1.4}
                  criticalAt={1.8}
                />

                <GaugeCard
                  title="Torque"
                  value={lastTelemetryUpdate === null || !selectedJoint ? null : Math.abs(selectedJoint.torque)}
                  unit="Nm"
                  max={jointTorqueGaugeMaxNm}
                  decimals={1}
                  warningAt={jointTorqueWarningNm}
                  criticalAt={jointTorqueCriticalNm}
                />
              </div>
            </section>

            <div className="diagnostics-card">
              <h2 className="metrics-section-title diagnostics-section-title">
                Diagnostics
              </h2>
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


              <div className="simulation-controls">
                <button
                  className="simulation-button simulation-button--warning"
                  onClick={() =>
                    setTelemetry((current) => ({
                      ...current,
                      temperature: 52.0,
                      robotPowerW: 450,
                      vibration: 0.22,
                    }))
                  }
                >
                  <TriangleAlert size={18} strokeWidth={2.2} aria-hidden="true" />
                  Simulate warning
                </button>

                <button
                  className="simulation-button simulation-button--critical"
                  onClick={() =>
                    setTelemetry((current) => ({
                      ...current,
                      temperature: 58.0,
                      robotPowerW: 560,
                      vibration: 0.38,
                    }))
                  }
                >
                  <CircleAlert size={18} strokeWidth={2.2} aria-hidden="true" />
                  Simulate critical
                </button>
              </div>
            </div>
          </section>
        )}

        {activePage === 'Missions' && (() => {
          const queuedMissions = mission?.queued_missions ?? []
          const activeMissions = mission?.status === 'EXECUTING' ? [mission] : []

          const today = new Date().toLocaleDateString('en-CA')

          const completedToday = completedMissions.filter((item) => {
            if (!item.completed_at) return false
            return new Date(item.completed_at).toLocaleDateString('en-CA') === today
          })

          const missionRows = [
            ...activeMissions,
            ...queuedMissions,
            ...completedMissions,
          ]

          const uniqueMissions = Array.from(
            new Map(missionRows.map((item) => [item.mission_id, item])).values()
          ).sort((a, b) => {
            const dateA = 'started_at' in a
              ? new Date(a.completed_at ?? a.started_at).getTime()
              : 0
            const dateB = 'started_at' in b
              ? new Date(b.completed_at ?? b.started_at).getTime()
              : 0
            return dateB - dateA
          })

          const visibleMissions =
            missionLimit === "all"
              ? uniqueMissions
              : uniqueMissions.slice(0, missionLimit)

          return (
            <section className="page-panel operations-page" aria-labelledby="missions-title">
              <div className="operations-page__heading operations-page__heading--centered">
                <div>
                  <h2 id="missions-title">Missions</h2>
                </div>
                <div className="fault-limit-control">
                  <span>Show</span>
                  <MetricSelector
                    className="metric-selector--compact"
                    value={String(missionLimit)}
                    onChange={(value) =>
                      setMissionLimit(
                        value === "all" ? "all" : (Number(value) as 10 | 20 | 50)
                      )
                    }
                    options={[
                      { value: "10", label: "10" },
                      { value: "20", label: "20" },
                      { value: "50", label: "50" },
                      { value: "all", label: "All" },
                    ]}
                  />
                  <span>latest missions</span>
                </div>
              </div>

              <div className="operations-summary-grid">
                <article>
                  <span>Active missions</span>
                  <strong>{activeMissions.length}</strong>
                </article>
                <article>
                  <span>Queued</span>
                  <strong>{queuedMissions.length}</strong>
                </article>
                <article>
                  <span>Completed today</span>
                  <strong>{completedToday.length}</strong>
                </article>
                <article>
                  <span>Failed</span>
                  <strong>—</strong>
                </article>
              </div>

              <div className="operations-table-wrap">
                <table className="operations-table">
                  <thead>
                    <tr>
                      <th>Mission</th>
                      <th>Robot</th>
                      <th>Destination</th>
                      <th>Created</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {uniqueMissions.length === 0 ? (
                      <tr>
                        <td colSpan={5}>No mission records available.</td>
                      </tr>
                    ) : (
                      visibleMissions.map((item) => {
                        const isQueued = item.status === 'QUEUED'
                        const isActive = item.status === 'EXECUTING'
                        const timestamp = 'started_at' in item ? item.started_at : null

                        return (
                          <tr key={item.mission_id}>
                            <td>
                              <strong>{item.mission_name}</strong>
                              <small>{item.mission_id}</small>
                            </td>
                            <td>
                              {'robot_id' in item
                                ? (item.robot_id === 'robot_01' ? 'Robot 01' : item.robot_id)
                                : 'Robot 01'}
                            </td>
                            <td>{item.destination}</td>
                            <td>
                              {timestamp
                                ? new Date(timestamp).toLocaleTimeString('en-GB', {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })
                                : '—'}
                            </td>
                            <td>
                              <span className={`task-status ${isActive
                                ? 'task-status--executing'
                                : isQueued
                                  ? 'task-status--queued'
                                  : 'task-status--complete'
                                }`}>
                                {isActive ? 'Executing' : isQueued ? 'Queued' : 'Completed'}
                              </span>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <p className="operations-note">
                Live mission state and completed mission history from the ROS2 backend.
                Failed mission tracking is not currently implemented.
              </p>
            </section>
          )
        })()}


        {activePage === 'Tasks' && (
          <section className="page-panel operations-page" aria-labelledby="tasks-title">
            <div className="operations-page__heading">
              <div>
                <h2 id="tasks-title">Tasks</h2>
              </div>
            </div>

            {mission ? (
              <div className="task-detail-panel">
                <div className="task-detail-panel__top">
                  <div>
                    <span className="eyebrow">
                      ACTIVE MISSION · {mission.mission_id}
                    </span>
                    <h3>{mission.mission_name}</h3>
                    <p>
                      {mission.robot_id === 'robot_01' ? 'Robot 01' : mission.robot_id}
                      {' · '}{mission.destination}
                    </p>
                  </div>
                  <span className="task-status task-status--executing">
                    {mission.status}
                  </span>
                </div>

                <div className="task-detail-panel__meta">
                  <div>
                    <span>Current action</span>
                    <strong>{mission.current_action}</strong>
                  </div>
                  <div>
                    <span>Elapsed time</span>
                    <strong>
                      {Math.floor(mission.elapsed_seconds / 60)
                        .toString().padStart(2, '0')}:
                      {(mission.elapsed_seconds % 60)
                        .toString().padStart(2, '0')}
                    </strong>
                  </div>
                  <div>
                    <span>Progress</span>
                    <strong>{mission.progress}%</strong>
                  </div>
                </div>

                <div className="task-progress-track">
                  <div
                    className="task-progress-fill"
                    style={{ width: `${mission.progress}%` }}
                  />
                </div>

                <ol className="task-step-list task-step-list--detail">
                  {mission.steps.map((step) => (
                    <li
                      key={step.task_id}
                      className={
                        step.status === 'COMPLETED'
                          ? 'is-complete'
                          : step.status === 'ACTIVE'
                            ? 'is-active'
                            : 'is-pending'
                      }
                    >
                      <span>{step.id}</span>
                      <strong>{step.name}</strong>
                      <em>
                        {step.status === 'COMPLETED'
                          ? 'Completed'
                          : step.status === 'ACTIVE'
                            ? 'Active'
                            : 'Pending'}
                      </em>
                    </li>
                  ))}
                </ol>
              </div>
            ) : (
              <p>Waiting for active mission data from ROS 2...</p>
            )}

            <div className="fault-history-header">
              <h3 className="operations-subheading">Recent task executions</h3>

              <div className="fault-limit-control">
                <span>Show</span>
                <MetricSelector
                  className="metric-selector--compact"
                  value={String(taskLimit)}
                  onChange={(value) =>
                    setTaskLimit(
                      value === "all" ? "all" : (Number(value) as 10 | 20 | 50)
                    )
                  }
                  options={[
                    { value: "10", label: "10" },
                    { value: "20", label: "20" },
                    { value: "50", label: "50" },
                    { value: "all", label: "All" },
                  ]}
                />
                <span>latest tasks</span>
              </div>
            </div>

            <div className="operations-table-wrap">
              <table className="operations-table">
                <thead>
                  <tr>
                    <th>Task</th>
                    <th>Mission</th>
                    <th>Robot</th>
                    <th>Duration</th>
                    <th>Result</th>
                  </tr>
                </thead>
                <tbody>
                  {taskHistory.length === 0 ? (
                    <tr>
                      <td colSpan={5}>No completed task executions available.</td>
                    </tr>
                  ) : (
                    visibleTasks.map((task) => {
                      const duration =
                        task.started_at && task.completed_at
                          ? Math.max(
                            0,
                            Math.round(
                              (new Date(task.completed_at).getTime() -
                                new Date(task.started_at).getTime()) / 1000
                            )
                          )
                          : null

                      return (
                        <tr key={`${task.mission_id}-${task.task_id}`}>
                          <td><strong>{task.task_name}</strong></td>
                          <td>{task.mission_id}</td>
                          <td>
                            {task.robot_id === 'robot_01'
                              ? 'Robot 01'
                              : task.robot_id}
                          </td>
                          <td>
                            {duration === null
                              ? '—'
                              : `${Math.floor(duration / 60)
                                .toString().padStart(2, '0')}:${(duration % 60)
                                  .toString().padStart(2, '0')}`}
                          </td>
                          <td>
                            <span className="task-status task-status--complete">
                              Completed
                            </span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {activePage === 'Diagnostics' && (
          <section className="page-panel">
            <h2>Diagnostics</h2>

            <div className="telemetry-page-status">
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
              <div className="telemetry-range-control" role="group" aria-label="Telemetry time range">
                {[1, 5, 20].map((minutes) => (
                  <button
                    type="button"
                    key={minutes}
                    aria-pressed={telemetryRangeMinutes === minutes}
                    className={telemetryRangeMinutes === minutes ? 'active' : ''}
                    onClick={() => setTelemetryRangeMinutes(minutes)}
                  >
                    {minutes} min
                  </button>
                ))}
              </div>
            </div>

            <h2 className="metrics-section-title diagnostics-metrics-title">
              Robot status metrics
            </h2>

            <section>
              <h3>Temperature</h3>

              <div className="diagnostic-chart-with-load">
                <DiagnosticChart
                  data={chartData}
                  dataKey="temperature"
                  name="Temperature"
                  color="#ff765e"
                  gradientId="temperatureFill"
                  height={260}
                  yAxisWidth={60}
                  yDomain={[0, 100]}
                  yTicks={[0, 20, 40, 60, 80, 100]}
                  unit=" °C"
                  onResize={setTemperatureChartWidth}
                  xTickMode="all"
                  renderActiveDot={({ cx, cy, payload }) => (
                    <IndicatorBubble
                      cx={cx}
                      cy={cy}
                      chartWidth={temperatureChartWidth}
                      value={payload.temperature}
                      unit="°C"
                      bubbleColor="#a34f59"
                      pointColor="#ff765e"
                      decimals={1}
                    />
                  )}
                />
                <LoadStrip chartData={chartData} yAxisWidth={52} />

              </div>
            </section>

            <div className="diagnostic-small-charts">
              <section>
                <h3>Motor power</h3>

                <div className="diagnostic-chart-with-load">
                  <DiagnosticChart
                    data={chartData}
                    dataKey="robotPowerW"
                    name="Motor current"
                    color="#457b9d"
                    gradientId="currentFill"
                    height={180}
                    yAxisWidth={60}
                    yDomain={[0, 600]}
                    yTicks={[0, 100, 200, 300, 400, 500, 600]}
                    unit=" W"
                    onResize={setCurrentChartWidth}
                    xTickMode="ends-and-middle"
                    renderActiveDot={({ cx, cy, payload }) => (
                      <IndicatorBubble
                        cx={cx}
                        cy={cy}
                        chartWidth={currentChartWidth}
                        value={payload.robotPowerW}
                        unit="W"
                        bubbleColor="#457b9d"
                        pointColor="#457b9d"
                        decimals={0}
                        minY={8}
                      />
                    )}
                  />
                  <LoadStrip chartData={chartData} yAxisWidth={52} />

                </div>
              </section>

              <section>
                <h3>Vibration</h3>

                <div className="diagnostic-chart-with-load">
                  <DiagnosticChart
                    data={chartData}
                    dataKey="vibration"
                    name="Vibration"
                    color="#6a994e"
                    gradientId="vibrationFill"
                    height={180}
                    yAxisWidth={60}
                    yDomain={[0, 5]}
                    yTicks={[0, 1, 3, 5]}
                    yTickFormatter={(value) => `${value} mm/s`}
                    onResize={setVibrationChartWidth}
                    xTickMode="ends-and-middle"
                    renderActiveDot={({ cx, cy, payload }) => (
                      <IndicatorBubble
                        cx={cx}
                        cy={cy}
                        chartWidth={vibrationChartWidth}
                        value={payload.vibration}
                        unit="mm/s"
                        bubbleColor="#6a994e"
                        pointColor="#6a994e"
                        decimals={1}
                      />
                    )}
                  />
                  <LoadStrip chartData={chartData} yAxisWidth={52} />

                </div>
              </section>
            </div>

            <section className="joint-history-panel" aria-labelledby="joint-history-title">
              <div className="joint-history-panel__header">
                <h2 id="joint-history-title">Joint status</h2>

                <div
                  className={`joint-history-panel__toolbar ${isJointHistorySplit
                    ? 'joint-history-panel__toolbar--split'
                    : 'joint-history-panel__toolbar--single'
                    }`}
                >
                  <button
                    className="joint-history-panel__layout-toggle"
                    type="button"
                    aria-label={
                      isJointHistorySplit
                        ? 'Show one joint history chart'
                        : 'Split into two joint history charts'
                    }
                    aria-pressed={isJointHistorySplit}
                    onClick={() => setIsJointHistorySplit((current) => !current)}
                    title={isJointHistorySplit ? 'Show one chart' : 'Split into two charts'}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      {isJointHistorySplit ? (
                        <>
                          <rect x="4" y="5" width="16" height="14" rx="2" />
                          <path d="M8 5v14" />
                        </>
                      ) : (
                        <>
                          <rect x="3" y="5" width="18" height="14" rx="2" />
                          <path d="M12 5v14" />
                        </>
                      )}
                    </svg>
                  </button>

                  {!isJointHistorySplit && (
                    <div className="joint-history-panel__toolbar-controls">
                      {renderJointHistoryControls(
                        primaryJointHistory,
                        setPrimaryJointHistory
                      )}
                    </div>
                  )}
                </div>
              </div>

              {isJointHistorySplit ? (
                <div className="joint-history-panel__split-grid">
                  {renderJointHistoryChart(
                    primaryJointHistory,
                    setPrimaryJointHistory,
                    true
                  )}

                  {renderJointHistoryChart(
                    secondaryJointHistory,
                    setSecondaryJointHistory,
                    true
                  )}
                </div>
              ) : (
                <div className="joint-history-panel__single-chart">
                  {renderJointHistoryChart(
                    primaryJointHistory,
                    setPrimaryJointHistory
                  )}
                </div>
              )}
            </section>

            <section className="fault-history-section">
              <div className="fault-history-header">
                <h2>Fault history</h2>

                <div className="fault-limit-control">
                  <span>Show</span>
                  <MetricSelector
                    className="metric-selector--compact"
                    value={String(faultLimit)}
                    onChange={(value) =>
                      setFaultLimit(
                        value === "all" ? "all" : (Number(value) as 10 | 20 | 50)
                      )
                    }
                    options={[
                      { value: "10", label: "10" },
                      { value: "20", label: "20" },
                      { value: "50", label: "50" },
                      { value: "all", label: "All" },
                    ]}
                  />
                  <span>latest faults</span>
                </div>
              </div>

              {visibleFaults.length === 0 ? (
                <p>Waiting for diagnostic updates from ROS...</p>
              ) : (
                <div className="fault-history-table-frame">
                  <table className="fault-history-table fault-history-table-header">
                    <colgroup>
                      <col className="fault-col-time" />
                      <col className="fault-col-event" />
                      <col className="fault-col-status" />
                      <col className="fault-col-duration" />
                    </colgroup>
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Event</th>
                        <th>Status</th>
                        <th>Fault duration</th>
                      </tr>
                    </thead>
                  </table>

                  <div className="fault-history-date">
                    {visibleFaults.length > 0
                      ? new Date(visibleFaults[0].timestamp).toLocaleDateString()
                      : ""}
                  </div>

                  <div className="fault-history-scroll">
                    <table className="fault-history-table fault-history-table-body">
                      <colgroup>
                        <col className="fault-col-time" />
                        <col className="fault-col-event" />
                        <col className="fault-col-status" />
                        <col className="fault-col-duration" />
                      </colgroup>

                      <tbody>
                        {visibleFaults.map((entry, index) => (
                          <tr key={`fault-${entry.timestamp}-${index}`}>
                            <td>{new Date(entry.timestamp).toLocaleTimeString()}</td>
                            <td>{entry.event}</td>
                            <td>
                              <span className={`fault-status ${entry.status.toLowerCase()}`}>
                                {entry.status === "WARNING" && (
                                  <span className="fault-status-icon">
                                    <TriangleAlert size={18} strokeWidth={2.2} />
                                  </span>
                                )}
                                {entry.status === "CRITICAL" && (
                                  <span className="fault-status-icon">
                                    <CircleAlert size={18} strokeWidth={2.2} />
                                  </span>
                                )}
                                {entry.status === "OK" && (
                                  <span className="fault-status-icon">
                                    <CircleCheck size={18} strokeWidth={2.2} />
                                  </span>
                                )}
                                {entry.status}
                              </span>
                            </td>
                            <td>
                              {entry.faultDuration === null
                                ? "—"
                                : `${Math.floor(entry.faultDuration / 60000)} min ${Math.floor(
                                  (entry.faultDuration % 60000) / 1000
                                )} sec`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </section>
          </section>
        )}

        {activePage === 'Telemetry' && (
          <section className="page-panel telemetry-page"
            aria-labelledby="telemetry-page-title">
            <h2 id="telemetry-page-title">Telemetry</h2>

            <div className="telemetry-page-status telemetry-page-status--left">
              <div className="telemetry-page-status__indicator">
                <span
                  className={`telemetry-live-dot ${lastTelemetryUpdate && !telemetryIsStale
                    ? "is-live"
                    : "is-stale"
                    }`}
                  aria-hidden="true"
                />
                <strong>
                  {lastTelemetryUpdate === null
                    ? "WAITING"
                    : telemetryIsStale
                      ? "STALE"
                      : "LIVE"}
                </strong>
              </div>

              <span className="telemetry-last-update">
                {lastTelemetryUpdate
                  ? `Last update ${lastTelemetryUpdate.toLocaleTimeString()}`
                  : "Waiting for telemetry from ROS"}
              </span>
            </div>

            <h2 className="metrics-section-title">Robot operating metrics</h2>

            <div className="telemetry-overview-grid">
              {telemetryMetrics.map((metric) => {
                const isWarning = metric.value >= metric.warningAt;

                return (
                  <article
                    className={`telemetry-value-tile ${isWarning ? "is-warning" : ""}`}
                    key={metric.title}
                  >
                    <div className="telemetry-value-tile__heading">
                      <h3>{metric.title}</h3>
                      <strong className={isWarning ? "is-warning" : "is-normal"}>
                        {isWarning ? "WARNING" : "NORMAL"}
                      </strong>
                    </div>

                    <div className="telemetry-value-tile__value">
                      {metric.value.toFixed(metric.decimals)}
                      <span>{metric.unit}</span>
                    </div>
                  </article>
                );
              })}
            </div>

            <div className="telemetry-state-card telemetry-state-card--mobile">
              <div className="telemetry-state-row">
                <span>Robot state</span>
                <strong className={
                  telemetry.state === "RUNNING"
                    ? "is-normal"
                    : telemetry.state === "FAULT" ||
                      telemetry.state === "EMERGENCY_STOP"
                      ? "is-critical"
                      : "is-warning"
                }>
                  {telemetry.state}
                </strong>
              </div>

              <div className="telemetry-state-row">
                <span>Servo state</span>
                <strong className={
                  telemetry.servoState === "ON" ? "is-normal" : "is-warning"
                }>
                  {telemetry.servoState}
                </strong>
              </div>

              <div className="telemetry-state-row">
                <span>Load mode</span>
                <strong className="is-neutral">{latestLoadMode}</strong>
              </div>
            </div>

            <section className="telemetry-joints-section">
              <div className="telemetry-joints-header">
                <h2 className="metrics-section-title">Joint status</h2>

                <StatusBadge
                  status={jointStatus}
                  label={jointStatusLabel}
                />
              </div>

              <div className="telemetry-joint-groups">
                <div className="telemetry-joint-group">
                  <h4>Arm <span>Joints 1–3</span></h4>

                  <div className="telemetry-joint-grid">
                    {telemetry.joints.slice(0, 3).map((joint) => (
                      <JointTelemetryTile key={joint.name} joint={joint} />
                    ))}
                  </div>
                </div>

                <div className="telemetry-joint-group">
                  <h4>Wrist <span>Joints 4–6</span></h4>

                  <div className="telemetry-joint-grid">
                    {telemetry.joints.slice(3, 6).map((joint) => (
                      <JointTelemetryTile key={joint.name} joint={joint} />
                    ))}
                  </div>
                </div>
              </div>
            </section>
          </section>
        )}

        {
          activePage === 'Settings' && (
            <section className="page-panel">
              <h2>Settings</h2>
              <p className="settings-saved" role="status">
                Settings are saved automatically in this browser. They only affect ROS demo diagnostics after you apply them.
              </p>

              <section
                className="demo-threshold-controls"
                aria-labelledby="demo-threshold-title"
              >
                <div className="demo-threshold-copy">
                  <span className="demo-feature-tag">DEMO FEATURE</span>

                  <h3 id="demo-threshold-title">
                    Temporary ROS warning thresholds
                  </h3>

                  <p>
                    These thresholds change warning diagnostics only. They do not
                    change robot motion, controller behavior, or safety limits.
                    ROS restores its baseline automatically after 15 minutes.
                  </p>
                </div>

                <div className="demo-threshold-status" role="status">
                  <span className="demo-threshold-status__indicator" />
                  {demoThresholdStatus?.active
                    ? 'Temporary thresholds active · backend restore in ' +
                    Math.floor(demoSecondsRemaining / 60) +
                    'm ' +
                    (demoSecondsRemaining % 60) +
                    's'
                    : demoThresholdStatus
                      ? 'Baseline thresholds active in ROS.'
                      : 'Waiting for ROS monitor status.'}
                </div>

                <div className="settings-list">
                  <label className="setting-row">
                    <span>
                      <strong>Temperature warning</strong>
                      <small>Temperature in degrees Celsius</small>
                    </span>
                    <span className="setting-input">
                      <NumberStepper
                        label="Temperature warning"
                        value={alertThresholds.temperature}
                        step={1}
                        onChange={(temperature) =>
                          setAlertThresholds({ ...alertThresholds, temperature })
                        }
                      />
                      <span className="setting-input__unit">°C</span>
                    </span>
                  </label>

                  <label className="setting-row">
                    <span>
                      <strong>Robot power warning</strong>
                      <small>Robot electrical power in watts</small>
                    </span>
                    <span className="setting-input">
                      <NumberStepper
                        label="Robot power warning"
                        value={alertThresholds.robotPowerW}
                        max={1000}
                        step={1}
                        onChange={(robotPowerW) =>
                          setAlertThresholds({ ...alertThresholds, robotPowerW })
                        }
                      />
                      <span className="setting-input__unit">W</span>
                    </span>
                  </label>

                  <label className="setting-row">
                    <span>
                      <strong>Vibration warning</strong>
                      <small>Vibration level in mm/s</small>
                    </span>
                    <span className="setting-input">
                      <NumberStepper
                        label="Vibration warning"
                        value={alertThresholds.vibration}
                        step={0.01}
                        onChange={(vibration) =>
                          setAlertThresholds({ ...alertThresholds, vibration })
                        }
                      />
                      <span className="setting-input__unit">mm/s</span>
                    </span>
                  </label>
                </div>
                <div className="demo-threshold-actions">
                  <button
                    type="button"
                    className="control-button control-button--servo"
                    onClick={() =>
                      sendDemoThresholdCommand({
                        action: 'apply',
                        thresholds: alertThresholds,
                        timeout_seconds: 900,
                      })
                    }
                  >
                    Apply to ROS for 15 minutes
                  </button>

                  <button
                    type="button"
                    className="control-button control-button--servo"
                    onClick={() =>
                      sendDemoThresholdCommand({ action: 'restore' })
                    }
                  >
                    Restore ROS baseline now
                  </button>
                </div>
              </section>
            </section>
          )
        }
      </main >


      {isStopConfirmationOpen && (
        <div className="confirmation-overlay">
          <div
            className="confirmation-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="stop-modal-title"
            aria-describedby="stop-modal-description"
          >
            <div className="confirmation-modal__header">
              <div className="confirmation-modal__title">
                <TriangleAlert size={40} strokeWidth={2.2} aria-hidden="true" />
                <h2 id="stop-modal-title">Stop robot?</h2>
              </div>

              <button
                type="button"
                className="confirmation-modal__close"
                aria-label="Close confirmation"
                onClick={() => setIsStopConfirmationOpen(false)}
              >
                ×
              </button>
            </div>

            <p id="stop-modal-description">
              The robot will stop its motion and go to a safe
              state. Do you want to continue?
            </p>

            <div className="confirmation-modal__actions">
              <button
                type="button"
                className="confirmation-modal__cancel"
                autoFocus
                onClick={() => setIsStopConfirmationOpen(false)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="confirmation-modal__confirm"
                onClick={() => {
                  stopRobot()
                  setIsStopConfirmationOpen(false)
                }}
              >
                <Square size={22} strokeWidth={2.2} aria-hidden="true" />
                <span>Stop Robot</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div >
  )
}

export default App