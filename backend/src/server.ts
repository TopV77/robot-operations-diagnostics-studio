console.log("CHECKPOINT 1: server.ts loaded");

import express from "express";
import cors from "cors";
import http from "node:http";
import {
    WebSocket,
    WebSocketServer,
} from "ws";

console.log("CHECKPOINT 2: imports completed");

import {
    robotEvents,
    getRosConnectionStatus,
    getLatestTelemetry,
    getLatestDiagnostics,
} from "./ros-bridge.js";

console.log("CHECKPOINT 3: ROS bridge imported");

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

wss.on("connection", (socket) => {
    console.log("Frontend connected to API stream");

    if (getLatestTelemetry()) {
        socket.send(JSON.stringify({
            type: "telemetry",
            data: getLatestTelemetry(),
        }));
    }

    if (getLatestDiagnostics()) {
        socket.send(JSON.stringify({
            type: "diagnostics",
            data: getLatestDiagnostics(),
        }));
    }

    socket.on("close", () => {
        console.log("Frontend disconnected from API stream");
    });
});

robotEvents.on("update", (event) => {
    const message = JSON.stringify(event);

    wss.clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(message);
        }
    });
});

const PORT = Number(process.env.PORT || 3001);

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Robot API running on port ${PORT}`);
    console.log(`REST API: http://localhost:${PORT}/api`);
    console.log(`Live stream: ws://localhost:${PORT}/api/stream`);
});
