// The MedCare mark: four tiles with a plus in the orange one.
// tone="light" is for white or light screens, tone="dark" for dark screens (the dark tiles turn white).
const Logo = ({ tone = 'light', className = 'h-10 w-10', title = 'MedCare' }) => {
    const ink = tone === 'dark' ? '#FFFFFF' : '#232929';
    return (
        <svg viewBox="0 0 120 120" className={`shrink-0 ${className}`} role="img" aria-label={title}>
            <rect x="5" y="5" width="52" height="52" fill={ink} />
            <path d="M63 57V31A26 26 0 0 1 89 5A26 26 0 0 1 115 31A26 26 0 0 1 89 57Z" fill="#727D7B" />
            <path d="M5 63H57V115H29A24 24 0 0 1 5 91Z" fill={ink} />
            <rect x="63" y="63" width="52" height="52" rx="13.5" fill="#F58F05" />
            <path d="M84 74h10v10h10v10H94v10H84V94H74V84h10Z" fill="#FFFFFF" />
        </svg>
    );
};

export default Logo;
