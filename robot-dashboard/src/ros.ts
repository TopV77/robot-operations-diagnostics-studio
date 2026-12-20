import * as ROSLIB from 'roslib'

const rosUrl = import.meta.env.PROD
    ? `wss://${window.location.host}/ros`
    : 'ws://192.168.64.2:9090'

export const ros = new ROSLIB.Ros({
    url: rosUrl,
})

ros.on('connection', () => {
    console.log('Connected to ROS 2')
})

ros.on('error', (error) => {
    console.error('ROS connection error:', error)
})

ros.on('close', () => {
    console.log('ROS connection closed')
})

export const robotEnableService = new ROSLIB.Service({
    ros,
    name: '/robot/set_enabled',
    serviceType: 'example_interfaces/srv/SetBool',
})

export const servoEnableService = new ROSLIB.Service({
    ros,
    name: '/robot/set_servo_enabled',
    serviceType: 'example_interfaces/srv/SetBool',
})