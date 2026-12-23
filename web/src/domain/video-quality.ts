// Cómo se genera el vídeo: la calidad elegida o, con peso máximo, el modo.

export const QUALITIES = ['fast', 'balanced', 'high'] as const;
export type Quality = (typeof QUALITIES)[number];

/** Con peso máximo: `fast`, una pasada («Rápido»); `slow`, analiza antes («Lento»). */
export const LIMIT_MODES = ['fast', 'slow'] as const;
export type LimitMode = (typeof LIMIT_MODES)[number];
