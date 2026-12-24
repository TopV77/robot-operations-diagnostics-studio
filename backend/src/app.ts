import express from "express";
import cors from "cors";
import http from "node:http";
import {
    WebSocket,
    WebSocketServer,
} from "ws";

import type { EventEmitter } from "node:events";
import type {
    RobotTelemetry,
    RobotDiagnostics,
    RobotEvent,
    DemoThresholdStatus,
    MissionState,
    QueuedMission,
} from "./ros-bridge.js";

import type { TaskExecution } from "./mission-store.js";

export interface RobotServerDependencies {
    robotEvents: EventEmitter;
    getRosConnectionStatus: () => boolean;
    getLatestTelemetry: () => RobotTelemetry | null;
    getLatestDiagnostics: () => RobotDiagnostics | null;
    getLatestDemoThresholdStatus: () => DemoThresholdStatus | null;
    publishDemoThresholdCommand: (command: Record<string, unknown>) => void;
    getCurrentMission: () => MissionState | null;
    getQueuedMissions: () => QueuedMission[];
    getMissionHistory: () => MissionState[];
    getTaskHistory: () => TaskExecution[];
    getLatestMissionState: () => MissionState | null;
}

export function createRobotServer(
    dependencies: RobotServerDependencies
) {
    const {
        robotEvents,
        getRosConnectionStatus,
        getLatestTelemetry,
        getLatestDiagnostics,
        getLatestDemoThresholdStatus,
        publishDemoThresholdCommand,
        getCurrentMission,
        getQueuedMissions,
        getMissionHistory,
        getTaskHistory,
        getLatestMissionState,
    } = dependencies;

    const app = express();

    app.use(cors());
    app.use(express.json());

    const server = http.createServer(app);

    const wss = new WebSocketServer({
        server,
        path: "/api/stream",
    });

    app.get("/api/health", (_req, res) => {
        const telemetry = getLatestTelemetry();

        const receivedAt = telemetry?.receivedAt
            ? new Date(telemetry.receivedAt).getTime()
            : null;

        const ageMs = receivedAt !== null
            ? Date.now() - receivedAt
            : null;

        res.json({
            api: "online",
            rosConnected: getRosConnectionStatus(),
            telemetryAvailable: telemetry !== null,
            telemetryStale: ageMs === null || ageMs > 5000,
            telemetryAgeMs: ageMs,
        });
    });

    app.get("/api/robots", (_req, res) => {
        const telemetry = getLatestTelemetry();

        if (!telemetry) {
            return res.json([]);
        }

        res.json([
            {
                id: telemetry.robot_id,
                state: telemetry.state,
                loadMode: telemetry.load_mode,
            },
        ]);
    });

    app.get("/api/robots/:id/telemetry", (req, res) => {
        const telemetry = getLatestTelemetry();

        if (!telemetry || telemetry.robot_id !== req.params.id) {
            return res.status(404).json({
                error: "Robot telemetry not available",
            });
        }

        res.json(telemetry);
    });

    app.get("/api/robots/:id/diagnostics", (req, res) => {
        const diagnostics = getLatestDiagnostics();

        if (!diagnostics || diagnostics.robot_id !== req.params.id) {
            return res.status(404).json({
                error: "Robot diagnostics not available",
            });
        }

        res.json(diagnostics);
    });

    app.get("/api/robots/:id/mission", (req, res) => {
        const mission = getCurrentMission();

        if (!mission || mission.robot_id !== req.params.id) {
            return res.status(404).json({
                error: "Current mission not available",
            });
        }

        res.json(mission);
    });

    app.get("/api/robots/:id/missions/queue", (req, res) => {
        const latestMission = getLatestMissionState();

        if (!latestMission || latestMission.robot_id !== req.params.id) {
            return res.status(404).json({
                error: "Robot mission data not available",
            });
        }

        res.json(getQueuedMissions());
    });

    app.get("/api/robots/:id/missions/history", (req, res) => {
        const latestMission = getLatestMissionState();

        if (!latestMission || latestMission.robot_id !== req.params.id) {
            return res.status(404).json({
                error: "Robot mission data not available",
            });
        }

        res.json(getMissionHistory());
    });

    app.get("/api/robots/:id/tasks/history", (req, res) => {
        const latestMission = getLatestMissionState();

        if (!latestMission || latestMission.robot_id !== req.params.id) {
            return res.status(404).json({
                error: "Robot task data not available",
            });
        }

        res.json(getTaskHistory());
    });

    app.post("/api/demo-thresholds", (req, res) => {
        const command = req.body;

        if (!command || !["apply", "restore", "status"].includes(command.action)) {
            return res.status(400).json({
                error: "Invalid demo threshold command",
            });
        }

        publishDemoThresholdCommand(command);

        res.json({
            success: true,
            message: "Command sent to ROS",
        });
    });

    wss.on("connection", (socket) => {
        console.log("Frontend connected to API stream");

        const telemetry = getLatestTelemetry();
        const diagnostics = getLatestDiagnostics();

        if (telemetry) {
            socket.send(JSON.stringify({
                type: "telemetry",
                data: telemetry,
            }));
        }

        if (diagnostics) {
            socket.send(JSON.stringify({
                type: "diagnostics",
                data: diagnostics,
            }));
        }

        const demoThresholdStatus = getLatestDemoThresholdStatus();

        if (demoThresholdStatus) {
            socket.send(JSON.stringify({
                type: "demo_threshold_status",
                data: demoThresholdStatus,
            }));
        }

        const mission = getLatestMissionState();

        if (mission) {
            socket.send(JSON.stringify({
                type: "mission_state",
                data: mission,
            }));
        }

        socket.on("close", () => {
            console.log("Frontend disconnected from API stream");
        });
    });

    const broadcastUpdate = (event: RobotEvent) => {
        const message = JSON.stringify(event);

        wss.clients.forEach((client) => {
            if (client.readyState === WebSocket.OPEN) {
                client.send(message);
            }
        });
    };

    robotEvents.on("update", broadcastUpdate);

    return {
        app,
        server,
        wss,
        dispose() {
            robotEvents.off("update", broadcastUpdate);
        },
    };
}