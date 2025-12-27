'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
    Vehicle, TrafficLightState, Decision, AIMode, Direction, Metrics,
    LaneQueue, AmbulanceState, SignalPhase, AIExplanation, SignalPhaseType, AmbulanceStatus
} from '../types';
import {
    calculateAllQueues,
    calculateDynamicGreenDuration,
    calculateFairnessScore,
    selectNextPhase,
    MetricsTracker
} from '../utils/metricsCalculator';

const DIRECTIONS: Direction[] = ['north', 'south', 'east', 'west'];
const YELLOW_DURATION = 2000; // 2 seconds
const ALL_RED_DURATION = 1500; // 1.5 seconds safety buffer
const MIN_GREEN_DURATION = 4000; // 4 seconds minimum
const MAX_GREEN_DURATION = 30000; // 30 seconds maximum
const FIXED_TIME_GREEN = 30000; // 30 seconds for fixed-time mode
const MAX_WAIT_THRESHOLD = 60; // 60 seconds max wait before fairness override

// Ambulance detection distances
const AMBULANCE_FAR_DISTANCE = 30;
const AMBULANCE_APPROACHING_DISTANCE = 20;
const AMBULANCE_CRITICAL_DISTANCE = 12;
const AMBULANCE_PASSED_DISTANCE = 5;

export function useTrafficAI(vehicles: Vehicle[], aiMode: AIMode) {
    const [lights, setLights] = useState<TrafficLightState[]>([
        { direction: 'north', state: 'green', timer: 0, duration: 6000 },
        { direction: 'south', state: 'green', timer: 0, duration: 6000 },
        { direction: 'east', state: 'red', timer: 0, duration: 6000 },
        { direction: 'west', state: 'red', timer: 0, duration: 6000 },
    ]);

    const [decisions, setDecisions] = useState<Decision[]>([]);
    const [metrics, setMetrics] = useState<Metrics>({
        averageWaitTime: 0,
        throughput: 0,
        ambulanceResponseTime: 0,
        aiDecisions: 0,
        totalVehicles: 0,
        vehiclesProcessed: 0,
        maxQueueLength: 0,
        starvationEvents: 0,
        greenTimeUtilization: 0,
        totalDelay: 0,
    });

    const [queues, setQueues] = useState<LaneQueue[]>([]);
    const [ambulanceState, setAmbulanceState] = useState<AmbulanceState>({
        detected: false,
        direction: null,
        distance: Infinity,
        status: 'none',
    });
    const [signalPhase, setSignalPhase] = useState<SignalPhase>({
        current: 'green',
        activeDirections: ['north', 'south'],
        timeRemaining: 6000,
        nextPhase: 'EW',
    });
    const [aiExplanation, setAiExplanation] = useState<AIExplanation | null>(null);

    const [currentPhase, setCurrentPhase] = useState<'NS' | 'EW'>('NS');
    const metricsTracker = useRef(new MetricsTracker());
    const previousVehicleIds = useRef<Set<string>>(new Set());

    // Detect and track ambulance
    const detectAmbulance = useCallback((): AmbulanceState => {
        const ambulances = vehicles.filter(v => v.type === 'ambulance');

        if (ambulances.length === 0) {
            return {
                detected: false,
                direction: null,
                distance: Infinity,
                status: 'none',
            };
        }

        // Find closest ambulance
        let closestAmbulance = ambulances[0];
        let minDistance = Math.sqrt(
            closestAmbulance.position[0] ** 2 + closestAmbulance.position[2] ** 2
        );

        for (const ambulance of ambulances) {
            const distance = Math.sqrt(
                ambulance.position[0] ** 2 + ambulance.position[2] ** 2
            );
            if (distance < minDistance) {
                minDistance = distance;
                closestAmbulance = ambulance;
            }
        }

        // Determine status based on distance
        let status: AmbulanceStatus;
        if (minDistance < AMBULANCE_PASSED_DISTANCE) {
            status = 'passed';
        } else if (minDistance < AMBULANCE_CRITICAL_DISTANCE) {
            status = 'critical';
        } else if (minDistance < AMBULANCE_APPROACHING_DISTANCE) {
            status = 'approaching';
        } else if (minDistance < AMBULANCE_FAR_DISTANCE) {
            status = 'far';
        } else {
            status = 'none';
        }

        return {
            detected: status !== 'none' && status !== 'passed',
            direction: closestAmbulance.direction,
            distance: minDistance,
            status,
        };
    }, [vehicles]);

    // Main traffic control logic
    useEffect(() => {
        const interval = setInterval(() => {
            // Calculate current queues
            const currentQueues = calculateAllQueues(vehicles);
            setQueues(currentQueues);

            // Detect ambulance
            const newAmbulanceState = detectAmbulance();
            setAmbulanceState(newAmbulanceState);

            // Track vehicles that exited
            const currentVehicleIds = new Set(vehicles.map(v => v.id));
            const exitedVehicles = vehicles.filter(v =>
                previousVehicleIds.current.has(v.id) && !currentVehicleIds.has(v.id)
            );

            exitedVehicles.forEach(v => {
                metricsTracker.current.recordEvent({
                    type: 'exited_intersection',
                    vehicleId: v.id,
                    timestamp: Date.now(),
                    waitTime: v.waitTime,
                });
                metricsTracker.current.incrementVehiclesCleared();
            });

            previousVehicleIds.current = currentVehicleIds;

            setLights(prevLights => {
                const newLights = [...prevLights];

                // ============================================
                // PRIORITY 1: EMERGENCY VEHICLE HANDLING
                // ============================================
                if (newAmbulanceState.status === 'critical' && newAmbulanceState.direction) {
                    // IMMEDIATE GREEN for ambulance
                    const ambulanceDir = newAmbulanceState.direction;

                    setDecisions(prev => [
                        {
                            timestamp: Date.now(),
                            type: 'ambulance-preempt',
                            description: `🚨 CRITICAL: Ambulance ${newAmbulanceState.distance.toFixed(1)}m away - Emergency preemption`,
                            affectedLanes: [ambulanceDir],
                        },
                        ...prev.slice(0, 9),
                    ]);

                    setSignalPhase({
                        current: 'green',
                        activeDirections: [ambulanceDir],
                        timeRemaining: 15000,
                        nextPhase: null,
                    });

                    setAiExplanation({
                        timestamp: Date.now(),
                        currentPhase: ambulanceDir === 'north' || ambulanceDir === 'south' ? 'NS' : 'EW',
                        reason: `🚨 Emergency: Ambulance detected ${newAmbulanceState.distance.toFixed(1)}m away on ${ambulanceDir.toUpperCase()}`,
                        queueLengths: Object.fromEntries(
                            currentQueues.map(q => [q.direction, q.queueLength])
                        ) as any,
                        waitTimes: Object.fromEntries(
                            currentQueues.map(q => [q.direction, q.maxWaitTime])
                        ) as any,
                        ambulanceStatus: `Critical - ${newAmbulanceState.distance.toFixed(1)}m away`,
                        selectedDuration: 15000,
                        fairnessScore: 100,
                        utilizationRate: 100,
                    });

                    return newLights.map(light => ({
                        ...light,
                        state: light.direction === ambulanceDir ? 'green' : 'red',
                        timer: 0,
                        duration: light.direction === ambulanceDir ? 15000 : 15000,
                    }));
                }

                // Prepare for approaching ambulance
                if (newAmbulanceState.status === 'approaching' && newAmbulanceState.direction) {
                    const ambulanceDir = newAmbulanceState.direction;
                    const isAmbulancePhaseActive = (
                        (currentPhase === 'NS' && (ambulanceDir === 'north' || ambulanceDir === 'south')) ||
                        (currentPhase === 'EW' && (ambulanceDir === 'east' || ambulanceDir === 'west'))
                    );

                    if (!isAmbulancePhaseActive) {
                        // Start transitioning to ambulance phase
                        setDecisions(prev => [
                            {
                                timestamp: Date.now(),
                                type: 'ambulance-preempt',
                                description: `⚠️ Preparing: Ambulance approaching on ${ambulanceDir.toUpperCase()} - Transitioning phase`,
                                affectedLanes: [ambulanceDir],
                            },
                            ...prev.slice(0, 9),
                        ]);
                    }
                }

                // ============================================
                // PRIORITY 2: NORMAL ADAPTIVE TRAFFIC CONTROL
                // ============================================
                if (newAmbulanceState.status === 'none' || newAmbulanceState.status === 'passed' || newAmbulanceState.status === 'far') {
                    newLights.forEach((light) => {
                        light.timer += 100;

                        const currentPhaseType = signalPhase.current;

                        // GREEN → YELLOW transition
                        if (light.state === 'green' && light.timer >= light.duration) {
                            light.state = 'yellow';
                            light.timer = 0;
                            light.duration = YELLOW_DURATION;

                            setSignalPhase(prev => ({
                                ...prev,
                                current: 'yellow',
                                timeRemaining: YELLOW_DURATION,
                            }));
                        }
                        // YELLOW → RED transition (ALL-RED phase)
                        else if (light.state === 'yellow' && light.timer >= light.duration) {
                            light.state = 'red';
                            light.timer = 0;
                            light.duration = ALL_RED_DURATION;

                            setSignalPhase(prev => ({
                                ...prev,
                                current: 'all-red',
                                timeRemaining: ALL_RED_DURATION,
                            }));
                        }
                        // ALL-RED → Determine next GREEN phase
                        else if (light.state === 'red' && light.timer >= light.duration) {
                            const allRed = newLights.every(l => l.state === 'red');

                            if (allRed && currentPhaseType === 'all-red') {
                                // Determine next phase based on AI mode
                                let nextPhaseSelection: { phase: 'NS' | 'EW'; reason: string; fairnessOverride: boolean };
                                let greenDuration: number;

                                if (aiMode === 'fixed-time') {
                                    // FIXED-TIME MODE: Simple alternation
                                    nextPhaseSelection = {
                                        phase: currentPhase === 'NS' ? 'EW' as const : 'NS' as const,
                                        reason: 'Fixed-time cycle (30s each phase)',
                                        fairnessOverride: false,
                                    };
                                    greenDuration = FIXED_TIME_GREEN;
                                } else {
                                    // ADAPTIVE AI MODE: Queue-based selection
                                    nextPhaseSelection = selectNextPhase(currentQueues, currentPhase, MAX_WAIT_THRESHOLD);

                                    // Calculate dynamic green duration
                                    const phaseQueues = currentQueues.filter(q =>
                                        (nextPhaseSelection.phase === 'NS' && (q.direction === 'north' || q.direction === 'south')) ||
                                        (nextPhaseSelection.phase === 'EW' && (q.direction === 'east' || q.direction === 'west'))
                                    );

                                    const maxQueue = phaseQueues.reduce((max, q) =>
                                        q.queueLength > max.queueLength ? q : max,
                                        phaseQueues[0] || { queueLength: 0, maxWaitTime: 0 } as LaneQueue
                                    );

                                    greenDuration = calculateDynamicGreenDuration(maxQueue, MIN_GREEN_DURATION, MAX_GREEN_DURATION);
                                }

                                setCurrentPhase(nextPhaseSelection.phase);
                                metricsTracker.current.resetPhaseMetrics();

                                const isNSDirection = light.direction === 'north' || light.direction === 'south';
                                const isEWDirection = light.direction === 'east' || light.direction === 'west';

                                // Turn green for selected phase
                                if ((nextPhaseSelection.phase === 'NS' && isNSDirection) ||
                                    (nextPhaseSelection.phase === 'EW' && isEWDirection)) {

                                    light.state = 'green';
                                    light.timer = 0;
                                    light.duration = greenDuration;

                                    const activeDirections = nextPhaseSelection.phase === 'NS'
                                        ? ['north' as Direction, 'south' as Direction]
                                        : ['east' as Direction, 'west' as Direction];

                                    setSignalPhase({
                                        current: 'green',
                                        activeDirections,
                                        timeRemaining: greenDuration,
                                        nextPhase: nextPhaseSelection.phase === 'NS' ? 'EW' : 'NS',
                                    });

                                    // Create AI explanation
                                    const fairnessScore = calculateFairnessScore(currentQueues);
                                    const utilization = metricsTracker.current.getVehiclesClearedInPhase();

                                    setAiExplanation({
                                        timestamp: Date.now(),
                                        currentPhase: nextPhaseSelection.phase,
                                        reason: nextPhaseSelection.reason,
                                        queueLengths: Object.fromEntries(
                                            currentQueues.map(q => [q.direction, q.queueLength])
                                        ) as any,
                                        waitTimes: Object.fromEntries(
                                            currentQueues.map(q => [q.direction, q.maxWaitTime])
                                        ) as any,
                                        ambulanceStatus: newAmbulanceState.status,
                                        selectedDuration: greenDuration,
                                        fairnessScore,
                                        utilizationRate: utilization,
                                    });

                                    // Log decision
                                    setDecisions(prev => [
                                        {
                                            timestamp: Date.now(),
                                            type: nextPhaseSelection.fairnessOverride ? 'fairness-override' : 'density-adjust',
                                            description: `🧠 ${nextPhaseSelection.phase} GREEN (${(greenDuration / 1000).toFixed(1)}s) - ${nextPhaseSelection.reason}`,
                                            affectedLanes: activeDirections,
                                        },
                                        ...prev.slice(0, 9),
                                    ]);

                                    setMetrics(prev => ({ ...prev, aiDecisions: prev.aiDecisions + 1 }));
                                }
                            }
                        }
                    });
                }

                return newLights;
            });
        }, 100);

        return () => clearInterval(interval);
    }, [vehicles, aiMode, detectAmbulance, currentPhase, signalPhase.current]);

    // Update metrics
    useEffect(() => {
        const computedMetrics = metricsTracker.current.calculateMetrics(vehicles, queues);

        setMetrics(prev => ({
            ...prev,
            ...computedMetrics,
            totalVehicles: vehicles.length,
            ambulanceResponseTime: ambulanceState.status === 'critical' ? 1.5 : 0,
        }));
    }, [vehicles, queues, ambulanceState]);

    return {
        lights,
        decisions,
        metrics,
        queues,
        ambulanceState,
        signalPhase,
        aiExplanation
    };
}
