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

export type RobotEvent =
    | {
        type: "telemetry";
        data: RobotTelemetry;
    }
    | {
        type: "diagnostics";
        data: RobotDiagnostics;
    };

const ROSBRIDGE_URL =
    process.env.ROSBRIDGE_URL || "ws://192.168.64.2:9090";

const RECONNECT_DELAY_MS = 3000;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
let reconnecting = false;

export const robotEvents = new EventEmitter();

let rosConnected = false;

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

let latestTelemetry: RobotTelemetry | null = null;
let latestDiagnostics: RobotDiagnostics | null = null;

export const ros = new Ros({
    url: ROSBRIDGE_URL,
});

ros.on("connection", () => {
    rosConnected = true;
    reconnecting = false;

    if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
    }

    console.log("Connected to ROS 2:", ROSBRIDGE_URL);
});

ros.on("error", (error: unknown) => {
    console.error("ROS connection error:", error);
});

ros.on("close", () => {
    rosConnected = false;

    // Do not expose old data as current after disconnection.
    latestTelemetry = null;
    latestDiagnostics = null;

    console.log("ROS connection closed");
    scheduleReconnect();
});

const telemetryTopic = new Topic({
    ros,
    name: "/robot/telemetry",
    messageType: "std_msgs/msg/String",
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

        const data = result.data;
        const telemetry: RobotTelemetry = {
            ...data,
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

const diagnosticsTopic = new Topic({
    ros,
    name: "/robot/diagnostics",
    messageType: "std_msgs/msg/String",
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

        const data = result.data;
        const diagnostics: RobotDiagnostics = {
            ...data,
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

export function getRosConnectionStatus(): boolean {
    return rosConnected;
}

export function getLatestTelemetry(): RobotTelemetry | null {
    return latestTelemetry;
}

export function getLatestDiagnostics(): RobotDiagnostics | null {
    return latestDiagnostics;
}