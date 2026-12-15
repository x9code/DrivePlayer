import { IoGrid, IoGridOutline, IoSearch, IoSearchOutline, IoHeart, IoHeartOutline, IoPerson, IoPersonOutline, IoFolderOpen, IoFolderOpenOutline } from 'react-icons/io5';

const MobileNav = ({ activeTab, onNavigate }) => {
    
    const navItems = [
        { id: 'root', label: 'Library', icon: IoGridOutline, activeIcon: IoGrid },
        { id: 'search', label: 'Search', icon: IoSearchOutline, activeIcon: IoSearch },
        { id: 'favorites', label: 'Favorites', icon: IoHeartOutline, activeIcon: IoHeart },
        { id: 'drive', label: 'Folders', icon: IoFolderOpenOutline, activeIcon: IoFolderOpen },
        { id: 'profile', label: 'Profile', icon: IoPersonOutline, activeIcon: IoPerson },
    ];

    return (
        <nav className="mobile-library-nav md:hidden fixed z-40" aria-label="Music library"
            style={{ '--tab-count': navItems.length, '--active-tab': Math.max(0, navItems.findIndex(item => item.id === activeTab)) }}>
                {navItems.map((item) => {
                    const isActive = activeTab === item.id;
                    const Icon = isActive ? item.activeIcon : item.icon;
                    return (
                        <button
                            key={item.id}
                            type="button"
                            aria-current={isActive ? 'page' : undefined}
                            onClick={() => onNavigate(item.id)}
                        >
                            <Icon size={21} aria-hidden="true" />
                            <span>{item.label}</span>
                        </button>
                    );
                })}
        </nav>
    );
};

export default MobileNav;
