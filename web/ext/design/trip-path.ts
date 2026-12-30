/**
 * Copyright (c) 2026-present MAWESI S.A.S.
 * SPDX-License-Identifier: AGPL-3.0-only
 *
 * Geometría del recorrido: una línea con dos niveles, personas arriba y empleados AI abajo.
 */
export type TPoint = { from: number; to: number; level: number };

/** Ancho de cada tramo: todos el mínimo y lo que sobra según la raíz del tiempo (con el tiempo directo, un tramo de una
 * semana deja a los demás sin lugar). */
export const spread = (minutes: number[], width: number, min: number): number[] => {
  const each = Math.min(min, width / Math.max(1, minutes.length));
  const roots = minutes.map((m) => Math.sqrt(Math.max(1, m)));
  const sum = roots.reduce((a, b) => a + b, 0);
  return roots.map((r) => each + (width - each * minutes.length) * (r / sum));
};

const n = (v: number) => Math.round(v * 10) / 10;

/** Un trazo por tramo. Los que cambian de nivel se encuentran en la mitad de la curva, así cada uno conserva su color.
 * `vertical`: el tiempo va hacia abajo (celular). */
export const strokes = (points: TPoint[], vertical = false): string[] => {
  const at = (along: number, level: number) => (vertical ? `${n(level)} ${n(along)}` : `${n(along)} ${n(level)}`);
  const bend = (a: TPoint, b: TPoint) =>
    a.level === b.level ? 0 : Math.min(Math.abs(a.level - b.level) * 0.6, vertical ? 24 : 54, (a.to - a.from) / 2, (b.to - b.from) / 2);
  return points.map((p, i) => {
    const prev = points[i - 1];
    const next = points[i + 1];
    let d = `M${at(p.from, p.level)}`;
    if (prev && prev.level !== p.level) {
      const c = bend(prev, p);
      const [y, z] = [prev.level, p.level];
      d = `M${at(p.from, (y + z) / 2)}C${at(p.from + c / 4, (y + 3 * z) / 4)} ${at(p.from + c / 2, z)} ${at(p.from + c, z)}`;
    }
    if (next && next.level !== p.level) {
      const c = bend(p, next);
      const [y, z] = [p.level, next.level];
      return `${d}L${at(p.to - c, y)}C${at(p.to - c / 2, y)} ${at(p.to - c / 4, (3 * y + z) / 4)} ${at(p.to, (y + z) / 2)}`;
    }
    return `${d}L${at(p.to, p.level)}`;
  });
};

/** Con muchos tramos se ven el primero y los últimos: importa quién la creó y quién la tuvo hace poco. Uno solo de más no
 * se esconde: el aviso "+1" ocupa casi lo mismo. */
export const fold = <T,>(items: T[], max: number): { items: T[]; hidden: number } =>
  items.length <= max + 1 ? { items, hidden: 0 } : { items: [items[0], ...items.slice(items.length - (max - 1))], hidden: items.length - max };
