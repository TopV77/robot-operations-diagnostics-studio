// @ts-ignore -- ROSLIB 2.1.0 declaration resolution issue
import { Ros, Topic } from "roslib";
import { EventEmitter } from "node:events";

export type RobotEventType =
    | "telemetry"
    | "diagnostics";

export interface RobotEvent {
    type: RobotEventType;
    data: Record<string, any>;
}

const ROSBRIDGE_URL =
    process.env.ROSBRIDGE_URL || "ws://192.168.64.2:9090";

export const robotEvents = new EventEmitter();

let rosConnected = false;

let latestTelemetry: Record<string, any> | null = null;
let latestDiagnostics: Record<string, any> | null = null;

export const ros = new Ros({
    url: ROSBRIDGE_URL,
});

ros.on("connection", () => {
    rosConnected = true;
    console.log("Connected to ROS 2:", ROSBRIDGE_URL);
});

ros.on("error", (error: unknown) => {
    console.error("ROS connection error:", error);
});

ros.on("close", () => {
    rosConnected = false;
    console.log("ROS connection closed");
});

const telemetryTopic = new Topic({
    ros,
    name: "/robot/telemetry",
    messageType: "std_msgs/msg/String",
});

telemetryTopic.subscribe((message: any) => {
    try {
        const data = JSON.parse(message.data);

        const telemetry = {
            ...JSON.parse(message.data),
            receivedAt: new Date().toISOString(),
        };

        latestTelemetry = telemetry;

        robotEvents.emit("update", {
            type: "telemetry",
            data: telemetry,
        } satisfies RobotEvent);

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

diagnosticsTopic.subscribe((message: any) => {
    try {
        const data = JSON.parse(message.data);

        const diagnostics = {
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

export function getRosConnectionStatus() {
    return rosConnected;
}

export function getLatestTelemetry() {
    return latestTelemetry;
}

export function getLatestDiagnostics() {
    return latestDiagnostics;
}