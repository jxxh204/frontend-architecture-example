import { Button, Stack } from "@/design-system";

type FilterTabsProps<T extends string> = {
  options: readonly { value: T; label: string }[];
  selected: T;
  onSelect: (value: T) => void;
};

// 3뎁스: props로 받은 것만 그려요.
export function FilterTabs<T extends string>({
  options,
  selected,
  onSelect,
}: FilterTabsProps<T>) {
  return (
    <Stack direction="row">
      {options.map(({ value, label }) => (
        <Button
          key={value}
          variant={value === selected ? "primary" : "default"}
          aria-pressed={value === selected}
          onClick={() => onSelect(value)}
        >
          {label}
        </Button>
      ))}
    </Stack>
  );
}
