import { Vehicle, Direction } from '../types';

/**
 * Vehicle Object Pool
 * Reduces garbage collection by reusing vehicle objects
 */
export class VehiclePool {
    private pool: Vehicle[] = [];
    private active: Map<string, Vehicle> = new Map();
    private nextId: number = 0;

    /**
     * Get a vehicle from the pool or create new
     */
    acquire(type: 'car' | 'ambulance', direction: Direction, lane: number, position: [number, number, number]): Vehicle {
        let vehicle: Vehicle;

        if (this.pool.length > 0) {
            // Reuse from pool
            vehicle = this.pool.pop()!;
            vehicle.id = `vehicle-${this.nextId++}`;
            vehicle.type = type;
            vehicle.direction = direction;
            vehicle.lane = lane;
            vehicle.position = position;
            vehicle.speed = 0;
            vehicle.waitTime = 0;
            vehicle.enteredQueueTime = undefined;
            vehicle.hasPassedIntersection = false;
        } else {
            // Create new
            vehicle = {
                id: `vehicle-${this.nextId++}`,
                type,
                direction,
                position,
                speed: 0,
                lane,
                color: type === 'ambulance' ? '#ff0000' : this.getRandomCarColor(),
                waitTime: 0,
                enteredQueueTime: undefined,
                hasPassedIntersection: false,
            };
        }

        this.active.set(vehicle.id, vehicle);
        return vehicle;
    }

    /**
     * Return vehicle to pool
     */
    release(vehicle: Vehicle): void {
        this.active.delete(vehicle.id);
        this.pool.push(vehicle);
    }

    /**
     * Get all active vehicles
     */
    getActive(): Vehicle[] {
        return Array.from(this.active.values());
    }

    /**
     * Get pool stats
     */
    getStats() {
        return {
            active: this.active.size,
            pooled: this.pool.length,
            total: this.active.size + this.pool.length,
        };
    }

    private getRandomCarColor(): string {
        const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];
        return colors[Math.floor(Math.random() * colors.length)];
    }
}
