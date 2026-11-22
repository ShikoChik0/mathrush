import { useState, useEffect } from 'react';

interface UserAvatarProps {
    src?: string | null;
    name?: string;
    sizeClass?: string;
    textClass?: string;
}

export function UserAvatar({
    src,
    name = 'P',
    sizeClass = 'w-10 h-10 rounded-xl',
    textClass = 'text-sm',
}: UserAvatarProps) {
    const [imgError, setImgError] = useState(false);

    // Reset status error jika URL foto berubah (misal baru selesai login)
    useEffect(() => {
        setImgError(false);
    }, [src]);

    const initial = (name.trim()[0] || 'P').toUpperCase();

    if (!src || imgError) {
        return (
            <div
                className={`${sizeClass} bg-indigo-600 text-white font-extrabold flex items-center justify-center shrink-0 select-none ${textClass}`}
            >
                {initial}
            </div>
        );
    }

    return (
        <img
            src={src}
            alt={name}
            referrerPolicy="no-referrer"
            loading="lazy"
            onError={() => setImgError(true)}
            className={`${sizeClass} object-cover shrink-0`}
        />
    );
}