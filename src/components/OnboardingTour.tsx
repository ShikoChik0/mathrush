import React, { useCallback, useEffect, useState } from 'react';

export interface OnboardingTourStep {
    id: string;
    target: string; // cocok dengan atribut data-tour="..."
    title: string;
    description: string;
}

export interface OnboardingTourLabels {
    skip: string;
    back: string;
    next: string;
    finish: string;
    stepOf: (current: number, total: number) => string;
}

interface OnboardingTourProps {
    isOpen: boolean;
    steps: OnboardingTourStep[];
    labels: OnboardingTourLabels;
    onComplete: () => void;
    onSkip: () => void;
}

interface SpotlightRect {
    top: number;
    left: number;
    width: number;
    height: number;
}

const SPOTLIGHT_PADDING = 8;
const VIEWPORT_MARGIN = 16;

function findVisibleTarget(targetName: string): HTMLElement | null {
    const nodes = Array.from(
        document.querySelectorAll<HTMLElement>(`[data-tour="${targetName}"]`)
    );
    return (
        nodes.find((el) => {
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
        }) ?? null
    );
}

export const OnboardingTour: React.FC<OnboardingTourProps> = ({
    isOpen,
    steps,
    labels,
    onComplete,
    onSkip,
}) => {
    const [stepIndex, setStepIndex] = useState(0);
    const [rect, setRect] = useState<SpotlightRect | null>(null);

    const currentStep = steps[stepIndex];
    const isFirstStep = stepIndex === 0;
    const isLastStep = stepIndex === steps.length - 1;

    // Reset ke langkah pertama setiap kali tur dibuka ulang
    useEffect(() => {
        if (isOpen) {
            setStepIndex(0);
        }
    }, [isOpen]);

    const measureTarget = useCallback(() => {
        if (!isOpen || !currentStep) {
            setRect(null);
            return;
        }

        const el = findVisibleTarget(currentStep.target);
        if (!el) {
            setRect(null);
            return;
        }

        const r = el.getBoundingClientRect();
        setRect({
            top: Math.max(4, r.top - SPOTLIGHT_PADDING),
            left: Math.max(4, r.left - SPOTLIGHT_PADDING),
            width: Math.min(window.innerWidth - 8, r.width + SPOTLIGHT_PADDING * 2),
            height: r.height + SPOTLIGHT_PADDING * 2,
        });
    }, [isOpen, currentStep]);

    // Scroll otomatis ke elemen target saat berpindah langkah
    useEffect(() => {
        if (!isOpen || !currentStep) return;

        const el = findVisibleTarget(currentStep.target);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }

        measureTarget();
        const t1 = window.setTimeout(measureTarget, 180);
        const t2 = window.setTimeout(measureTarget, 420);

        window.addEventListener('resize', measureTarget);
        window.addEventListener('scroll', measureTarget, true);

        return () => {
            window.clearTimeout(t1);
            window.clearTimeout(t2);
            window.removeEventListener('resize', measureTarget);
            window.removeEventListener('scroll', measureTarget, true);
        };
    }, [isOpen, currentStep, measureTarget]);

    // Tombol Escape untuk lewati
    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                onSkip();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, onSkip]);

    if (!isOpen || !currentStep) return null;

    // Hitung posisi kartu tooltip agar tidak terpotong layar HP
    const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 400;
    const cardMaxWidth = Math.min(360, viewportWidth - VIEWPORT_MARGIN * 2);

    let cardStyle: React.CSSProperties;

    if (!rect) {
        // Fallback jika elemen target tidak ditemukan: tampilkan di tengah layar
        cardStyle = {
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: cardMaxWidth,
        };
    } else {
        const spaceBelow = viewportHeight - (rect.top + rect.height);
        const spaceAbove = rect.top;
        const placeBelow = spaceBelow >= 210 || spaceBelow >= spaceAbove;

        const idealLeft = rect.left + rect.width / 2 - cardMaxWidth / 2;
        const clampedLeft = Math.max(
            VIEWPORT_MARGIN,
            Math.min(idealLeft, viewportWidth - cardMaxWidth - VIEWPORT_MARGIN)
        );

        if (placeBelow) {
            cardStyle = {
                top: Math.min(rect.top + rect.height + 14, viewportHeight - 200),
                left: clampedLeft,
                width: cardMaxWidth,
            };
        } else {
            cardStyle = {
                bottom: Math.min(viewportHeight - rect.top + 14, viewportHeight - 16),
                left: clampedLeft,
                width: cardMaxWidth,
            };
        }
    }

    return (
        <div
            className="fixed inset-0 z-[100] select-none"
            role="dialog"
            aria-modal="true"
            aria-label={currentStep.title}
        >
            {/* Lapisan gelap penutup layar (saat fallback tanpa target) */}
            {!rect && (
                <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-[2px] transition-opacity" />
            )}

            {/* Kotak sorotan Spotlight */}
            {rect && (
                <div
                    className="fixed rounded-2xl border-2 border-indigo-400/90 pointer-events-none transition-all duration-300 ease-out"
                    style={{
                        top: rect.top,
                        left: rect.left,
                        width: rect.width,
                        height: rect.height,
                        boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.78), 0 0 24px rgba(99, 102, 241, 0.45)',
                    }}
                />
            )}

            {/* Kartu Penjelasan */}
            <div
                className="fixed z-[101] rounded-2xl border border-indigo-500/30 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl shadow-slate-950/50 transition-all duration-300 ease-out"
                style={cardStyle}
            >
                {/* Header: Indikator langkah + Tombol Lewati */}
                <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-pulse" />
                        {labels.stepOf(stepIndex + 1, steps.length)}
                    </span>

                    <button
                        type="button"
                        onClick={onSkip}
                        className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 px-2 py-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                    >
                        {labels.skip}
                    </button>
                </div>

                {/* Judul & Deskripsi */}
                <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug mb-1.5">
                    {currentStep.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
                    {currentStep.description}
                </p>

                {/* Progress dots */}
                <div className="flex items-center gap-1.5 mb-4">
                    {steps.map((s, idx) => (
                        <span
                            key={s.id}
                            className={`h-1.5 rounded-full transition-all duration-200 ${idx === stepIndex
                                    ? 'w-5 bg-indigo-500'
                                    : idx < stepIndex
                                        ? 'w-1.5 bg-indigo-400/60'
                                        : 'w-1.5 bg-slate-300 dark:bg-slate-700'
                                }`}
                        />
                    ))}
                </div>

                {/* Tombol Navigasi */}
                <div className="flex items-center justify-between gap-2">
                    <button
                        type="button"
                        onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                        disabled={isFirstStep}
                        className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${isFirstStep
                                ? 'opacity-0 pointer-events-none'
                                : 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer'
                            }`}
                    >
                        {labels.back}
                    </button>

                    <button
                        type="button"
                        onClick={() => {
                            if (isLastStep) {
                                onComplete();
                            } else {
                                setStepIndex((prev) => Math.min(steps.length - 1, prev + 1));
                            }
                        }}
                        className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-500 active:scale-[0.98] shadow-md shadow-indigo-600/25 transition-all cursor-pointer"
                    >
                        {isLastStep ? labels.finish : labels.next}
                    </button>
                </div>
            </div>
        </div>
    );
};
