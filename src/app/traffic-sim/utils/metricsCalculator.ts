import { Vehicle, Direction, LaneQueue, Metrics } from '../types';

/**
 * Calculate queue metrics for a specific lane
 */
export function calculateQueueMetrics(
    vehicles: Vehicle[],
    direction: Direction
): LaneQueue {
    // Filter vehicles in this direction that are waiting (near intersection and slow/stopped)
    const waitingVehicles = vehicles.filter(v => {
        if (v.direction !== direction) return false;

        const distToCenter = Math.sqrt(v.position[0] ** 2 + v.position[2] ** 2);

        // Vehicle is in queue if:
        // 1. Within 25 units of intersection
        // 2. Speed is very low (stopped or crawling)
        // 3. Hasn't passed intersection yet
        return distToCenter < 25 && distToCenter > 3 && v.speed < 0.05 && !v.hasPassedIntersection;
    });

    const queueLength = waitingVehicles.length;
    const totalWaitTime = waitingVehicles.reduce((sum, v) => sum + v.waitTime, 0);
    const averageWaitTime = queueLength > 0 ? totalWaitTime / queueLength : 0;
    const maxWaitTime = queueLength > 0
        ? Math.max(...waitingVehicles.map(v => v.waitTime))
        : 0;

    return {
        direction,
        queueLength,
        waitingVehicles,
        averageWaitTime,
        maxWaitTime,
        totalWaitTime,
    };
}

/**
 * Calculate all lane queues
 */
export function calculateAllQueues(vehicles: Vehicle[]): LaneQueue[] {
    const directions: Direction[] = ['north', 'south', 'east', 'west'];
    return directions.map(dir => calculateQueueMetrics(vehicles, dir));
}

/**
 * Calculate dynamic green duration based on queue length and wait time
 */
export function calculateDynamicGreenDuration(
    queue: LaneQueue,
    minDuration: number = 4000,
    maxDuration: number = 30000
): number {
    const BASE_DURATION = 5000; // 5 seconds base
    const TIME_PER_VEHICLE = 1200; // 1.2 seconds per vehicle
    const WAIT_TIME_BONUS_FACTOR = 100; // Extra time for long waits

    // Calculate duration based on queue length
    let duration = BASE_DURATION + (queue.queueLength * TIME_PER_VEHICLE);

    // Add bonus for vehicles that have been waiting a long time
    if (queue.maxWaitTime > 30) {
        const waitBonus = (queue.maxWaitTime - 30) * WAIT_TIME_BONUS_FACTOR;
        duration += waitBonus;
    }

    // Clamp between min and max
    return Math.max(minDuration, Math.min(maxDuration, duration));
}

/**
 * Calculate fairness score (0-100)
 * Higher score = more fair distribution of green time
 */
export function calculateFairnessScore(queues: LaneQueue[]): number {
    if (queues.length === 0) return 100;

    const waitTimes = queues.map(q => q.maxWaitTime);
    const maxWait = Math.max(...waitTimes);
    const minWait = Math.min(...waitTimes);

    // Perfect fairness = all lanes have similar wait times
    if (maxWait === 0) return 100;

    const variance = maxWait - minWait;
    const fairnessScore = Math.max(0, 100 - (variance / 60) * 100);

    return Math.round(fairnessScore);
}

/**
 * Determine which phase should get green based on queues and fairness
 */
export function selectNextPhase(
    queues: LaneQueue[],
    currentPhase: 'NS' | 'EW',
    maxWaitThreshold: number = 60
): { phase: 'NS' | 'EW'; reason: string; fairnessOverride: boolean } {
    const nsQueues = queues.filter(q => q.direction === 'north' || q.direction === 'south');
    const ewQueues = queues.filter(q => q.direction === 'east' || q.direction === 'west');

    const nsTotalQueue = nsQueues.reduce((sum, q) => sum + q.queueLength, 0);
    const ewTotalQueue = ewQueues.reduce((sum, q) => sum + q.queueLength, 0);

    const nsMaxWait = Math.max(...nsQueues.map(q => q.maxWaitTime), 0);
    const ewMaxWait = Math.max(...ewQueues.map(q => q.maxWaitTime), 0);

    // FAIRNESS CHECK: Prevent starvation
    if (nsMaxWait > maxWaitThreshold && ewMaxWait < maxWaitThreshold) {
        return {
            phase: 'NS',
            reason: `Fairness override: NS waited ${nsMaxWait.toFixed(1)}s (max threshold: ${maxWaitThreshold}s)`,
            fairnessOverride: true
        };
    }

    if (ewMaxWait > maxWaitThreshold && nsMaxWait < maxWaitThreshold) {
        return {
            phase: 'EW',
            reason: `Fairness override: EW waited ${ewMaxWait.toFixed(1)}s (max threshold: ${maxWaitThreshold}s)`,
            fairnessOverride: true
        };
    }

    // DEMAND-BASED SELECTION: Choose phase with more vehicles
    if (nsTotalQueue > ewTotalQueue) {
        return {
            phase: 'NS',
            reason: `NS has ${nsTotalQueue} vehicles, EW has ${ewTotalQueue}`,
            fairnessOverride: false
        };
    } else if (ewTotalQueue > nsTotalQueue) {
        return {
            phase: 'EW',
            reason: `EW has ${ewTotalQueue} vehicles, NS has ${nsTotalQueue}`,
            fairnessOverride: false
        };
    }

    // EQUAL DEMAND: Alternate phases
    const nextPhase = currentPhase === 'NS' ? 'EW' : 'NS';
    return {
        phase: nextPhase,
        reason: `Equal demand (${nsTotalQueue} vehicles each), alternating phases`,
        fairnessOverride: false
    };
}

/**
 * Calculate green time utilization
 * (vehicles that moved through / total green time)
 */
export function calculateUtilization(
    vehiclesClearedInPhase: number,
    greenDuration: number
): number {
    if (greenDuration === 0) return 0;

    // Ideal: 1 vehicle every 1.5 seconds
    const idealVehicles = greenDuration / 1500;
    const utilization = (vehiclesClearedInPhase / idealVehicles) * 100;

    return Math.min(100, Math.round(utilization));
}

/**
 * Track vehicle events for metrics
 */
export interface VehicleEvent {
    type: 'entered_queue' | 'exited_intersection' | 'spawned';
    vehicleId: string;
    timestamp: number;
    waitTime?: number;
}

export class MetricsTracker {
    private events: VehicleEvent[] = [];
    private startTime: number = Date.now();
    private vehiclesClearedInCurrentPhase: number = 0;
    private currentPhaseStartTime: number = Date.now();

    recordEvent(event: VehicleEvent) {
        this.events.push(event);
    }

    resetPhaseMetrics() {
        this.vehiclesClearedInCurrentPhase = 0;
        this.currentPhaseStartTime = Date.now();
    }

    incrementVehiclesCleared() {
        this.vehiclesClearedInCurrentPhase++;
    }

    getVehiclesClearedInPhase(): number {
        return this.vehiclesClearedInCurrentPhase;
    }

    getCurrentPhaseDuration(): number {
        return Date.now() - this.currentPhaseStartTime;
    }

    calculateMetrics(
        currentVehicles: Vehicle[],
        queues: LaneQueue[]
    ): Partial<Metrics> {
        const exitEvents = this.events.filter(e => e.type === 'exited_intersection');
        const elapsedMinutes = (Date.now() - this.startTime) / 60000;

        // Average wait time from vehicles that exited
        const totalWaitTime = exitEvents.reduce((sum, e) => sum + (e.waitTime || 0), 0);
        const averageWaitTime = exitEvents.length > 0 ? totalWaitTime / exitEvents.length : 0;

        // Throughput: vehicles per minute
        const throughput = elapsedMinutes > 0 ? exitEvents.length / elapsedMinutes : 0;

        // Max queue length
        const maxQueueLength = Math.max(...queues.map(q => q.queueLength), 0);

        // Starvation events: count of lanes that waited > 60s
        const starvationEvents = queues.filter(q => q.maxWaitTime > 60).length;

        // Total delay
        const totalDelay = queues.reduce((sum, q) => sum + q.totalWaitTime, 0);

        // Utilization
        const phaseDuration = this.getCurrentPhaseDuration();
        const greenTimeUtilization = calculateUtilization(
            this.vehiclesClearedInCurrentPhase,
            phaseDuration
        );

        return {
            averageWaitTime,
            throughput,
            vehiclesProcessed: exitEvents.length,
            maxQueueLength,
            starvationEvents,
            totalDelay,
            greenTimeUtilization,
        };
    }
}
