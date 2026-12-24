
// @ts-ignore -- ROSLIB 2.1.0 declaration resolution issue
import { Ros, Topic } from "roslib";
import { EventEmitter } from "node:events";

import {
    RobotTelemetrySchema,
    RobotDiagnosticsSchema,
} from "./robot-schemas.js";

export interface JointTelemetry {
    name: string;
    state: string;
    health_state: string;
    health_metric: "vibration" | "torque" | null;
    load: number;
    temperature: number;
    current: number;
    torqueNm: number;
    vibration: number;
}

export interface RobotTelemetry {
    robot_id: string;
    load_mode: string;
    state: string;
    temperature: number;
    robot_power_w: number;
    vibration: number;
    timestamp: number;
    servo_state: string;
    joints: JointTelemetry[];
    receivedAt: string;
}

export interface RobotDiagnostics {
    robot_id: string;
    status: string;
    faults: string[];
    temperature: number;
    robot_power_w: number;
    vibration: number;
    demo_thresholds: {
        temperature: number;
        robot_power_w: number;
        vibration: number;
    };
    demo_only: boolean;
    receivedAt: string;
}

export interface DemoThresholdStatus {
    demo_only: boolean;
    active: boolean;
    thresholds: {
        temperature: number;
        robotPowerW: number;
        vibration: number;
    };
    baseline: {
        temperature: number;
        robotPowerW: number;
        vibration: number;
    };
    seconds_remaining: number;
}

export interface MissionStep {
    id: number;
    task_id: string;
    name: string;
    status: "COMPLETED" | "ACTIVE" | "PENDING";
}

export interface QueuedMission {
    mission_id: string;
    mission_name: string;
    destination: string;
    status: "QUEUED";
}

export interface MissionState {
    robot_id: string;
    mission_id: string;
    mission_name: string;
    status: "EXECUTING" | "COMPLETED";
    destination: string;
    started_at: string;
    completed_at: string | null;
    elapsed_seconds: number;
    progress: number;
    current_step: number;
    total_steps: number;
    current_action: string;
    steps: MissionStep[];
    queued_missions: QueuedMission[];
}

export type RobotEvent =
    | {
        type: "telemetry";
        data: RobotTelemetry;
    }
    | {
        type: "diagnostics";
        data: RobotDiagnostics;
    }
    | {
        type: "demo_threshold_status";
        data: DemoThresholdStatus;
    }
    | {
        type: "mission_state";
        data: MissionState;
    };

const ROSBRIDGE_URL =
    process.env.ROSBRIDGE_URL || "ws://192.168.64.2:9090";

const RECONNECT_DELAY_MS = 3000;

let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnecting = false;
let rosConnected = false;
let demoThresholdStatusSubscribed = false;

export const robotEvents = new EventEmitter();

export const ros = new Ros({
    url: ROSBRIDGE_URL,
});

let latestTelemetry: RobotTelemetry | null = null;
let latestDiagnostics: RobotDiagnostics | null = null;
let latestDemoThresholdStatus: DemoThresholdStatus | null = null;
let latestMissionState: MissionState | null = null;

const telemetryTopic = new Topic({
    ros,
    name: "/robot/telemetry",
    messageType: "std_msgs/msg/String",
});

const diagnosticsTopic = new Topic({
    ros,
    name: "/robot/diagnostics",
    messageType: "std_msgs/msg/String",
});

const demoThresholdStatusTopic = new Topic({
    ros,
    name: "/robot/demo_threshold_status",
    messageType: "std_msgs/msg/String",
});

const demoThresholdCommandTopic = new Topic({
    ros,
    name: "/robot/demo_thresholds",
    messageType: "std_msgs/msg/String",
});

const missionStateTopic = new Topic({
    ros,
    name: "/robot/mission_state",
    messageType: "std_msgs/msg/String",
});

function handleDemoThresholdStatus(message: { data: string }): void {
    try {
        const status = JSON.parse(message.data) as DemoThresholdStatus;

        latestDemoThresholdStatus = status;

        robotEvents.emit("update", {
            type: "demo_threshold_status",
            data: status,
        } satisfies RobotEvent);

    } catch (error) {
        console.error("Invalid demo threshold status:", error);
    }
}

function scheduleReconnect(): void {
    if (reconnecting || reconnectTimer) {
        return;
    }

    reconnecting = true;

    reconnectTimer = setTimeout(async () => {
        reconnectTimer = null;

        try {
            console.log("Attempting ROS 2 reconnection...");
            await ros.connect(ROSBRIDGE_URL);
        } catch (error) {
            console.error("ROS reconnection attempt failed:", error);
        } finally {
            reconnecting = false;
        }
    }, RECONNECT_DELAY_MS);
}

ros.on("connection", () => {
    rosConnected = true;
    reconnecting = false;

    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }

    console.log("Connected to ROS 2:", ROSBRIDGE_URL);

    if (!demoThresholdStatusSubscribed) {
        demoThresholdStatusTopic.subscribe(handleDemoThresholdStatus);
        demoThresholdStatusSubscribed = true;
    }

    demoThresholdCommandTopic.publish({
        data: JSON.stringify({ action: "status" }),
    });
});

ros.on("error", (error: unknown) => {
    console.error("ROS connection error:", error);
});

ros.on("close", () => {
    rosConnected = false;

    latestTelemetry = null;
    latestDiagnostics = null;
    latestDemoThresholdStatus = null;
    latestMissionState = null;

    console.log("ROS connection closed");

    scheduleReconnect();
});

telemetryTopic.subscribe((message: { data: string }) => {
    try {
        const result = RobotTelemetrySchema.safeParse(
            JSON.parse(message.data)
        );

        if (!result.success) {
            console.error(
                "Invalid telemetry data:",
                result.error.issues
            );
            return;
        }

        const telemetry: RobotTelemetry = {
            ...result.data,
            receivedAt: new Date().toISOString(),
        };

        latestTelemetry = telemetry;

        robotEvents.emit("update", {
            type: "telemetry",
            data: telemetry,
        } satisfies RobotEvent);
    } catch (error) {
        console.error("Invalid telemetry message:", error);
    }
});

diagnosticsTopic.subscribe((message: { data: string }) => {
    try {
        const result = RobotDiagnosticsSchema.safeParse(
            JSON.parse(message.data)
        );

        if (!result.success) {
            console.error(
                "Invalid diagnostics data:",
                result.error.issues
            );
            return;
        }

        const diagnostics: RobotDiagnostics = {
            ...result.data,
            receivedAt: new Date().toISOString(),
        };

        latestDiagnostics = diagnostics;

        robotEvents.emit("update", {
            type: "diagnostics",
            data: diagnostics,
        } satisfies RobotEvent);
    } catch (error) {
        console.error("Invalid diagnostics message:", error);
    }
});

missionStateTopic.subscribe((message: { data: string }) => {
    try {
        const mission = JSON.parse(message.data) as MissionState;

        latestMissionState = mission;

        robotEvents.emit("update", {
            type: "mission_state",
            data: mission,
        } satisfies RobotEvent);

    } catch (error) {
        console.error("Invalid mission state message:", error);
    }
});

export function publishDemoThresholdCommand(
    command: Record<string, unknown>
): void {
    if (!rosConnected) {
        console.error(
            "Cannot publish demo threshold command: ROS disconnected"
        );
        return;
    }

    demoThresholdCommandTopic.publish({
        data: JSON.stringify(command),
    });
}

export function getLatestDemoThresholdStatus(): DemoThresholdStatus | null {
    return latestDemoThresholdStatus;
}

export function getLatestMissionState(): MissionState | null {
    return latestMissionState;
}

export function getRosConnectionStatus(): boolean {
    return rosConnected;
}

export function getLatestTelemetry(): RobotTelemetry | null {
    return latestTelemetry;
}

export function getLatestDiagnostics(): RobotDiagnostics | null {
    return latestDiagnostics;
}