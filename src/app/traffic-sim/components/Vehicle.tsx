'use client';

import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { Vehicle as VehicleType } from '../types';

interface VehicleProps {
    vehicle: VehicleType;
}

export default function Vehicle({ vehicle }: VehicleProps) {
    const groupRef = useRef<THREE.Group>(null);
    const lightRef = useRef<THREE.PointLight>(null);

    // Calculate rotation based on direction
    const rotation = useMemo(() => {
        switch (vehicle.direction) {
            case 'north': return 0;
            case 'south': return Math.PI;
            case 'east': return -Math.PI / 2;
            case 'west': return Math.PI / 2;
            default: return 0;
        }
    }, [vehicle.direction]);

    // Sync position directly from the mutable vehicle object in the render loop
    // This allows smooth 60fps movement even if React doesn't re-render the component tree
    useFrame((state) => {
        if (!groupRef.current) return;

        // Blinking light
        if (vehicle.type === 'ambulance' && lightRef.current) {
            const blink = Math.sin(state.clock.elapsedTime * 15) > 0;
            lightRef.current.intensity = blink ? 5 : 0;
        }

        // Bobbing
        const bob = vehicle.speed > 0 ? Math.sin(state.clock.elapsedTime * 10) * 0.05 : 0;

        // CRITICAL: Update position from source of truth
        // We explicitly read x,y,z from the vehicle definition, which is updated by the engine
        groupRef.current.position.set(
            vehicle.position[0],
            vehicle.position[1] + bob,
            vehicle.position[2]
        );

        // Manual rotation update if needed (though direction usually static)
    });

    const isAmbulance = vehicle.type === 'ambulance';
    const carColor = vehicle.color;

    return (
        <group ref={groupRef} position={vehicle.position} rotation={[0, rotation, 0]}>
            {/* Main car body */}
            <mesh castShadow position={[0, 0.3, 0]}>
                <boxGeometry args={[1.4, 0.5, 2.8]} />
                <meshStandardMaterial
                    color={carColor}
                    metalness={0.7}
                    roughness={0.3}
                    emissive={isAmbulance ? '#ff3333' : '#000000'}
                    emissiveIntensity={isAmbulance ? 0.2 : 0}
                />
            </mesh>

            {/* Cabin/Roof */}
            <mesh castShadow position={[0, 0.7, -0.2]}>
                <boxGeometry args={[1.2, 0.5, 1.4]} />
                <meshStandardMaterial
                    color={carColor}
                    metalness={0.7}
                    roughness={0.3}
                />
            </mesh>

            {/* Windshield (front) */}
            <mesh position={[0, 0.7, 0.5]}>
                <boxGeometry args={[1.1, 0.4, 0.1]} />
                <meshStandardMaterial
                    color="#1a1a2e"
                    transparent
                    opacity={0.4}
                    metalness={0.9}
                    roughness={0.1}
                />
            </mesh>

            {/* Rear window */}
            <mesh position={[0, 0.7, -0.9]}>
                <boxGeometry args={[1.1, 0.4, 0.1]} />
                <meshStandardMaterial
                    color="#1a1a2e"
                    transparent
                    opacity={0.4}
                    metalness={0.9}
                    roughness={0.1}
                />
            </mesh>

            {/* Wheels */}
            {/* Front Left */}
            <mesh position={[0.6, 0.15, 0.8]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.25, 0.25, 0.2, 16]} />
                <meshStandardMaterial color="#1a1a1a" metalness={0.8} roughness={0.4} />
            </mesh>
            {/* Front Right */}
            <mesh position={[-0.6, 0.15, 0.8]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.25, 0.25, 0.2, 16]} />
                <meshStandardMaterial color="#1a1a1a" metalness={0.8} roughness={0.4} />
            </mesh>
            {/* Rear Left */}
            <mesh position={[0.6, 0.15, -0.8]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.25, 0.25, 0.2, 16]} />
                <meshStandardMaterial color="#1a1a1a" metalness={0.8} roughness={0.4} />
            </mesh>
            {/* Rear Right */}
            <mesh position={[-0.6, 0.15, -0.8]} rotation={[0, 0, Math.PI / 2]} castShadow>
                <cylinderGeometry args={[0.25, 0.25, 0.2, 16]} />
                <meshStandardMaterial color="#1a1a1a" metalness={0.8} roughness={0.4} />
            </mesh>

            {/* Headlights */}
            <mesh position={[0.4, 0.3, 1.4]}>
                <sphereGeometry args={[0.1, 8, 8]} />
                <meshStandardMaterial color="#ffffcc" emissive="#ffffcc" emissiveIntensity={0.5} />
            </mesh>
            <mesh position={[-0.4, 0.3, 1.4]}>
                <sphereGeometry args={[0.1, 8, 8]} />
                <meshStandardMaterial color="#ffffcc" emissive="#ffffcc" emissiveIntensity={0.5} />
            </mesh>

            {/* Ambulance-specific features */}
            {isAmbulance && (
                <>
                    {/* Siren light bar on roof */}
                    <mesh position={[0, 1.0, -0.2]} castShadow>
                        <boxGeometry args={[0.8, 0.15, 0.4]} />
                        <meshStandardMaterial
                            color="#ff0000"
                            emissive="#ff0000"
                            emissiveIntensity={0.8}
                            metalness={0.5}
                        />
                    </mesh>

                    {/* Blinking point light */}
                    <pointLight
                        ref={lightRef}
                        position={[0, 1.2, -0.2]}
                        color="#ff0000"
                        intensity={0}
                        distance={15}
                        castShadow
                    />

                    {/* Ambulance cross symbol on side */}
                    <mesh position={[0.71, 0.5, 0]} rotation={[0, Math.PI / 2, 0]}>
                        <boxGeometry args={[0.3, 0.1, 0.1]} />
                        <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.3} />
                    </mesh>
                    <mesh position={[0.71, 0.5, 0]} rotation={[0, Math.PI / 2, 0]}>
                        <boxGeometry args={[0.1, 0.3, 0.1]} />
                        <meshStandardMaterial color="#ffffff" emissive="#ffffff" emissiveIntensity={0.3} />
                    </mesh>
                </>
            )}
        </group>
    );
}
