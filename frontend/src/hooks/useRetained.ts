import { useState } from 'react';

export const useRetained = <T>(value: T | null): T | null => {
  const [retained, setRetained] = useState(value);

  if (value !== null && value !== retained) {
    setRetained(value);
  }

  return value ?? retained;
};
