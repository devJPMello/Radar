import { closestCorners, type CollisionDetection, pointerWithin } from '@dnd-kit/core';

/**
 * Com mouse e toque, vale o que está sob o ponteiro: o cartão é arrastado pela
 * alça, na borda, e o retângulo dele avançaria sobre a coluna vizinha. No teclado
 * não há ponteiro, então vale a proximidade.
 */
export const boardCollision: CollisionDetection = (args) => {
  const underPointer = pointerWithin(args);
  return underPointer.length ? underPointer : closestCorners(args);
};
