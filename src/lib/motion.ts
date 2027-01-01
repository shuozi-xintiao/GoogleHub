/** GoogleHub 共享物理弹簧与缓动参数 — Linear / Raycast / Apple 风格 */

export const SPRING_SNAPPY = {
  type: 'spring' as const,
  stiffness: 460,
  damping: 34,
  mass: 0.8,
};

export const SPRING_SMOOTH = {
  type: 'spring' as const,
  stiffness: 320,
  damping: 32,
  mass: 0.9,
};

export const SPRING_GENTLE = {
  type: 'spring' as const,
  stiffness: 220,
  damping: 28,
  mass: 1,
};

export const EASE_OUT_EXPO = [0.16, 1, 0.3, 1] as const;
