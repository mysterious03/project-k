'use client';

import { Metrics } from '../../types';

interface ComparisonPanelProps {
    aiMetrics: Metrics;
    fixedMetrics: Metrics;
    currentMode: 'learning-based' | 'rule-based' | 'fixed-time';
}

interface MetricComparisonProps {
    label: string;
    aiValue: number;
    fixedValue: number;
    unit: string;
    lowerIsBetter?: boolean;
}

function MetricComparison({ label, aiValue, fixedValue, unit, lowerIsBetter = false }: MetricComparisonProps) {
    const improvement = lowerIsBetter
        ? ((fixedValue - aiValue) / fixedValue) * 100
        : ((aiValue - fixedValue) / fixedValue) * 100;

    const isPositive = improvement > 0;
    const displayValue = Math.abs(improvement);

    return (
        <div className="bg-white/5 rounded-lg p-3 border border-white/10">
            <div className="text-xs text-white/50 mb-2">{label}</div>
            <div className="grid grid-cols-2 gap-2 mb-2">
                <div>
                    <div className="text-xs text-accent-cyan">AI</div>
                    <div className="text-sm font-bold text-white">{aiValue.toFixed(1)}{unit}</div>
                </div>
                <div>
                    <div className="text-xs text-orange-400">Fixed</div>
                    <div className="text-sm font-bold text-white">{fixedValue.toFixed(1)}{unit}</div>
                </div>
            </div>
            {!isNaN(improvement) && isFinite(improvement) && (
                <div className={`text-xs font-semibold ${isPositive ? 'text-green-400' : 'text-red-400'}`}>
                    {isPositive ? '↑' : '↓'} {displayValue.toFixed(1)}% {isPositive ? 'better' : 'worse'}
                </div>
            )}
        </div>
    );
}

export default function ComparisonPanel({ aiMetrics, fixedMetrics, currentMode }: ComparisonPanelProps) {
    if (currentMode === 'fixed-time') {
        return (
            <div className="absolute top-72 right-4 w-64 bg-black/80 backdrop-blur-xl border border-orange-500/30 rounded-2xl p-4 shadow-2xl">
                <div className="text-center">
                    <div className="text-sm text-orange-400 mb-2">⚠️ Fixed-Time Mode Active</div>
                    <div className="text-xs text-white/50">
                        Switch to AI mode to see comparison
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="absolute top-72 right-4 w-64 bg-black/80 backdrop-blur-xl border border-white/10 rounded-2xl p-4 shadow-2xl">
            <h2 className="text-base font-bold text-white mb-3 flex items-center gap-2">
                <span className="w-2 h-2 bg-accent-purple rounded-full animate-pulse" />
                AI vs Fixed
            </h2>

            <div className="space-y-3">
                <MetricComparison
                    label="Avg Wait Time"
                    aiValue={aiMetrics.averageWaitTime}
                    fixedValue={fixedMetrics.averageWaitTime}
                    unit="s"
                    lowerIsBetter
                />

                <MetricComparison
                    label="Throughput"
                    aiValue={aiMetrics.throughput}
                    fixedValue={fixedMetrics.throughput}
                    unit=" v/m"
                />

                <MetricComparison
                    label="Utilization"
                    aiValue={aiMetrics.greenTimeUtilization}
                    fixedValue={fixedMetrics.greenTimeUtilization}
                    unit="%"
                />

                <MetricComparison
                    label="Max Queue"
                    aiValue={aiMetrics.maxQueueLength}
                    fixedValue={fixedMetrics.maxQueueLength}
                    unit=" veh"
                    lowerIsBetter
                />
            </div>

            <div className="mt-3 pt-3 border-t border-white/10">
                <div className="text-xs text-white/50 text-center">
                    Real-time comparison based on current traffic
                </div>
            </div>
        </div>
    );
}
