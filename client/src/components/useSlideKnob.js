import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { watchVisible } from '../utils/watchVisible.js';

/**
 * The motion of the slide-to-execute knob: dragging it, the spring, the vibration and measuring the knob.
 * It writes the knob's place into the rail's CSS variables (--x, --p, --lean, --knob) and calls onSlideComplete
 * once the knob has landed at the end. Give `railRef` to the rail, `knobRef` to the knob and spread `knobProps`
 * on the knob; `pct` is how far it has slid (0-100).
 */
export function useSlideKnob({ armed, booting, onSlideComplete }) {
  const railRef = useRef(null);
  const knobRef = useRef(null);
  const sim = useRef({ x: 0, v: 0, target: 0, travel: 1, dragging: false, raf: 0, quarter: 0, done: false, pct: 0, visible: false });
  const drag = useRef(null);
  const [pct, setPct] = useState(0);

  const write = () => {
    const s = sim.current;
    const p = Math.max(0, Math.min(1, s.x / s.travel));
    const lean = Math.max(-9, Math.min(9, s.v * -0.5)); // leans back against the pull
    railRef.current?.style.setProperty('--x', `${s.x}px`);
    railRef.current?.style.setProperty('--p', p);
    railRef.current?.style.setProperty('--lean', `${lean}deg`);
    const percent = Math.round(p * 100);
    if (s.pct !== percent) { s.pct = percent; setPct(percent); }
  };

  const step = () => {
    const s = sim.current;
    s.raf = 0;
    if (!s.visible) return;
    if (s.dragging) {
      const before = s.x;
      s.x += (s.target - s.x) * 0.38; // trails the finger slightly
      s.v = s.x - before;
    } else {
      s.v = (s.v + (s.target - s.x) * 0.16) * 0.72; // spring with a little overshoot
      s.x += s.v;
      if (s.x < 0) { s.x = 0; s.v = -s.v * 0.3; } // bounces off the start instead of sliding out of the rail
    }
    // a tick every quarter of the way
    const q = Math.floor((s.x / s.travel) * 4 + 0.001);
    if (s.dragging && q > s.quarter && q < 4) buzz(6);
    s.quarter = q;
    if (Math.abs(s.target - s.x) > 0.3 || Math.abs(s.v) > 0.3) {
      write();
      run();
      return;
    }
    s.x = s.target;
    s.v = 0;
    write();
    if (s.done) { s.done = false; buzz([14, 40, 24]); complete.current(); }
  };
  const complete = useRef(onSlideComplete);
  useEffect(() => { complete.current = onSlideComplete; }, [onSlideComplete]);
  const run = () => {
    const s = sim.current;
    if (s.visible && !s.raf) s.raf = requestAnimationFrame(step);
  };

  useEffect(() => {
    const rail = railRef.current;
    const s = sim.current;
    const stopWatching = watchVisible(rail, (isVisible) => {
      s.visible = isVisible;
      rail.toggleAttribute('data-paused', !isVisible);
      if (isVisible) {
        if (s.done || s.x !== s.target || s.v) run();
      } else {
        cancelAnimationFrame(s.raf);
        s.raf = 0;
      }
    });
    return () => {
      cancelAnimationFrame(s.raf);
      s.raf = 0;
      stopWatching();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // the status text sits in the free space right of the knob, so it needs the knob's width
  useLayoutEffect(() => {
    const rail = railRef.current;
    const knob = knobRef.current;
    if (!rail || !knob) return undefined;
    const measure = () => rail.style.setProperty('--knob', `${knob.offsetWidth}px`);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(knob);
    return () => ro.disconnect();
  }, []);

  // when the form becomes unfilled again, or a send failed (the rail is armed again then), the knob slides home
  useEffect(() => {
    if (!booting && sim.current.x > 0) { sim.current.target = 0; run(); }
  }, [armed, booting]); // eslint-disable-line react-hooks/exhaustive-deps

  const onPointerDown = (e) => {
    if (!armed || booting || e.button > 0) return;
    const travel = railRef.current.clientWidth - knobRef.current.offsetWidth - 10;
    if (travel <= 24) return;
    const s = sim.current;
    s.travel = travel; s.dragging = true; s.done = false;
    drag.current = { id: e.pointerId, startX: e.clientX - s.x, moved: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || e.pointerId !== d.id) return;
    const raw = e.clientX - d.startX;
    if (Math.abs(raw - sim.current.x) > 4) d.moved = true;
    // past the end it stretches a little, like pulling against a stop
    const t = sim.current.travel;
    sim.current.target = raw < 0 ? raw * 0.2 : raw > t ? t + (raw - t) * 0.15 : raw;
    if (sim.current.target !== sim.current.x) run();
  };

  const release = (e) => {
    const d = drag.current;
    if (!d || (e && e.pointerId !== d.id)) return;
    const s = sim.current;
    s.dragging = false;
    drag.current = { moved: d.moved };
    if (e?.type === 'pointerup' && d.moved && s.target / s.travel >= 0.72) { s.target = s.travel; s.done = true; } else { s.target = 0; }
    run();
  };

  const onClick = (e) => {
    if (drag.current?.moved) e.preventDefault(); // a drag isn't a click
    drag.current = null;
  };

  const knobProps = {
    onPointerDown,
    onPointerMove,
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: () => { if (drag.current?.id != null) release(); },
    onClick,
  };

  return { railRef, knobRef, pct, knobProps };
}

/** A tiny vibration where the device supports it (Android browsers; iPhones ignore it). */
function buzz(pattern) {
  try { navigator.vibrate?.(pattern); } catch { /* not allowed here */ }
}
