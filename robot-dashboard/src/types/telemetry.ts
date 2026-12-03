export interface JointTelemetry {
    name: string;
    state: string;
    health_state?: string;
    health_metric?: string | null;
    load: number;
    temperature: number;
    current: number;
    torque: number;
    vibration: number;
}