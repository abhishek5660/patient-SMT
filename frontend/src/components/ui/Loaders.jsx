import SlowHint from './SlowHint';

// Placeholder shown while a screen's code is being fetched
export const PageSkeleton = () => (
    <div className="space-y-6" role="status" aria-label="Loading">
        <div className="skeleton h-16 w-2/3 max-w-md" />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-32" />)}
        </div>
        <div className="skeleton h-72" />
    </div>
);

// Full-screen loader used before the app shell is ready
export const SplashLoader = () => (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-4" role="status" aria-label="Loading">
        <div className="relative h-16 w-16">
            <div className="absolute inset-0 rounded-full border-4 border-blue-100" />
            <div className="absolute inset-0 animate-spin rounded-full border-4 border-transparent border-t-blue-600 border-r-teal-500" />
            <div className="absolute inset-5 animate-pulse rounded-full bg-brand" />
        </div>
        <SlowHint />
    </div>
);
