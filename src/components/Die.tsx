const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export function Die({ value, rolling, size = 96 }: { value: number; rolling?: boolean; size?: number }) {
  const on = PIPS[value] ?? PIPS[1];
  return (
    <div
      className={`die${rolling ? ' rolling' : ''}`}
      style={{ width: size, height: size, padding: Math.round(size * 0.14) }}
      aria-hidden="true"
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={on.includes(i) ? 'pip on' : 'pip'} />
      ))}
    </div>
  );
}
