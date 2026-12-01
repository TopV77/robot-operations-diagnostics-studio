import rclpy
from rclpy.node import Node
from std_msgs.msg import String


class RobotTaskSimulator(Node):

    def __init__(self):
        super().__init__("robot_task_simulator")

        self.publisher = self.create_publisher(String, "/robot/task_mode", 10)
        self.timer = self.create_timer(1.0, self.publish_task_mode)

        self.counter = 0
        self.scenarios = [
            ("IDLE", 10),
            ("NORMAL", 20),
            ("HEAVY", 10),
        ]

        self.cycle_duration = sum(duration for _, duration in self.scenarios)
        self.get_logger().info("Robot task simulator started")

    def publish_task_mode(self):
        elapsed = self.counter % self.cycle_duration

        for mode, duration in self.scenarios:
            if elapsed < duration:
                break
            elapsed -= duration

        message = String()
        message.data = mode
        self.publisher.publish(message)

        self.get_logger().info(f"Task mode: {mode}")
        self.counter += 1


def main(args=None):
    rclpy.init(args=args)
    node = RobotTaskSimulator()

    try:
        rclpy.spin(node)
    except KeyboardInterrupt:
        pass
    finally:
        node.destroy_node()
        rclpy.shutdown()


if __name__ == "__main__":
    main()
