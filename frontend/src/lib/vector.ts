export interface Vector {
  x: number;
  y: number;
}

export function zero(): Vector {
  return {
    x: 0,
    y: 0,
  };
};

export function add(a: Vector, b: Vector): Vector {
  return {
    x: a.x + b.x,
    y: a.y + b.y,
  };
};

export function sub(a: Vector, b: Vector): Vector {
  return {
    x: a.x - b.x,
    y: a.y - b.y,
  };
}

export function scale(v: Vector, scalar: number): Vector {
  return {
    x: v.x * scalar,
    y: v.y * scalar,
  };
};

export function unit(v: Vector): Vector {
  const length = Math.hypot(v.x, v.y);

  return {
    x: v.x / length,
    y: v.y / length,
  };
};

export function normal(v: Vector, direction: 'clockwise' | 'counterclockwise' = 'counterclockwise'): Vector {
  if (direction === 'counterclockwise') {
    return {
      x: -v.y,
      y: v.x,
    };
  } else {
    return {
      x: v.y,
      y: -v.x,
    };
  }
};
