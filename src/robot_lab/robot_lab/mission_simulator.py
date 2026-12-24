import json
from datetime import datetime, timezone

import rclpy
from rclpy.node import Node
from std_msgs.msg import String


class RobotMissionSimulator(Node):

    def __init__(self):
        super().__init__("robot_mission_simulator")

        self.publisher = self.create_publisher(String, "/robot/mission_state", 10)

        self.robot_id = "robot_01"

        # Start after the last mission ID shown in the dashboard.
        self.mission_number = 78

        # Different mission types with their own steps and durations.
        self.missions = [
            {
                "name": "Transport component",
                "destination": "Assembly Station B",
                "steps": [
                    {
                        "id": 1,
                        "task_id": "T-001",
                        "name": "Navigate to pickup",
                        "duration": 8,
                    },
                    {
                        "id": 2,
                        "task_id": "T-002",
                        "name": "Pick up component",
                        "duration": 6,
                    },
                    {
                        "id": 3,
                        "task_id": "T-003",
                        "name": "Navigate to station B",
                        "duration": 12,
                    },
                    {
                        "id": 4,
                        "task_id": "T-004",
                        "name": "Release component",
                        "duration": 5,
                    },
                ],
            },
            {
                "name": "Move empty carrier",
                "destination": "Storage Area A",
                "steps": [
                    {
                        "id": 1,
                        "task_id": "T-005",
                        "name": "Navigate to carrier",
                        "duration": 7,
                    },
                    {
                        "id": 2,
                        "task_id": "T-006",
                        "name": "Align with carrier",
                        "duration": 6,
                    },
                    {
                        "id": 3,
                        "task_id": "T-007",
                        "name": "Pick up empty carrier",
                        "duration": 8,
                    },
                    {
                        "id": 4,
                        "task_id": "T-008",
                        "name": "Deliver to storage",
                        "duration": 11,
                    },
                    {
                        "id": 5,
                        "task_id": "T-009",
                        "name": "Release carrier",
                        "duration": 5,
                    },
                ],
            },
            {
                "name": "Deliver tool set",
                "destination": "Workcell C",
                "steps": [
                    {
                        "id": 1,
                        "task_id": "T-010",
                        "name": "Navigate to tool station",
                        "duration": 9,
                    },
                    {
                        "id": 2,
                        "task_id": "T-011",
                        "name": "Collect tool set",
                        "duration": 7,
                    },
                    {
                        "id": 3,
                        "task_id": "T-012",
                        "name": "Transport to workcell C",
                        "duration": 14,
                    },
                    {
                        "id": 4,
                        "task_id": "T-013",
                        "name": "Place tool set",
                        "duration": 6,
                    },
                ],
            },
            {
                "name": "Return container",
                "destination": "Storage Area B",
                "steps": [
                    {
                        "id": 1,
                        "task_id": "T-014",
                        "name": "Locate empty container",
                        "duration": 6,
                    },
                    {
                        "id": 2,
                        "task_id": "T-015",
                        "name": "Pick up container",
                        "duration": 8,
                    },
                    {
                        "id": 3,
                        "task_id": "T-016",
                        "name": "Navigate to storage B",
                        "duration": 13,
                    },
                    {
                        "id": 4,
                        "task_id": "T-017",
                        "name": "Release container",
                        "duration": 5,
                    },
                ],
            },
        ]

        self.mission_index = 0

        self.start_mission()

        self.timer = self.create_timer(1.0, self.publish_mission_state)

        self.get_logger().info(
            "Robot mission simulator started with multiple mission types"
        )

    def start_mission(self):
        self.current_mission = self.missions[self.mission_index]

        self.mission_id = f"M-2026-{self.mission_number:04d}"

        self.mission_started = self.get_clock().now()
        self.mission_start_time = datetime.now(timezone.utc)

        self.mission_duration = sum(
            step["duration"] for step in self.current_mission["steps"]
        )

        self.get_logger().info(
            f"Started {self.mission_id}: " f"{self.current_mission['name']}"
        )

    def get_queued_missions(self):
        queued_missions = []

        for offset in range(1, 4):
            mission_index = (self.mission_index + offset) % len(self.missions)

            mission_template = self.missions[mission_index]

            queued_missions.append(
                {
                    "mission_id": (f"M-2026-{self.mission_number + offset:04d}"),
                    "mission_name": mission_template["name"],
                    "destination": mission_template["destination"],
                    "status": "QUEUED",
                }
            )

        return queued_missions

    def publish_mission_state(self):

        elapsed = (self.get_clock().now() - self.mission_started).nanoseconds / 1e9

        elapsed = max(0.0, elapsed)

        completed = elapsed >= self.mission_duration
        elapsed_capped = min(elapsed, self.mission_duration)

        steps = []
        current_step = len(self.current_mission["steps"])
        current_action = "Mission completed"

        cumulative_duration = 0

        for index, step in enumerate(self.current_mission["steps"]):

            step_end = cumulative_duration + step["duration"]

            if elapsed_capped >= step_end:
                status = "COMPLETED"

            elif elapsed_capped >= cumulative_duration and not completed:
                status = "ACTIVE"
                current_step = index + 1
                current_action = step["name"]

            else:
                status = "PENDING"

            steps.append(
                {
                    "id": step["id"],
                    "task_id": step["task_id"],
                    "name": step["name"],
                    "status": status,
                }
            )

            cumulative_duration = step_end

        progress = (
            100 if completed else round(elapsed_capped / self.mission_duration * 100)
        )

        state = {
            "robot_id": self.robot_id,
            "mission_id": self.mission_id,
            "mission_name": self.current_mission["name"],
            "status": "COMPLETED" if completed else "EXECUTING",
            "destination": self.current_mission["destination"],
            "started_at": self.mission_start_time.isoformat(),
            "elapsed_seconds": int(elapsed_capped),
            "progress": progress,
            "current_step": current_step,
            "total_steps": len(self.current_mission["steps"]),
            "current_action": current_action,
            "steps": steps,
            "completed_at": (
                datetime.now(timezone.utc).isoformat() if completed else None
            ),
            "queued_missions": self.get_queued_missions(),
        }

        message = String()
        message.data = json.dumps(state)
        self.publisher.publish(message)

        self.get_logger().info(
            f"{self.mission_id} | "
            f"{self.current_mission['name']} | "
            f"{state['status']} | {progress}%"
        )

        if completed:
            self.mission_number += 1
            self.mission_index = (self.mission_index + 1) % len(self.missions)

            self.start_mission()


def main(args=None):

    rclpy.init(args=args)

    node = RobotMissionSimulator()

    try:
        rclpy.spin(node)

    except KeyboardInterrupt:
        pass

    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == "__main__":
    main()
