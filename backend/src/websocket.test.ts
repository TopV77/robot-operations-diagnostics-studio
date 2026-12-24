
import { before, after, describe, it } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { WebSocket } from "ws";

import { createRobotServer } from "./app.js";
import type {
    RobotTelemetry,
    RobotDiagnostics,
    RobotEvent,
} from "./ros-bridge.js";

const robotEvents = new EventEmitter();

const mockTelemetry: RobotTelemetry = {
    robot_id: "robot_01",
    load_mode: "HEAVY",
    state: "RUNNING",
    temperature: 35.67,
    robot_power_w: 458,
    vibration: 0.398,
    timestamp: 1244,
    servo_state: "ON",
    joints: Array.from({ length: 6 }, (_, index) => ({
        name: `Joint ${index + 1}`,
        state: "ON",
        health_state: "NORMAL",
        health_metric: null,
        load: 50,
        temperature: 35,
        current: 1,
        torqueNm: 100,
        vibration: 0.2,
    })),
    receivedAt: new Date().toISOString(),
};

const mockDiagnostics: RobotDiagnostics = {
    robot_id: "robot_01",
    status: "OK",
    faults: [],
    temperature: 35.03,
    robot_power_w: 80,
    vibration: 0.051,
    demo_thresholds: {
        temperature: 70,
        robot_power_w: 400,
        vibration: 0.3,
    },
    demo_only: true,
    receivedAt: new Date().toISOString(),
};

const robotServer = createRobotServer({
    robotEvents,
    getRosConnectionStatus: () => true,
    getLatestTelemetry: () => mockTelemetry,
    getLatestDiagnostics: () => mockDiagnostics,
    getLatestDemoThresholdStatus: () => null,
    publishDemoThresholdCommand: () => { },
    getLatestMissionState: () => null,
    getCurrentMission: () => null,
    getQueuedMissions: () => [],
    getMissionHistory: () => [],
    getTaskHistory: () => [],
});

let WS_URL = "";

before(async () => {
    await new Promise<void>((resolve, reject) => {
        robotServer.server.once("error", reject);

        robotServer.server.listen(0, "127.0.0.1", resolve);
    });

    const address = robotServer.server.address();

    if (!address || typeof address === "string") {
        throw new Error("Could not determine test server address");
    }

    WS_URL = `ws://127.0.0.1:${address.port}/api/stream`;
});

after(async () => {
    robotServer.dispose();

    await new Promise<void>((resolve) => {
        robotServer.wss.close(() => resolve());
    });

    await new Promise<void>((resolve, reject) => {
        robotServer.server.close((error) => {
            if (error) reject(error);
            else resolve();
        });
    });
});

describe("Robot WebSocket API", () => {

    it("sends the latest telemetry and diagnostics on connection", async () => {
        const socket = new WebSocket(WS_URL);

        const openPromise = once(socket, "open");

        const messagesPromise = new Promise<any[]>((resolve, reject) => {
            const messages: any[] = [];

            const onMessage = (data: Buffer) => {
                messages.push(JSON.parse(data.toString()));

                if (messages.length === 2) {
                    socket.off("message", onMessage);
                    resolve(messages);
                }
            };

            socket.on("message", onMessage);
            socket.once("error", reject);
        });

        try {
            await openPromise;

            const messages = await messagesPromise;

            const telemetryMessage = messages.find(
                (message) => message.type === "telemetry"
            );

            const diagnosticsMessage = messages.find(
                (message) => message.type === "diagnostics"
            );

            assert.ok(telemetryMessage);
            assert.ok(diagnosticsMessage);

            assert.equal(telemetryMessage.data.robot_id, "robot_01");
            assert.equal(diagnosticsMessage.data.robot_id, "robot_01");
        } finally {
            if (socket.readyState !== WebSocket.CLOSED) {
                const closed = once(socket, "close");
                socket.close();
                await closed;
            }
        }
    });


    it("broadcasts new telemetry updates to connected clients", async () => {
        const socket = new WebSocket(WS_URL);

        const openPromise = once(socket, "open");
        const telemetryPromise = once(socket, "message");
        const diagnosticsPromise = once(socket, "message");

        await openPromise;

        // Consume the initial snapshot.
        await Promise.all([
            telemetryPromise,
            diagnosticsPromise,
        ]);

        const updatePromise = once(socket, "message");

        const update: RobotEvent = {
            type: "telemetry",
            data: {
                ...mockTelemetry,
                temperature: 42,
                receivedAt: new Date().toISOString(),
            },
        };

        robotEvents.emit("update", update);

        const [messageArgs] = await updatePromise;
        const message = JSON.parse(messageArgs.toString());

        assert.equal(message.type, "telemetry");
        assert.equal(message.data.temperature, 42);

        const closed = once(socket, "close");
        socket.close();
        await closed;
    });
});