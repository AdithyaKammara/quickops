import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { SKILLS, type OpsRequest, type Skill } from '../../../shared/types.ts';
import { fieldErrors, newRequestSchema } from '../../../shared/validation.ts';
import { ApiError, createRequest, messageOf } from '../api.ts';
import { points, PRIORITY_LABELS, SKILL_COLOURS, SKILL_LABELS } from '../labels.ts';
import { Button } from './Button.tsx';

interface Props {
  onClose: () => void;
  onCreated: (request: OpsRequest) => void;
}

const EMPTY = { title: '', priority: '', skill: '', effortPoints: '' };
type FieldName = keyof typeof EMPTY;
const FIELD_ORDER = Object.keys(EMPTY) as FieldName[];

export function NewRequestDialog({ onClose, onCreated }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  function change(name: FieldName, value: string) {
    setValues((current) => ({ ...current, [name]: value }));
    setErrors(({ [name]: _cleared, ...rest }) => rest);
  }

  function showErrors(fields: Record<string, string>) {
    setErrors(fields);
    const first = FIELD_ORDER.find((name) => fields[name]);
    if (first) document.getElementById(`new-${first}`)?.focus();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setFailure(null);
    const parsed = newRequestSchema.safeParse({
      title: values.title,
      priority: Number(values.priority),
      skill: values.skill,
      effortPoints: Number(values.effortPoints),
    });
    if (!parsed.success) {
      const fields = fieldErrors(parsed.error);
      if (!values.title.trim()) fields.title = 'Enter a title.';
      if (!values.priority) fields.priority = 'Choose a priority.';
      if (!values.skill) fields.skill = 'Choose a skill.';
      if (!values.effortPoints) fields.effortPoints = 'Choose an effort.';
      showErrors(fields);
      return;
    }
    setSaving(true);
    try {
      onCreated(await createRequest(parsed.data));
    } catch (error) {
      setSaving(false);
      setFailure(messageOf(error));
      if (error instanceof ApiError) showErrors(error.fields);
    }
  }

  const field = (name: FieldName) => ({
    id: `new-${name}`,
    value: values[name],
    'aria-invalid': Boolean(errors[name]),
    'aria-describedby': errors[name] ? `new-${name}-error` : undefined,
    className:
      'min-h-12 w-full rounded-lg border border-ink-soft bg-white px-3 placeholder:text-ink-soft aria-invalid:border-2 aria-invalid:border-alert',
  });

  const select = (name: FieldName, options: { value: string | number; label: string }[]) => (
    <select {...field(name)} onChange={(event) => change(name, event.target.value)}>
      <option value="">Choose</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );

  return (
    <dialog
      ref={dialog}
      aria-labelledby="new-heading"
      onClose={onClose}
      className="m-auto w-[min(46rem,calc(100vw-2rem))] rounded-2xl bg-white text-ink backdrop:bg-ink/60"
    >
      <form onSubmit={submit} noValidate className="grid sm:grid-cols-[1fr_13rem]">
        <div className="grid content-start gap-5 p-6 sm:p-8">
          <h2 id="new-heading" className="text-3xl font-medium tracking-tight">
            Add a request
          </h2>
          {failure && (
            <p role="alert" className="rounded-lg bg-alert-tint px-4 py-3">
              {failure}
            </p>
          )}

          <Field name="title" label="What needs doing?" error={errors.title}>
            <input
              {...field('title')}
              type="text"
              autoComplete="off"
              placeholder="Export job times out"
              onChange={(event) => change('title', event.target.value)}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field name="priority" label="Priority" error={errors.priority}>
              {select('priority', ([1, 2, 3] as const).map((p) => ({ value: p, label: PRIORITY_LABELS[p] })))}
            </Field>
            <Field name="skill" label="Skill" error={errors.skill}>
              {select('skill', SKILLS.map((s) => ({ value: s, label: SKILL_LABELS[s] })))}
            </Field>
            <Field name="effortPoints" label="Effort" error={errors.effortPoints}>
              {select('effortPoints', [1, 2, 3, 4, 5].map((n) => ({ value: n, label: points(n) })))}
            </Field>
          </div>

          <div className="mt-2 flex gap-2">
            <Button type="submit" variant="solid" disabled={saving}>
              {saving ? 'Adding…' : 'Add request'}
            </Button>
            <Button onClick={onClose}>Cancel</Button>
          </div>
        </div>

        <Preview skill={values.skill as Skill | ''} effort={Number(values.effortPoints)} title={values.title} />
      </form>
    </dialog>
  );
}

/** The request as it will stand on the board: colour from the skill, height from the effort. */
function Preview({ skill, effort, title }: { skill: Skill | ''; effort: number; title: string }) {
  return (
    <div aria-hidden="true" className="flex min-h-96 flex-col justify-end bg-stage p-6 max-sm:hidden">
      <div
        className={`overflow-hidden rounded-lg px-3 py-2 text-[0.9375rem] leading-snug transition-all duration-300 motion-reduce:transition-none ${skill ? SKILL_COLOURS[skill] : 'bg-well'}`}
        style={{ height: `calc(var(--point) * ${effort || 1} - 4px)` }}
      >
        <span className={effort > 1 ? 'line-clamp-3' : 'line-clamp-2'}>{title.trim() || 'Your request'}</span>
      </div>
      <p className="pt-2.5">{effort ? `${points(effort)} tall` : 'Effort sets the height'}</p>
    </div>
  );
}

function Field(props: { name: FieldName; label: string; error: string | undefined; children: ReactNode }) {
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <label htmlFor={`new-${props.name}`} className="font-medium">
        {props.label}
      </label>
      {props.children}
      {props.error && (
        <p className="text-[0.9375rem] text-alert" id={`new-${props.name}-error`}>
          {props.error}
        </p>
      )}
    </div>
  );
}
