import { Vehicle, TrafficLightState, Direction, Metrics, LaneQueue, AmbulanceState, SignalPhase, AIExplanation, AIMode } from '../types';
import { VehiclePool } from './VehiclePool';
import { generateVehiclePath, distanceToIntersection, shouldStopAtLight, getRandomDirection } from '../utils';
import { calculateAllQueues, MetricsTracker } from '../utils/metricsCalculator';

/**
 * Simulation snapshot for React consumption
 */
export interface SimulationSnapshot {
    vehicles: Vehicle[];
    lights: TrafficLightState[];
    metrics: Metrics;
    queues: LaneQueue[];
    ambulanceState: AmbulanceState;
    signalPhase: SignalPhase;
    aiExplanation: AIExplanation | null;
}

/**
 * Core simulation engine - runs independently of React
 * Uses fixed time-step for predictable performance
 */
export class SimulationEngine {
    // Fixed time-step (20ms = 50 Hz simulation)
    private readonly FIXED_DT = 20;

    // Vehicle pool for object reuse
    private vehiclePool: VehiclePool;

    // Simulation state
    private vehicles: Vehicle[] = [];
    private lights: TrafficLightState[] = [];
    private lastUpdate: number = 0;
    private accumulator: number = 0;

    // Configuration
    private trafficIntensity: number = 50;
    private ambulanceFrequency: number = 20;
    private aiMode: AIMode = 'learning-based';

    // Metrics tracking
    private metricsTracker: MetricsTracker;

    // Spawn timing
    private lastSpawnTime: number = 0;

    // Physics constants (adjusted for 100x100 world scale)
    // 1 unit = approx 1 meter
    // Speed: 15 units/sec ~ 54km/h
    private readonly MAX_SPEED_CAR = 15.0;
    private readonly MAX_SPEED_AMBULANCE = 25.0;
    private readonly ACCELERATION = 8.0;
    private readonly DECELERATION = 12.0;
    private readonly EMERGENCY_BRAKE = 40.0;
    private readonly MIN_SPACING = 6.0; // Distance between vehicles
    private readonly SAFE_FOLLOWING_DISTANCE = 10.0;
    private readonly BRAKE_DISTANCE_MULTIPLIER = 1.0; // braking dist = speed * 1.0 (at 15 speed -> 15 units)

    // Maximum vehicles per lane to prevent overcrowding
    private readonly MAX_VEHICLES_PER_LANE = 8;

    constructor() {
        this.vehiclePool = new VehiclePool();
        this.metricsTracker = new MetricsTracker();

        // Initialize traffic lights
        this.lights = [
            { direction: 'north', state: 'green', timer: 0, duration: 6000 },
            { direction: 'south', state: 'green', timer: 0, duration: 6000 },
            { direction: 'east', state: 'red', timer: 0, duration: 6000 },
            { direction: 'west', state: 'red', timer: 0, duration: 6000 },
        ];
    }

    /**
     * Update configuration
     */
    setConfig(trafficIntensity: number, ambulanceFrequency: number, aiMode: AIMode) {
        this.trafficIntensity = trafficIntensity;
        this.ambulanceFrequency = ambulanceFrequency;
        this.aiMode = aiMode;
    }

    /**
     * Main update loop - called from React at ~10 Hz
     * Internally runs fixed time-step simulation at 50 Hz
     */
    update(currentTime: number): SimulationSnapshot {
        if (this.lastUpdate === 0) {
            this.lastUpdate = currentTime;
            return this.getSnapshot();
        }

        const deltaTime = currentTime - this.lastUpdate;
        this.accumulator += deltaTime;

        // Run fixed time-step updates
        while (this.accumulator >= this.FIXED_DT) {
            this.fixedUpdate(this.FIXED_DT);
            this.accumulator -= this.FIXED_DT;
        }

        this.lastUpdate = currentTime;
        return this.getSnapshot();
    }

    /**
     * Fixed time-step update (50 Hz)
     */
    private fixedUpdate(dt: number) {
        // Spawn vehicles
        this.spawnVehicles(dt);

        // Update vehicle physics
        this.updateVehicles(dt);

        // Remove off-screen vehicles
        this.removeOffScreenVehicles();
    }

    /**
     * Spawn vehicles based on traffic intensity
     */
    private spawnVehicles(dt: number) {
        const spawnInterval = Math.max(500, 3000 - (this.trafficIntensity * 25));
        const currentTime = Date.now();

        if (currentTime - this.lastSpawnTime < spawnInterval) {
            return;
        }

        // Check if we can spawn (not too many vehicles)
        if (this.vehicles.length >= 100) {
            return; // Cap at 100 total vehicles
        }

        const direction = getRandomDirection();
        const lane = Math.random() < 0.5 ? 1 : 2;

        // Check if lane is too crowded
        const vehiclesInLane = this.vehicles.filter(v =>
            v.direction === direction && v.lane === lane
        );

        if (vehiclesInLane.length >= this.MAX_VEHICLES_PER_LANE) {
            return; // Lane is full
        }

        const isAmbulance = Math.random() * 100 < this.ambulanceFrequency;
        const position = this.getStartPosition(direction, lane);

        const vehicle = this.vehiclePool.acquire(
            isAmbulance ? 'ambulance' : 'car',
            direction,
            lane,
            position
        );

        // CRITICAL FIX: Give vehicles initial forward velocity
        // This prevents zero-speed deadlock on spawn
        // Values scaled to new physics system (1.0 - 5.0 units/sec)
        vehicle.speed = isAmbulance ? 5.0 : 2.0;

        this.vehicles.push(vehicle);
        this.lastSpawnTime = currentTime;

        console.log(`[SimEngine] Spawned ${vehicle.type} at`, position, `Total vehicles: ${this.vehicles.length}`);
    }

    /**
     * Update all vehicles with realistic physics
     */
    private updateVehicles(dt: number) {
        const dtSeconds = dt / 1000;

        for (let i = this.vehicles.length - 1; i >= 0; i--) {
            const vehicle = this.vehicles[i];
            const path = generateVehiclePath(vehicle.direction, vehicle.lane);

            const currentIndex = path.findIndex(
                p => Math.abs(p.x - vehicle.position[0]) < 0.5 && Math.abs(p.z - vehicle.position[2]) < 0.5
            );

            if (currentIndex === -1 || currentIndex >= path.length - 1) {
                // Vehicle reached end - remove and return to pool
                this.vehiclePool.release(vehicle);
                this.vehicles.splice(i, 1);
                continue;
            }

            const distToCenter = distanceToIntersection(vehicle.position);
            const light = this.lights.find(l => l.direction === vehicle.direction);

            // Find vehicles ahead in same lane (CRITICAL for spacing)
            const vehiclesInLane = this.vehicles.filter(v =>
                v.id !== vehicle.id &&
                v.direction === vehicle.direction &&
                v.lane === vehicle.lane
            );

            let closestVehicleDistance = Infinity;
            for (const otherVehicle of vehiclesInLane) {
                const dx = otherVehicle.position[0] - vehicle.position[0];
                const dz = otherVehicle.position[2] - vehicle.position[2];
                const distance = Math.sqrt(dx * dx + dz * dz);

                // Check if vehicle is ahead (not behind)
                const nextPoint = path[currentIndex + 1];
                const toNext = {
                    x: nextPoint.x - vehicle.position[0],
                    z: nextPoint.z - vehicle.position[2]
                };
                const toOther = {
                    x: otherVehicle.position[0] - vehicle.position[0],
                    z: otherVehicle.position[2] - vehicle.position[2]
                };
                const dotProduct = toNext.x * toOther.x + toNext.z * toOther.z;

                if (dotProduct > 0 && distance < closestVehicleDistance) {
                    closestVehicleDistance = distance;
                }
            }

            const shouldStopAtTrafficLight = light && shouldStopAtLight(vehicle, light.state, distToCenter);
            const brakingDistance = Math.max(vehicle.speed * this.BRAKE_DISTANCE_MULTIPLIER, 5); // Minimum 5 units

            const MAX_SPEED = vehicle.type === 'ambulance' ? this.MAX_SPEED_AMBULANCE : this.MAX_SPEED_CAR;
            let targetSpeed = MAX_SPEED;

            // PRIORITY 1: ENFORCE MINIMUM SPACING (CRITICAL)
            if (closestVehicleDistance < this.MIN_SPACING) {
                // STOP - too close to vehicle ahead
                targetSpeed = 0;
                vehicle.speed = Math.max(0, vehicle.speed - this.EMERGENCY_BRAKE * dtSeconds);
            }
            // PRIORITY 2: Car-following model
            else if (closestVehicleDistance < this.SAFE_FOLLOWING_DISTANCE && closestVehicleDistance !== Infinity) {
                // Match speed of vehicle ahead (or slower)
                const vehicleAhead = vehiclesInLane.find(v => {
                    const dx = v.position[0] - vehicle.position[0];
                    const dz = v.position[2] - vehicle.position[2];
                    const distance = Math.sqrt(dx * dx + dz * dz);
                    return distance === closestVehicleDistance;
                });

                if (vehicleAhead) {
                    targetSpeed = Math.min(vehicleAhead.speed * 0.9, MAX_SPEED);
                }
            }
            // PRIORITY 3: Traffic light stopping
            else if (shouldStopAtTrafficLight) {
                // Only stop if within braking distance OR already stopped
                if (distToCenter <= brakingDistance) {
                    targetSpeed = 0;
                }
            }
            // PRIORITY 4: Intersection caution
            else if (distToCenter < 5 && distToCenter > 0.5) {
                targetSpeed = MAX_SPEED * 0.6;
            }
            // PRIORITY 5: Free to move (GREEN light, no obstacles)
            // This ensures first vehicle can always accelerate when green

            // Update speed smoothly
            const speedBefore = vehicle.speed;
            if (vehicle.speed < targetSpeed) {
                vehicle.speed = Math.min(vehicle.speed + this.ACCELERATION * dtSeconds, targetSpeed);
            } else if (vehicle.speed > targetSpeed) {
                vehicle.speed = Math.max(vehicle.speed - this.DECELERATION * dtSeconds, targetSpeed);
            }

            // Clamp speed (backup safety)
            vehicle.speed = Math.max(0, Math.min(vehicle.speed, MAX_SPEED));

            // Log significant speed changes for debugging
            if (Math.abs(vehicle.speed - speedBefore) > 0.01 && i === 0) {
                // console.log(`[SimEngine] Vehicle ${vehicle.id} speed changed: ${speedBefore.toFixed(3)} -> ${vehicle.speed.toFixed(3)} (Target: ${targetSpeed.toFixed(3)})`);
            }

            // Track wait time
            if (vehicle.speed < 0.01) {
                vehicle.waitTime += dtSeconds;
                if (!vehicle.enteredQueueTime) {
                    vehicle.enteredQueueTime = Date.now();
                }
            } else {
                if (vehicle.enteredQueueTime && distToCenter < 3) {
                    vehicle.hasPassedIntersection = true;
                }
            }

            // Update position
            if (vehicle.speed > 0 && currentIndex < path.length - 1) {
                const nextPoint = path[currentIndex + 1];
                const direction = {
                    x: nextPoint.x - vehicle.position[0],
                    z: nextPoint.z - vehicle.position[2]
                };
                const length = Math.sqrt(direction.x * direction.x + direction.z * direction.z);

                if (length > 0) {
                    direction.x /= length;
                    direction.z /= length;

                    const oldPos = [...vehicle.position];
                    vehicle.position[0] += direction.x * vehicle.speed;
                    vehicle.position[2] += direction.z * vehicle.speed;

                    // Log first vehicle movement
                    if (i === 0 && vehicle.speed > 0.01) {
                        console.log(`[SimEngine] Vehicle ${vehicle.id} moved from [${oldPos[0].toFixed(2)}, ${oldPos[2].toFixed(2)}] to [${vehicle.position[0].toFixed(2)}, ${vehicle.position[2].toFixed(2)}], speed: ${vehicle.speed.toFixed(3)}`);
                    }
                }
            }
        }
    }

    /**
     * Remove vehicles that are off-screen
     */
    private removeOffScreenVehicles() {
        for (let i = this.vehicles.length - 1; i >= 0; i--) {
            const vehicle = this.vehicles[i];
            const [x, , z] = vehicle.position;

            if (Math.abs(x) > 30 || Math.abs(z) > 30) {
                this.vehiclePool.release(vehicle);
                this.vehicles.splice(i, 1);
            }
        }
    }

    /**
     * Get start position for vehicle
     */
    private getStartPosition(direction: Direction, lane: number): [number, number, number] {
        const laneOffset = (lane - 0.5) * 2;

        switch (direction) {
            case 'north': return [laneOffset, 0.5, -25];
            case 'south': return [-laneOffset, 0.5, 25];
            case 'east': return [-25, 0.5, laneOffset];
            case 'west': return [25, 0.5, -laneOffset];
        }
    }

    /**
     * Get immutable snapshot for React
     */
    getSnapshot(): SimulationSnapshot {
        const queues = calculateAllQueues(this.vehicles);
        const computedMetrics = this.metricsTracker.calculateMetrics(this.vehicles, queues);

        return {
            vehicles: [...this.vehicles],
            lights: [...this.lights],
            metrics: {
                averageWaitTime: computedMetrics.averageWaitTime || 0,
                throughput: computedMetrics.throughput || 0,
                ambulanceResponseTime: 0,
                aiDecisions: 0,
                totalVehicles: this.vehicles.length,
                vehiclesProcessed: computedMetrics.vehiclesProcessed || 0,
                maxQueueLength: computedMetrics.maxQueueLength || 0,
                starvationEvents: computedMetrics.starvationEvents || 0,
                greenTimeUtilization: computedMetrics.greenTimeUtilization || 0,
                totalDelay: computedMetrics.totalDelay || 0,
            },
            queues,
            ambulanceState: {
                detected: false,
                direction: null,
                distance: Infinity,
                status: 'none',
            },
            signalPhase: {
                current: 'green',
                activeDirections: ['north', 'south'],
                timeRemaining: 0,
                nextPhase: 'EW',
            },
            aiExplanation: null,
        };
    }

    /**
     * Update traffic lights (called by useTrafficAI hook)
     */
    updateLights(lights: TrafficLightState[]) {
        this.lights = lights;
    }

    /**
     * Get current vehicles (for external access)
     */
    getVehicles(): Vehicle[] {
        return this.vehicles;
    }

    /**
     * Get pool stats for debugging
     */
    getPoolStats() {
        return this.vehiclePool.getStats();
    }
}
