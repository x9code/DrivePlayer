import { useEffect, useRef, useState } from 'react';
import { IoChevronBack, IoChevronForward } from 'react-icons/io5';

export default function DesktopRail({ title, labelId, action, onScroll, className = '', children }) {
    const rail = useRef(null);
    const [scroll, setScroll] = useState({ back: false, forward: false });

    const updateScroll = () => {
        if (!rail.current) return;
        const { scrollLeft, scrollWidth, clientWidth } = rail.current;
        const back = scrollLeft > 2;
        const forward = scrollLeft + clientWidth < scrollWidth - 2;
        setScroll(previous => previous.back === back && previous.forward === forward ? previous : { back, forward });
    };

    useEffect(() => {
        const element = rail.current;
        const observer = new ResizeObserver(updateScroll);
        observer.observe(element);
        if (element.firstElementChild) observer.observe(element.firstElementChild);
        return () => observer.disconnect();
    }, []);

    const move = direction => {
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        rail.current.scrollBy({ left: direction * rail.current.clientWidth * 0.86, behavior: reduceMotion ? 'auto' : 'smooth' });
    };

    return (
        <section className="desktop-section" aria-labelledby={labelId}>
            <div className="desktop-section-header">
                <h2 id={labelId}>{title}</h2>
                <div className="desktop-rail-actions">
                    {action}
                    {(scroll.back || scroll.forward) && <>
                        <button type="button" className="desktop-icon-button" onClick={() => move(-1)} disabled={!scroll.back} aria-label={`Scroll ${title} left`}><IoChevronBack size={17} /></button>
                        <button type="button" className="desktop-icon-button" onClick={() => move(1)} disabled={!scroll.forward} aria-label={`Scroll ${title} right`}><IoChevronForward size={17} /></button>
                    </>}
                </div>
            </div>
            <div className="desktop-rail-scroll scrollbar-hide" ref={rail} onScroll={event => { updateScroll(); onScroll?.(event); }}>
                <div className={className}>{children}</div>
            </div>
        </section>
    );
}
