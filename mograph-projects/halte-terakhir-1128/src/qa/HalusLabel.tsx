import React from 'react';
import {AbsoluteFill} from 'remotion';

// Label strip for the HALUS before/after sheets (scripts/halus-ba.mjs). Not part of any delivery.
export const HalusLabel: React.FC<{title: string; left?: string; right?: string}> = ({title, left = 'SEBELUM', right = 'HALUS'}) => (
  <AbsoluteFill style={{background: '#1B1438', color: '#fff', fontFamily: 'Helvetica, Arial, sans-serif', fontWeight: 800}}>
    <div style={{position: 'absolute', left: 0, width: '50%', top: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, opacity: 0.7}}>{left}</div>
    <div style={{position: 'absolute', right: 0, width: '50%', top: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 30, color: '#FFD23F'}}>{right}</div>
    <div style={{position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: title.length > 12 ? 28 : 40, letterSpacing: 2}}>{title}</div>
  </AbsoluteFill>
);
