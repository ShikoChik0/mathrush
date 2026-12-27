import React, { useCallback, useEffect, useState } from 'react';

export interface OnboardingTourStep {
    id: string;
    target: string; // cocok dengan atribut data-tour="..."
    title: string;
    description: string;
    /** Jika true, pemain bisa langsung klik & ubah pengaturan di dalam area yang disorot */
    interactive?: boolean;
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

    const safeIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
    const currentStep = steps[safeIndex];
    const isFirstStep = safeIndex === 0;
    const isLastStep = safeIndex === steps.length - 1;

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
        const top = Math.max(4, Math.round(r.top - SPOTLIGHT_PADDING));
        const left = Math.max(4, Math.round(r.left - SPOTLIGHT_PADDING));
        const width = Math.min(
            window.innerWidth - left - 4,
            Math.round(r.width + SPOTLIGHT_PADDING * 2)
        );
        const height = Math.round(r.height + SPOTLIGHT_PADDING * 2);

        setRect({ top, left, width, height });
    }, [isOpen, currentStep]);

    // Scroll ke elemen target + pantau perubahan ukuran saat pemain mengubah mode/opsi
    useEffect(() => {
        if (!isOpen || !currentStep) return;

        const el = findVisibleTarget(currentStep.target);
        if (el && !el.closest('header')) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
        }

        measureTarget();
        const t1 = window.setTimeout(measureTarget, 160);
        const t2 = window.setTimeout(measureTarget, 380);

        let observer: ResizeObserver | null = null;
        if (el && typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(() => measureTarget());
            observer.observe(el);
        }

        window.addEventListener('resize', measureTarget);
        window.addEventListener('scroll', measureTarget, true);

        return () => {
            window.clearTimeout(t1);
            window.clearTimeout(t2);
            observer?.disconnect();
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

    const viewportHeight = typeof window !== 'undefined' ? window.innerHeight : 800;
    const viewportWidth = typeof window !== 'undefined' ? window.innerWidth : 400;
    const cardMaxWidth = Math.min(360, viewportWidth - VIEWPORT_MARGIN * 2);

    let cardStyle: React.CSSProperties;
    let arrowPosition: 'top' | 'bottom' | null = null;
    let arrowLeftPx = cardMaxWidth / 2;

    if (!rect) {
        cardStyle = {
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: cardMaxWidth,
        };
    } else {
        const spaceBelow = viewportHeight - (rect.top + rect.height);
        const spaceAbove = rect.top;
        const placeBelow = spaceBelow >= 220 || spaceBelow >= spaceAbove;

        const targetCenterX = rect.left + rect.width / 2;
        const clampedLeft = Math.max(
            VIEWPORT_MARGIN,
            Math.min(targetCenterX - cardMaxWidth / 2, viewportWidth - cardMaxWidth - VIEWPORT_MARGIN)
        );

        arrowLeftPx = Math.max(24, Math.min(cardMaxWidth - 24, targetCenterX - clampedLeft));

        if (placeBelow) {
            const topPos = Math.min(rect.top + rect.height + 14, viewportHeight - 220);
            cardStyle = {
                top: Math.max(VIEWPORT_MARGIN, topPos),
                left: clampedLeft,
                width: cardMaxWidth,
            };
            // Tampilkan panah atas hanya jika kartu benar-benar berada di bawah target
            if (topPos >= rect.top + rect.height + 4) {
                arrowPosition = 'top';
            }
        } else {
            const bottomPos = Math.min(viewportHeight - rect.top + 14, viewportHeight - 220);
            cardStyle = {
                bottom: Math.max(VIEWPORT_MARGIN, bottomPos),
                left: clampedLeft,
                width: cardMaxWidth,
            };
            if (viewportHeight - bottomPos <= rect.top - 4) {
                arrowPosition = 'bottom';
            }
        }
    }

    const isInteractive = Boolean(currentStep.interactive);

    return (
        <div
            className="fixed inset-0 z-[100] pointer-events-none select-none"
            role="dialog"
            aria-modal="true"
            aria-label={currentStep.title}
        >
            {/* Fallback jika target tidak ditemukan */}
            {!rect && (
                <div className="fixed inset-0 bg-slate-950/75 backdrop-blur-[2px] pointer-events-auto" />
            )}

            {/* 4 Panel Gelap mengelilingi lubang sorotan agar area target tetap bisa diklik */}
            {rect && (
                <>
                    <div
                        className="fixed left-0 right-0 top-0 bg-slate-950/75 pointer-events-auto transition-all duration-300 ease-out"
                        style={{ height: Math.max(0, rect.top) }}
                    />
                    <div
                        className="fixed left-0 right-0 bottom-0 bg-slate-950/75 pointer-events-auto transition-all duration-300 ease-out"
                        style={{ top: Math.max(0, rect.top + rect.height) }}
                    />
                    <div
                        className="fixed left-0 bg-slate-950/75 pointer-events-auto transition-all duration-300 ease-out"
                        style={{
                            top: Math.max(0, rect.top),
                            width: Math.max(0, rect.left),
                            height: Math.max(0, rect.height),
                        }}
                    />
                    <div
                        className="fixed right-0 bg-slate-950/75 pointer-events-auto transition-all duration-300 ease-out"
                        style={{
                            top: Math.max(0, rect.top),
                            left: Math.max(0, rect.left + rect.width),
                            height: Math.max(0, rect.height),
                        }}
                    />

                    {/* Bingkai sorotan: tembus klik jika interactive, terkunci jika non-interactive */}
                    <div
                        className={`fixed rounded-2xl border-2 border-indigo-400/95 transition-all duration-300 ease-out ${isInteractive ? 'pointer-events-none' : 'pointer-events-auto'
                            }`}
                        style={{
                            top: rect.top,
                            left: rect.left,
                            width: rect.width,
                            height: rect.height,
                            boxShadow: '0 0 24px rgba(99, 102, 241, 0.5)',
                        }}
                    />
                </>
            )}

            {/* Kartu Penjelasan */}
            <div
                className="fixed z-[101] pointer-events-auto rounded-2xl border border-indigo-500/40 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-2xl shadow-slate-950/60 transition-all duration-300 ease-out"
                style={cardStyle}
            >
                {/* Panah penunjuk ke target */}
                {arrowPosition === 'top' && (
                    <div
                        className="absolute -top-2 w-3.5 h-3.5 rotate-45 border-l border-t border-indigo-500/40 bg-white dark:bg-slate-900"
                        style={{ left: arrowLeftPx - 7 }}
                    />
                )}
                {arrowPosition === 'bottom' && (
                    <div
                        className="absolute -bottom-2 w-3.5 h-3.5 rotate-45 border-r border-b border-indigo-500/40 bg-white dark:bg-slate-900"
                        style={{ left: arrowLeftPx - 7 }}
                    />
                )}

                {/* Header: Indikator langkah + Tombol Lewati */}
                <div className="flex items-center justify-between gap-2 mb-2.5">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-600 dark:text-indigo-300">
                        <span className="h-1.5 w-1.5 rounded-full bg-indigo-500 animate-pulse" />
                        {labels.stepOf(safeIndex + 1, steps.length)}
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
                            className={`h-1.5 rounded-full transition-all duration-200 ${idx === safeIndex
                                    ? 'w-5 bg-indigo-500'
                                    : idx < safeIndex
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
