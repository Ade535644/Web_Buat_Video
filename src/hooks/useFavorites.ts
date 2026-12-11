import { useState, useEffect } from 'react';
import { simulations } from '../data/simulations';

export function useFavorites(): [Set<string>, (id: string) => void] {
  const [favorites, setFavorites] = useState<Set<string>>(() => {
    const stored = localStorage.getItem('vidi-favorites');
    if (stored) return new Set<string>(JSON.parse(stored));
    // seed from defaultFavorite
    return new Set(simulations.filter(s => s.defaultFavorite).map(s => s.id));
  });

  useEffect(() => {
    localStorage.setItem('vidi-favorites', JSON.stringify(Array.from(favorites)));
  }, [favorites]);

  const toggleFavorite = (id: string) => {
    setFavorites(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return [favorites, toggleFavorite];
}
