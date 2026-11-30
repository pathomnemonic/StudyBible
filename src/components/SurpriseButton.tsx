import { useNavigate } from 'react-router-dom';

/** One tap to somewhere unexpected: a chapter, a work from the library, a novena, a devotion or a feast. */
export default function SurpriseButton({ className = 'btn' }: { className?: string }) {
  const nav = useNavigate();
  return <button className={className} onClick={() => void import('../lib/surprise').then((m) => m.surpriseTarget()).then((to) => nav(to))}>Surprise me</button>;
}
