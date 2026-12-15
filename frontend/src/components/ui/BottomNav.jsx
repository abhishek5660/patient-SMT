import { Link, useLocation } from 'react-router-dom';
import { Ellipsis } from 'lucide-react';

// App-style tab bar for phones and small tablets. Shows the items marked
// `dock: true` (the first four when none are marked); "More" opens the full menu.
const BottomNav = ({ items, onMore }) => {
    const { pathname } = useLocation();
    const marked = items.filter((item) => item.dock);
    const shown = (marked.length ? marked : items).slice(0, 4);
    const inDock = shown.some((item) => item.path === pathname);

    return (
        <nav className="dock" aria-label="Main">
            {shown.map(({ path, label, short, icon: Icon }) => (
                <Link key={path} to={path} className="dock-item" aria-current={pathname === path ? 'page' : undefined}>
                    <Icon size={22} strokeWidth={2.2} />
                    <span>{short || label}</span>
                </Link>
            ))}
            <button type="button" onClick={onMore} className="dock-item" aria-haspopup="dialog" data-active={!inDock || undefined}>
                <Ellipsis size={22} strokeWidth={2.2} />
                <span>More</span>
            </button>
        </nav>
    );
};

export default BottomNav;
