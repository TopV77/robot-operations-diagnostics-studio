import type { MissionState } from "./ros-bridge.js";

export interface TaskExecution {
    robot_id: string;
    mission_id: string;
    task_id: string;
    task_name: string;
    status: "ACTIVE" | "COMPLETED";
    started_at: string | null;
    completed_at: string | null;
}

export class MissionStore {
    private static readonly MAX_MISSION_HISTORY = 500;
    private static readonly MAX_TASK_HISTORY = 2000;

    private currentMission: MissionState | null = null;
    private queuedMissions: MissionState["queued_missions"] = [];

    private missionHistory: MissionState[] = [];
    private taskHistory: TaskExecution[] = [];

    private recordedMissionIds = new Set<string>();
    private recordedTasks = new Map<string, TaskExecution>();

    update(state: MissionState): void {
        this.queuedMissions = state.queued_missions ?? [];

        // Record task execution transitions.
        for (const step of state.steps) {
            const key = `${state.mission_id}:${step.task_id}`;
            let task = this.recordedTasks.get(key);

            if (!task && step.status !== "PENDING") {
                task = {
                    robot_id: state.robot_id,
                    mission_id: state.mission_id,
                    task_id: step.task_id,
                    task_name: step.name,
                    status: "ACTIVE",
                    started_at: null,
                    completed_at: null,
                };

                this.recordedTasks.set(key, task);
            }

            if (!task) continue;

            if (step.status === "ACTIVE" && !task.started_at) {
                task.started_at = new Date().toISOString();
                task.status = "ACTIVE";
            }

            if (step.status === "COMPLETED" && !task.completed_at) {
                if (!task.started_at) {
                    task.started_at = state.started_at;
                }

                task.completed_at = new Date().toISOString();
                task.status = "COMPLETED";

                this.taskHistory.push(task);

                // Remove the oldest task when the limit is exceeded.
                if (this.taskHistory.length > MissionStore.MAX_TASK_HISTORY) {
                    const oldestTask = this.taskHistory.shift();

                    if (oldestTask) {
                        const oldestKey =
                            `${oldestTask.mission_id}:${oldestTask.task_id}`;

                        this.recordedTasks.delete(oldestKey);
                    }
                }
            }
        }

        // Record completed missions only once.
        if (state.status === "COMPLETED") {
            if (!this.recordedMissionIds.has(state.mission_id)) {
                this.missionHistory.push(state);
                this.recordedMissionIds.add(state.mission_id);

                // Remove the oldest mission when the limit is exceeded.
                if (this.missionHistory.length > MissionStore.MAX_MISSION_HISTORY) {
                    const oldestMission = this.missionHistory.shift();

                    if (oldestMission) {
                        this.recordedMissionIds.delete(oldestMission.mission_id);
                    }
                }
            }

            this.currentMission = null;
        } else {
            this.currentMission = state;
        }
    }

    getCurrentMission(): MissionState | null {
        return this.currentMission;
    }

    getQueuedMissions(): MissionState["queued_missions"] {
        return this.queuedMissions;
    }

    getMissionHistory(): MissionState[] {
        return [...this.missionHistory];
    }

    getTaskHistory(): TaskExecution[] {
        return [...this.taskHistory];
    }
}
