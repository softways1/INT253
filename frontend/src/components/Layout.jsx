import React from 'react';
import { useLocation } from 'react-router-dom';
import { ToastStack } from './ToastStack';

export function CanvasShell({ children, showGlow = true }) {
  const { pathname } = useLocation();
  const isLanding = pathname === '/';

  return (
    <>
      <div className="canvas-shell">
        <div className="grid-backdrop" aria-hidden="true" />
        {showGlow && <div className="ambient-glow" aria-hidden="true" />}
        {!isLanding && (
          <>
            <div className="corner-tiles corner-tiles--fixed-left" aria-hidden="true">
              <div className="corner-tile" />
              <div className="corner-tile corner-tile--ghost" />
              <div className="corner-tile corner-tile--ghost" />
              <div className="corner-tile" />
            </div>
            <div className="corner-tiles corner-tiles--fixed-right" aria-hidden="true">
              <div className="corner-tile corner-tile--ghost" />
              <div className="corner-tile" />
              <div className="corner-tile" />
              <div className="corner-tile corner-tile--ghost" />
            </div>
          </>
        )}
        <div className="content-layer flex-1 flex flex-col">{children}</div>
      </div>
      <ToastStack />
    </>
  );
}
