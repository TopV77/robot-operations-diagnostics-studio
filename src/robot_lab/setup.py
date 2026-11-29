from setuptools import find_packages, setup

package_name = "robot_lab"

setup(
    name=package_name,
    version="0.0.0",
    packages=find_packages(exclude=["test"]),
    data_files=[
        ("share/ament_index/resource_index/packages", ["resource/" + package_name]),
        ("share/" + package_name, ["package.xml"]),
    ],
    package_data={"": ["py.typed"]},
    install_requires=["setuptools"],
    zip_safe=True,
    maintainer="robotdev",
    maintainer_email="robotdev@todo.todo",
    description="TODO: Package description",
    license="TODO: License declaration",
    extras_require={
        "test": [
            "pytest",
        ],
    },
    entry_points={
        "console_scripts": [
            "telemetry_publisher = robot_lab.telemetry_publisher:main",
            "telemetry_monitor = robot_lab.telemetry_monitor:main",
            "task_simulator = robot_lab.task_simulator:main",
        ],
    },
)
