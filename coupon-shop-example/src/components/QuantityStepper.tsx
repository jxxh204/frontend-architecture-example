type Props = {
  label: string;
  value: number;
  max: number;
  disabled?: boolean;
  onChange: (value: number) => void;
};

export function QuantityStepper({ label, value, max, disabled, onChange }: Props) {
  return (
    <div className="quantity" role="group" aria-label={label}>
      <button
        type="button"
        aria-label="하나 빼기"
        disabled={disabled || value <= 1}
        onClick={() => onChange(value - 1)}
      >
        -
      </button>
      <span>{value}</span>
      <button
        type="button"
        aria-label="하나 더하기"
        disabled={disabled || value >= max}
        onClick={() => onChange(value + 1)}
      >
        +
      </button>
    </div>
  );
}
