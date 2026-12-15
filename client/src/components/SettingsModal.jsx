import { motion } from 'framer-motion';
import { IoClose, IoSettingsOutline } from 'react-icons/io5';

function SettingsSwitch({ id, label, description, checked, onToggle, disabled }) {
    return (
        <div className="flex items-center justify-between gap-3 p-4 bg-white/5 rounded-xl border border-white/5">
            <div className="flex flex-col">
                <span id={id} className="font-medium text-white">{label}</span>
                {description && <span id={`${id}-description`} className="text-xs text-zinc-400">{description}</span>}
            </div>
            <button type="button" role="switch" className="settings-switch" aria-labelledby={id}
                aria-describedby={description ? `${id}-description` : undefined} aria-checked={checked}
                disabled={disabled} onClick={onToggle}>
                <span aria-hidden="true" />
            </button>
        </div>
    );
}

const SettingsModal = ({ onClose, amoled, onToggleAmoled, compactSidebar, onToggleCompactSidebar, gradientEnabled, onToggleGradient, defaultColor, onSetDefaultColor, useAlbumColor, onSetUseAlbumColor }) => {
    return (
        <div className="fixed inset-0 z-[60] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <motion.div
                role="dialog" aria-modal="true" aria-labelledby="settings-title"
                className="mobile-settings-panel w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto border border-white/10 rounded-3xl p-6 shadow-[0_20px_50px_rgba(0,0,0,0.5)] relative"
                initial={{ opacity: 0, scale: 0.9, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.9, y: 12 }}
                transition={{ type: 'spring', stiffness: 260, damping: 26 }}
            >
                <button
                    type="button"
                    aria-label="Close settings"
                    onClick={onClose}
                    className="absolute top-4 right-4 text-zinc-400 hover:text-white transition-colors"
                >
                    <IoClose size={24} />
                </button>

                <div className="flex items-center gap-3 mb-6">
                    <div className="w-10 h-10 bg-white/10 rounded-full flex items-center justify-center">
                        <IoSettingsOutline className="text-primary text-xl" />
                    </div>
                    <h2 id="settings-title" className="text-xl font-bold text-white">Settings</h2>
                </div>

                <div className="space-y-4">
                    <SettingsSwitch id="amoled-theme-label" label="AMOLED theme" description="Use pure black backgrounds"
                        checked={amoled} onToggle={onToggleAmoled} />
                    {onToggleCompactSidebar && (
                        <SettingsSwitch id="compact-sidebar-label" label="Compact sidebar"
                            checked={compactSidebar} onToggle={onToggleCompactSidebar} />
                    )}

                    <SettingsSwitch id="dynamic-background-label" label="Dynamic Background"
                        description={amoled ? 'Available when AMOLED is off' : 'Adds an ambient color glow'}
                        checked={gradientEnabled && !amoled} onToggle={onToggleGradient} disabled={amoled} />
                    <SettingsSwitch id="album-art-theme-label" label="Album Art Theme"
                        description="Tints the player from the current cover" checked={useAlbumColor}
                        onToggle={() => onSetUseAlbumColor(!useAlbumColor)} />

                    {/* Option 2: App Color */}
                    <div className="flex items-center justify-between p-4 bg-white/5 rounded-xl border border-white/5 hover:border-white/10 transition-colors">
                        <div className="flex flex-col">
                            <label htmlFor="app-color" className="font-medium text-white">App Color</label>
                            <span className="text-xs text-zinc-400">Choose default accent color</span>
                        </div>
                        <input id="app-color" type="color" value={defaultColor} className="settings-accent-picker"
                            onChange={(e) => onSetDefaultColor(e.target.value)} />
                    </div>

                    {/* Attribution Footer */}
                    <div className="pt-6 mt-2 text-center border-t border-white/5">
                        <p className="text-[10px] text-zinc-600 font-semibold tracking-widest uppercase">
                            Designed & Developed by <a href="https://github.com/x9code/DrivePlayer-main/tree/main" target="_blank" rel="noopener noreferrer" className="text-zinc-400 hover:text-white transition-colors underline-offset-2 hover:underline">Deepak Kumar Rana</a>
                        </p>
                    </div>
                </div>
            </motion.div>
        </div>
    );
};

export default SettingsModal;
