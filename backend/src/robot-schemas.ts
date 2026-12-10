import { z } from "zod";

export const JointTelemetrySchema = z.object({
    name: z.string(),
    state: z.string(),
    health_state: z.string(),
    health_metric: z.enum(["vibration", "torque"]).nullable(), load: z.number(),
    temperature: z.number(),
    current: z.number(),
    torqueNm: z.number(),
    vibration: z.number(),
});

export const RobotTelemetrySchema = z.object({
    robot_id: z.string(),
    load_mode: z.string(),
    state: z.string(),
    temperature: z.number(),
    robot_power_w: z.number(),
    vibration: z.number(),
    timestamp: z.number(),
    servo_state: z.string(),
    joints: z.array(JointTelemetrySchema),
});

export const RobotDiagnosticsSchema = z.object({
    robot_id: z.string(),
    status: z.string(),
    faults: z.array(z.string()),
    temperature: z.number(),
    robot_power_w: z.number(),
    vibration: z.number(),
    demo_thresholds: z.object({
        temperature: z.number(),
        robot_power_w: z.number(),
        vibration: z.number(),
    }),
    demo_only: z.boolean(),
});