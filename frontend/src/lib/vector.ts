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

export function add(v1: Vector, v2: Vector): Vector {
  return {
    x: v1.x + v2.x,
    y: v1.y + v2.y,
  };
};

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

export function normal(v: Vector): Vector {
  return {
    x: -v.y,
    y: v.x,
  };
};
