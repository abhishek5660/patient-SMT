import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X } from 'lucide-react';

// Shared pop-up window. Rendered on <body> so page animations never offset it.
const Modal = ({ isOpen, onClose, title, subtitle, icon: Icon, children, width = 'max-w-xl' }) => {
    useEffect(() => {
        if (!isOpen) return undefined;
        const onKey = (e) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [isOpen, onClose]);

    return createPortal(
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-[200] flex items-end justify-center sm:items-center sm:p-4">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
                    />
                    <motion.div
                        role="dialog"
                        aria-modal="true"
                        aria-label={title}
                        initial={{ opacity: 0, y: 48, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 48, scale: 0.98 }}
                        transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
                        className={`relative flex max-h-[92dvh] w-full ${width} flex-col overflow-hidden rounded-[28px] border-t-4 border-blue-500 bg-white shadow-2xl sm:max-h-[88vh] sm:border-t-0`}
                    >
                        <div className="sheet-handle" aria-hidden="true" />
                        <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-6">
                            <div className="flex items-center gap-4">
                                {Icon && (
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand text-white shadow-lg">
                                        <Icon size={22} />
                                    </div>
                                )}
                                <div>
                                    <h3 className="text-xl font-semibold tracking-tight text-slate-800">{title}</h3>
                                    {subtitle && <p className="mt-0.5 text-sm font-medium text-slate-500">{subtitle}</p>}
                                </div>
                            </div>
                            <button type="button" onClick={onClose} aria-label="Close" className="rounded-full bg-slate-50 p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800">
                                <X size={18} />
                            </button>
                        </div>
                        <div className="custom-scrollbar flex-1 overflow-y-auto p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))]">{children}</div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>,
        document.body,
    );
};

export default Modal;
