/*
 * Adapted from "Segmented Control" by Özer (@ddoemonn), MIT License.
 * https://21st.dev/@ddoemonn/components/segmented-control
 *
 * Changes: CSS transitions in place of the motion library, a "nothing chosen
 * yet" state, form error support, and QuickOps colours, sizes and type.
 */
import { useRef, type KeyboardEvent } from 'react';

interface Props {
  options: { value: string; label: string }[];
  /** An empty string means nothing is chosen yet. */
  value: string;
  onChange: (value: string) => void;
  labelledBy: string;
  describedBy?: string | undefined;
  invalid?: boolean;
  /** Given to the option that takes keyboard focus, so a form can focus the group. */
  focusId?: string;
}

const CELL = 'grid min-h-10 place-items-center px-1 whitespace-nowrap';
const SLIDE = 'transition-[translate] duration-250 ease-[cubic-bezier(0.3,1.25,0.5,1)] motion-reduce:transition-none';

export function SegmentedControl({ options, value, onChange, labelledBy, describedBy, invalid, focusId }: Props) {
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const count = options.length;
  const chosen = options.findIndex((option) => option.value === value);
  const focusable = Math.max(chosen, 0);
  const columns = { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` };

  function choose(index: number) {
    buttons.current[index]?.focus();
    onChange(options[index]!.value);
  }

  function onKeyDown(event: KeyboardEvent, index: number) {
    const target = {
      ArrowRight: (index + 1) % count,
      ArrowDown: (index + 1) % count,
      ArrowLeft: (index - 1 + count) % count,
      ArrowUp: (index - 1 + count) % count,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    choose(target);
  }

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      aria-invalid={invalid}
      className="rounded-full bg-tint p-1 select-none aria-invalid:inset-ring-2 aria-invalid:inset-ring-alert"
    >
      <div className="relative grid touch-manipulation" style={columns}>
        {options.map((option) => (
          <span key={option.value} aria-hidden="true" className={CELL}>
            {option.label}
          </span>
        ))}

        {/* The thumb carries its own white copy of the labels, which slides the opposite
            way so each word changes colour exactly where the thumb's edge crosses it. */}
        {chosen >= 0 && (
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-y-0 left-0 overflow-hidden rounded-full bg-ink text-white ${SLIDE}`}
            style={{ width: `${100 / count}%`, translate: `${chosen * 100}%` }}
          >
            <div
              className={`absolute inset-y-0 left-0 grid ${SLIDE}`}
              style={{ ...columns, width: `${count * 100}%`, translate: `${(chosen * -100) / count}%` }}
            >
              {options.map((option) => (
                <span key={option.value} className={CELL}>
                  {option.label}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="absolute inset-0 grid" style={columns}>
          {options.map((option, index) => (
            <button
              key={option.value}
              ref={(node) => {
                buttons.current[index] = node;
              }}
              id={index === focusable ? focusId : undefined}
              type="button"
              role="radio"
              aria-checked={index === chosen}
              tabIndex={index === focusable ? 0 : -1}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className="rounded-full hover:bg-ink/6"
            >
              <span className="sr-only">{option.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
